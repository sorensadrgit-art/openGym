/* The activity inbox (api/inbox.js, ADR 0017, docs/INTEGRATIONS.md): the store behind the upload
   address. A file is kept only for what its first bytes say it is (GPX, TCX or FIT), under a name
   the server makes from its content, per profile, for a limited time, and up to a cap. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { inboxConfig, sniffActivity, createInbox, readRaw, InboxError, INBOX_ID_RE, INBOX_LIMITS } from '../inbox.js';

const GPX = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><gpx version="1.1" creator="FitoTrack" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Run</name><trkseg><trkpt lat="47.1" lon="8.5"><time>2026-12-01T07:00:00Z</time></trkpt><trkpt lat="47.11" lon="8.51"><time>2026-12-01T07:10:00Z</time></trkpt></trkseg></trk></gpx>`;
const TCX = '﻿<?xml version="1.0"?>\n<!-- exported -->\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities/></TrainingCenterDatabase>';
const fit = (hdr = 14) => {
  const b = Buffer.alloc(hdr + 16);
  b[0] = hdr; b[1] = 0x20; b.write('.FIT', 8, 'latin1');
  return b;
};
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-inbox-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('off unless ACTIVITY_UPLOADS turns it on', () => {
  assert.equal(inboxConfig({}).on, false);
  assert.equal(inboxConfig({ ACTIVITY_UPLOADS: 'off' }).on, false);
  for (const v of ['on', '1', 'true', 'yes', 'ON']) assert.equal(inboxConfig({ ACTIVITY_UPLOADS: v }).on, true, v);
  const c = inboxConfig({ ACTIVITY_UPLOADS: 'on' });
  assert.equal(c.fileBytes, INBOX_LIMITS.fileBytes);
  assert.equal(c.maxFiles, INBOX_LIMITS.maxFiles);
  assert.equal(c.days, INBOX_LIMITS.days);
});

test('GPX, TCX and FIT are told by their first bytes; nothing else is kept', () => {
  assert.equal(sniffActivity(Buffer.from(GPX)), 'gpx');
  assert.equal(sniffActivity(Buffer.from('  \n<gpx>')), 'gpx');
  assert.equal(sniffActivity(Buffer.from('<gpx:gpx xmlns:gpx="x">')), 'gpx');
  assert.equal(sniffActivity(Buffer.from(TCX)), 'tcx');
  assert.equal(sniffActivity(fit(14)), 'fit');
  assert.equal(sniffActivity(fit(12)), 'fit');
  for (const bad of [
    '', 'hello', '<html><gpx></gpx></html>', '<svg xmlns="http://www.w3.org/2000/svg"><gpx/></svg>',
    '<?xml version="1.0"?><!DOCTYPE gpx [<!ENTITY x "y">]><gpx>', '{"gpx":1}', '<gpxfoo>',
    'PK\u0003\u0004 fitotrack backup',
  ]) assert.equal(sniffActivity(Buffer.from(bad)), null, JSON.stringify(bad));
  const notFit = fit(14); notFit[0] = 40;
  assert.equal(sniffActivity(notFit), null);
  // binary bytes before the root are not text
  assert.equal(sniffActivity(Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from('<gpx>')])), null);
  assert.equal(sniffActivity(null), null);
});

test('a file is stored under a name made from its content, listed, read back and removed', async t => {
  const dir = tmp(t);
  const box = createInbox({ dir, now: () => 1_800_000_000_000 });
  const a = box.put('u_1', Buffer.from(GPX));
  assert.equal(a.created, true);
  assert.match(a.id, INBOX_ID_RE);
  assert.equal(a.kind, 'gpx');
  assert.ok(fs.existsSync(path.join(dir, 'u_1', a.id + '.gpx')));
  // the same bytes again (a retried POST) are the same file, not a second one
  const again = box.put('u_1', Buffer.from(GPX));
  assert.deepEqual([again.id, again.created], [a.id, false]);
  const t2 = box.put('u_1', Buffer.from(TCX));
  const list = box.list('u_1');
  assert.deepEqual(list.map(f => f.id).sort(), [a.id, t2.id].sort());
  const g = list.find(f => f.id === a.id);
  assert.deepEqual(Object.keys(g).sort(), ['id', 'kind', 'received', 'size']);
  assert.equal(g.size, Buffer.byteLength(GPX));
  const f = box.file('u_1', a.id);
  assert.equal(fs.readFileSync(f.path, 'utf8'), GPX);
  assert.equal(f.kind, 'gpx');
  assert.equal(box.remove('u_1', a.id), true);
  assert.equal(box.remove('u_1', a.id), false);
  assert.equal(box.file('u_1', a.id), null);
  assert.equal(box.clear('u_1'), 1);
  assert.deepEqual(box.list('u_1'), []);
  // no temporary file is left behind
  assert.deepEqual(fs.readdirSync(path.join(dir, 'u_1')).filter(n => n !== '.tmp'), []);
});

test("one profile's files are not another's", async t => {
  const box = createInbox({ dir: tmp(t) });
  const a = box.put('u_a', Buffer.from(GPX));
  assert.deepEqual(box.list('u_b'), []);
  assert.equal(box.file('u_b', a.id), null);
  assert.equal(box.remove('u_b', a.id), false);
  assert.equal(box.list('u_a').length, 1);
});

test('an id is the server\'s own: anything else names no file', async t => {
  const dir = tmp(t);
  const box = createInbox({ dir });
  box.put('u_1', Buffer.from(GPX));
  fs.writeFileSync(path.join(dir, 'secret'), 'x');
  for (const id of ['../secret', '..%2Fsecret', 'secret', '', null, 'a'.repeat(63), 'A'.repeat(64), 'a'.repeat(64) + '.gpx', '../../db.json']) {
    assert.equal(box.file('u_1', id), null, String(id));
    assert.equal(box.remove('u_1', id), false, String(id));
  }
  // a profile id is cleaned the way state files are, and an empty one is refused
  assert.throws(() => box.put('', Buffer.from(GPX)));
  assert.throws(() => box.put('../..', Buffer.from(GPX)));
  assert.ok(fs.existsSync(path.join(dir, 'secret')));
});

test('refusals: not an activity file 415, too large 413, too many waiting 507', async t => {
  const box = createInbox({ dir: tmp(t), limits: { fileBytes: 4096, maxFiles: 2, days: 30 } });
  assert.throws(() => box.put('u_1', Buffer.from('<html>')), e => e instanceof InboxError && e.status === 415 && e.code === 'not-activity');
  assert.throws(() => box.put('u_1', Buffer.from('')), e => e instanceof InboxError && e.status === 415);
  assert.throws(() => box.put('u_1', Buffer.concat([Buffer.from('<gpx>'), Buffer.alloc(5000, 32)])), e => e.status === 413 && e.code === 'too-large');
  box.put('u_1', Buffer.from(GPX));
  box.put('u_1', Buffer.from(TCX));
  assert.throws(() => box.put('u_1', fit()), e => e.status === 507 && e.code === 'inbox-full');
  // a file already waiting is still "accepted": the sender is told it arrived
  assert.equal(box.put('u_1', Buffer.from(GPX)).created, false);
  // the cap is per profile
  assert.equal(box.put('u_2', fit()).created, true);
});

test('files nobody collects go after the expiry, swept on access and for everyone', async t => {
  let now = 1_800_000_000_000;
  const dir = tmp(t);
  const box = createInbox({ dir, now: () => now, limits: { days: 30 } });
  const a = box.put('u_1', Buffer.from(GPX));
  box.put('u_2', Buffer.from(TCX));
  now += 29 * 86400000;
  assert.equal(box.list('u_1').length, 1);
  now += 2 * 86400000;
  assert.deepEqual(box.list('u_1'), []);
  assert.equal(box.file('u_1', a.id), null);
  assert.equal(box.sweepAll().removed, 1);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'u_2')).filter(n => n !== '.tmp'), []);
});

test('removeUser takes the whole folder, and only that one', async t => {
  const dir = tmp(t);
  const box = createInbox({ dir });
  box.put('u_1', Buffer.from(GPX));
  box.put('u_2', Buffer.from(GPX));
  box.removeUser('u_1');
  assert.equal(fs.existsSync(path.join(dir, 'u_1')), false);
  assert.equal(box.list('u_2').length, 1);
  assert.throws(() => box.removeUser(''));
  assert.ok(fs.existsSync(dir));
});

test('cleanTmp drops leftovers of uploads cut off by a restart', async t => {
  const dir = tmp(t);
  const box = createInbox({ dir });
  box.put('u_1', Buffer.from(GPX));
  fs.writeFileSync(path.join(dir, 'u_1', '.tmp', 'abc'), 'half');
  assert.equal(box.cleanTmp(), 1);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'u_1', '.tmp')), []);
});

test('readRaw: the bytes of a body up to a cap, binary-safe; past it 413', async () => {
  const bin = Buffer.from([0, 255, 0x80, 0x2e, 0x46]);
  assert.deepEqual(await readRaw(Readable.from([bin, bin]), 100), Buffer.concat([bin, bin]));
  await assert.rejects(readRaw(Readable.from([Buffer.alloc(60), Buffer.alloc(60)]), 100), e => e instanceof InboxError && e.status === 413);
});
