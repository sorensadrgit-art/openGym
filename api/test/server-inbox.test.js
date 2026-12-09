/* The upload address for activity files end to end (R14, D18, ADR 0017), against the real server.js
   in a child: off by default (every route a 404), turned on per profile with a session, a GPX
   POSTed the way FitoTrack sends it (no Content-Type, its own headers, the token in the path or in
   an Authorization header), listed, fetched and deleted by a signed-in device of the same profile
   only. A token reaches one profile's inbox and nothing else; a session cannot stand in for it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { boundPort } from './helpers.mjs';

const API = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECRET = crypto.randomBytes(32).toString('hex');
function mintSession(uid, sv = 0) {
  const payload = `${uid}:${Date.now() + 86400000}:${sv}:c`;
  return payload + '.' + crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
}
const USERS = [
  { id: 'u_in_1', name: 'One', created: new Date().toISOString() },
  { id: 'u_in_2', name: 'Two', created: new Date().toISOString() }
];
const gpx = (n = 0) => `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><gpx version="1.1" creator="FitoTrack" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Run ${n}</name><type>running</type><trkseg><trkpt lat="47.1" lon="8.5"><time>2026-12-01T07:00:00Z</time></trkpt><trkpt lat="47.11" lon="8.51"><time>2026-12-01T07:10:00Z</time></trkpt></trkseg></trk></gpx>`;
const FITO = { 'FitoTrack-Type': 'workout-gpx', 'FitoTrack-Timestamp': '1764572400000', 'FitoTrack-Workout-Type': 'running', 'FitoTrack-Comment': '' };

async function startServer(t, env = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-inbox-srv-'));
  fs.writeFileSync(path.join(dataDir, 'secret'), SECRET, { mode: 0o600 });
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({ users: USERS, creds: [], subs: [], invites: [] }));
  for (const u of USERS) fs.writeFileSync(path.join(dataDir, `state-${u.id}.json`), JSON.stringify({ _rev: 1, unit: 'kg', workouts: [] }));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: API, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: '0', DATA_DIR: dataDir, ORIGIN: 'http://localhost:8080', RP_ID: 'localhost', ...env }
  });
  const h = { log: '', dataDir };
  child.stdout.on('data', d => h.log += d);
  child.stderr.on('data', d => h.log += d);
  t.after(() => { child.kill('SIGKILL'); fs.rmSync(dataDir, { recursive: true, force: true }); });
  h.api = `http://127.0.0.1:${await boundPort(child, () => h.log)}`;
  h.call = async (method, p, { headers = {}, body } = {}) => {
    const r = await fetch(h.api + p, { method, headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
  };
  // A raw POST the way FitoTrack's HttpURLConnection makes it: its headers, the bytes, nothing else.
  h.post = async (p, bytes, headers = {}) => {
    const r = await fetch(h.api + p, { method: 'POST', headers, body: bytes });
    return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
  };
  h.raw = async (p, headers = {}) => { const r = await fetch(h.api + p, { headers }); return { status: r.status, buf: Buffer.from(await r.arrayBuffer()), headers: r.headers }; };
  return h;
}
const page = (uid, sv) => ({ Cookie: `gymsid=${mintSession(uid, sv)}`, 'Sec-Fetch-Site': 'same-origin' });
const bearer = tok => ({ Authorization: 'Bearer ' + tok });
const pathOf = url => new URL(url).pathname;
const tokenOf = url => pathOf(url).split('/').pop();
const ID = 'a'.repeat(64);

test('off by default: every inbox route is a 404 and /api/config says nothing', async t => {
  const h = await startServer(t);
  const cfg = await h.call('GET', '/api/config', { headers: page('u_in_1') });
  assert.equal(cfg.body.activity_uploads, undefined);
  const routes = [
    ['GET', '/api/inbox'], ['POST', '/api/inbox/address'], ['POST', '/api/inbox/address/revoke'], ['POST', '/api/inbox/clear'],
    ['GET', `/api/inbox/files/${ID}`], ['DELETE', `/api/inbox/files/${ID}`]
  ];
  for (const [m, p] of routes) assert.equal((await h.call(m, p, { headers: page('u_in_1'), ...(m === 'POST' ? { body: {} } : {}) })).status, 404, `${m} ${p}`);
  assert.equal((await h.post('/api/inbox/upload', gpx(), bearer('ogt_' + 'A'.repeat(43)))).status, 404);
  assert.equal((await h.post('/api/inbox/upload/ogt_' + 'A'.repeat(43), gpx())).status, 404);
});

test('on, but API_TOKENS=off: still off', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on', API_TOKENS: 'off' });
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).status, 404);
  assert.equal((await h.call('GET', '/api/config', { headers: page('u_in_1') })).body.activity_uploads, undefined);
});

test('under BASE_PATH the address carries the prefix, the one path nginx forwards to the api', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on', BASE_PATH: '/gym/' });
  const on = await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} });
  assert.equal(on.status, 200);
  assert.equal(on.body.address.base, 'http://localhost:8080/gym/api/inbox/upload');
  assert.match(on.body.address.url, /^http:\/\/localhost:8080\/gym\/api\/inbox\/upload\/ogt_[A-Za-z0-9_-]{43}$/);
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.address.url, on.body.address.url);
  // nginx takes the prefix off on the way in: the api itself answers below /api.
  const up = await h.post(pathOf(on.body.address.url).replace(/^\/gym/, ''), gpx(1), FITO);
  assert.equal(up.status, 201);
});

test('an address: made with a session, shown again, a GPX sent the FitoTrack way, listed, fetched, deleted', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on' });
  const cfg = await h.call('GET', '/api/config', { headers: page('u_in_1') });
  assert.deepEqual(cfg.body.activity_uploads, { maxMB: 5, maxFiles: 50, days: 30 });
  assert.equal((await h.call('GET', '/api/config')).body.activity_uploads, undefined, 'not to a stranger');
  assert.equal((await h.call('GET', '/api/inbox')).status, 401);
  assert.equal((await h.call('POST', '/api/inbox/address', { body: {} })).status, 401);
  const empty = await h.call('GET', '/api/inbox', { headers: page('u_in_1') });
  assert.deepEqual(empty.body, { address: { on: false }, files: [], limits: { maxMB: 5, maxFiles: 50, days: 30 } });

  const on = await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} });
  assert.equal(on.status, 200);
  assert.equal(on.body.address.on, true);
  assert.match(on.body.address.url, /^http:\/\/localhost:8080\/api\/inbox\/upload\/ogt_[A-Za-z0-9_-]{43}$/);
  assert.equal(on.body.address.base, 'http://localhost:8080/api/inbox/upload');
  assert.equal(on.body.address.token, tokenOf(on.body.address.url));
  // shown again, sealed in db.json, never there in the clear
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.address.url, on.body.address.url);
  const tok = tokenOf(on.body.address.url);
  assert.ok(!fs.readFileSync(path.join(h.dataDir, 'db.json'), 'utf8').includes(tok.slice(4)));
  // listed with the profile's tokens, as its own kind
  const list = await h.call('GET', '/api/tokens', { headers: page('u_in_1') });
  assert.equal(list.body.tokens.find(x => x.kind === 'inbox')?.name, 'Activity upload address');

  // FitoTrack 16.3 and older: the token in the address, no Content-Type, its own headers
  const up = await h.post(pathOf(on.body.address.url), gpx(1), FITO);
  assert.equal(up.status, 201);
  assert.equal(up.body.kind, 'gpx');
  assert.match(up.body.id, /^[0-9a-f]{64}$/);
  // the same run sent again (a retry after a lost answer) is the same file
  const again = await h.post(pathOf(on.body.address.url), gpx(1), FITO);
  assert.deepEqual([again.status, again.body.id], [200, up.body.id]);
  // newer FitoTrack and scripts: the bare address with the token in the Authorization header,
  // whatever Content-Type the client claims
  const two = await h.post('/api/inbox/upload', gpx(2), { ...bearer(tok), 'Content-Type': 'application/x-www-form-urlencoded' });
  assert.equal(two.status, 201);

  const inbox = await h.call('GET', '/api/inbox', { headers: page('u_in_1') });
  assert.deepEqual(inbox.body.files.map(f => f.id).sort(), [up.body.id, two.body.id].sort());
  const f = inbox.body.files.find(x => x.id === up.body.id);
  assert.equal(f.kind, 'gpx');
  assert.equal(f.size, Buffer.byteLength(gpx(1)));
  assert.ok(f.received > Date.now() - 60000);
  assert.ok(inbox.body.address.used > 0, 'the address says when it was last used');

  const got = await h.raw(`/api/inbox/files/${up.body.id}`, page('u_in_1'));
  assert.equal(got.status, 200);
  assert.equal(got.buf.toString('utf8'), gpx(1));
  assert.equal(got.headers.get('content-type'), 'application/octet-stream');
  assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.match(got.headers.get('content-security-policy'), /sandbox/);
  assert.match(got.headers.get('content-disposition'), /^attachment; filename="activity\.gpx"$/);
  assert.match(got.headers.get('cache-control'), /no-store/);

  const del = await h.call('DELETE', `/api/inbox/files/${up.body.id}`, { headers: page('u_in_1') });
  assert.deepEqual([del.status, del.body.removed], [200, true]);
  assert.equal((await h.raw(`/api/inbox/files/${up.body.id}`, page('u_in_1'))).status, 404);
  assert.equal((await h.call('DELETE', `/api/inbox/files/${up.body.id}`, { headers: page('u_in_1') })).body.removed, false);
  // "Reset everything": the rest goes in one call
  const cleared = await h.call('POST', '/api/inbox/clear', { headers: page('u_in_1'), body: {} });
  assert.deepEqual([cleared.status, cleared.body.removed], [200, 1]);
  assert.deepEqual((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.files, []);

  // the upload is in the admin activity log like any token write, never the token
  const audit = fs.readFileSync(path.join(h.dataDir, 'audit.log'), 'utf8');
  assert.match(audit, /"ev":"token\.write"[^\n]*Activity upload address: gpx/);
  assert.ok(!audit.includes(tok.slice(4)));
});

test("isolation: one profile's token, session and ids reach only its own inbox", async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on' });
  const a = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address;
  const b = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_2'), body: {} })).body.address;
  assert.notEqual(a.url, b.url);
  const fileA = (await h.post(pathOf(a.url), gpx(1))).body.id;
  // B's session sees none of A's files, and cannot read or delete one by its id
  assert.deepEqual((await h.call('GET', '/api/inbox', { headers: page('u_in_2') })).body.files, []);
  assert.equal((await h.raw(`/api/inbox/files/${fileA}`, page('u_in_2'))).status, 404);
  assert.equal((await h.call('DELETE', `/api/inbox/files/${fileA}`, { headers: page('u_in_2') })).body.removed, false);
  assert.equal((await h.call('POST', '/api/inbox/clear', { headers: page('u_in_2'), body: {} })).body.removed, 0);
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.files.length, 1);
  // B's token drops into B's inbox, whatever it is sent beside
  await h.post(pathOf(b.url), gpx(2), { ...page('u_in_1') });
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.files.length, 1);
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_2') })).body.files.length, 1);

  // the upload token is good for uploading and nothing else
  const tokA = tokenOf(a.url);
  for (const [m, p] of [['GET', '/api/inbox'], ['GET', `/api/inbox/files/${fileA}`], ['GET', '/api/token/me'], ['GET', '/api/token/data'], ['GET', '/api/data'], ['GET', '/api/me']]) {
    assert.equal((await h.call(m, p, { headers: bearer(tokA) })).status, 401, `${m} ${p}`);
  }
  assert.equal((await h.call('DELETE', `/api/inbox/files/${fileA}`, { headers: bearer(tokA) })).status, 401);
  // an ordinary API token, even one that may change workouts, cannot upload
  const api = (await h.call('POST', '/api/tokens', { headers: page('u_in_1'), body: { scopes: { workouts: 'apply' } } })).body.token;
  assert.equal((await h.post('/api/inbox/upload', gpx(3), bearer(api))).status, 401);
  assert.equal((await h.post('/api/inbox/upload/' + api, gpx(3))).status, 404);
  // the calendar feed's token cannot either
  const cal = tokenOf((await h.call('POST', '/api/calendar', { headers: page('u_in_1'), body: {} })).body.url.replace(/\.ics$/, ''));
  assert.equal((await h.post('/api/inbox/upload/' + cal, gpx(3))).status, 404);
  // a session is not a token: no upload on a cookie, nor on a session sent as a Bearer
  assert.equal((await h.post('/api/inbox/upload', gpx(4), page('u_in_1'))).status, 401);
  assert.equal((await h.post('/api/inbox/upload', gpx(4), bearer(mintSession('u_in_1')))).status, 401);
  // a made-up address is a plain 404
  assert.equal((await h.post('/api/inbox/upload/ogt_' + 'A'.repeat(43), gpx(5))).status, 404);
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.files.length, 1);
});

test('names are the server\'s: a traversal in the path reaches no file', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on' });
  const a = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address;
  await h.post(pathOf(a.url), gpx(1));
  for (const p of ['/api/inbox/files/..%2F..%2Fdb.json', '/api/inbox/files/../../db.json', '/api/inbox/files/%2e%2e%2fsecret',
    '/api/inbox/files/' + 'A'.repeat(64), '/api/inbox/files/' + ID + '.gpx', '/api/inbox/files/' + ID + '/..', '/api/inbox/files/secret']) {
    const r = await h.raw(p, page('u_in_1'));
    assert.ok(r.status === 404 || r.status === 400, `${p}: ${r.status}`);
    assert.ok(!r.buf.toString().includes(SECRET) && !r.buf.toString().includes('"users"'), p);
  }
  // only names the server made are on disk
  const names = fs.readdirSync(path.join(h.dataDir, 'inbox', 'u_in_1')).filter(n => n !== '.tmp');
  assert.equal(names.length, 1);
  assert.match(names[0], /^[0-9a-f]{64}\.gpx$/);
});

test('refusals: not an activity file 415, too large 413, too many waiting 507, too often 429', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on', TOKEN_WRITES_PER_HOUR: '60' });
  const a = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address;
  const p = pathOf(a.url);
  const html = await h.post(p, '<html><body><gpx></gpx></body></html>', { 'Content-Type': 'application/gpx+xml' });
  assert.deepEqual([html.status, html.body.code], [415, 'not-activity']);
  const big = await h.post(p, Buffer.concat([Buffer.from('<gpx>'), Buffer.alloc(5 * 1024 * 1024 + 10, 32)]));
  assert.deepEqual([big.status, big.body.code], [413, 'too-large']);
  // FitoTrack's backup export (a zip) is refused, so only workouts belong on this address
  assert.equal((await h.post(p, Buffer.from('PK\u0003\u0004backup'), { 'FitoTrack-Type': 'backup' })).status, 415);
  assert.deepEqual((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.files, []);
  for (let i = 0; i < 50; i++) assert.equal((await h.post(p, gpx(i))).status, 201, `file ${i}`);
  const full = await h.post(p, gpx(99));
  assert.deepEqual([full.status, full.body.code], [507, 'inbox-full']);
});

test('too often: past TOKEN_WRITES_PER_HOUR an upload is a 429 with Retry-After', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on', TOKEN_WRITES_PER_HOUR: '2' });
  const p = pathOf((await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address.url);
  assert.equal((await h.post(p, gpx(1))).status, 201);
  assert.equal((await h.post(p, gpx(2))).status, 201);
  const third = await h.post(p, gpx(3));
  assert.equal(third.status, 429);
  assert.ok(+third.headers.get('retry-after') > 0);
});

test('a new address ends the old; Turn off, sign out everywhere and deleting the account end it', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on' });
  const a = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address;
  // asked again without renew: the same address
  assert.equal((await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address.url, a.url);
  const b = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: { renew: true } })).body.address;
  assert.notEqual(a.url, b.url);
  assert.equal((await h.post(pathOf(a.url), gpx(1))).status, 404);
  assert.equal((await h.post(pathOf(b.url), gpx(1))).status, 201);
  // turning the address off keeps what already arrived
  assert.deepEqual((await h.call('POST', '/api/inbox/address/revoke', { headers: page('u_in_1'), body: {} })).body.address, { on: false });
  assert.equal((await h.post(pathOf(b.url), gpx(2))).status, 404);
  assert.equal((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.files.length, 1);
  // sign out everywhere ends the address with the sessions
  const c = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address;
  assert.equal((await h.call('POST', '/api/logout/all', { headers: page('u_in_1') })).status, 200);
  assert.equal((await h.post(pathOf(c.url), gpx(3))).status, 404);
  assert.deepEqual((await h.call('GET', '/api/inbox', { headers: page('u_in_1', 1) })).body.address, { on: false });

  // deleting the account takes its inbox with it
  const d = (await h.call('POST', '/api/inbox/address', { headers: page('u_in_2'), body: {} })).body.address;
  assert.equal((await h.post(pathOf(d.url), gpx(4))).status, 201);
  assert.ok(fs.existsSync(path.join(h.dataDir, 'inbox', 'u_in_2')));
  // A paired phone's token (`b`) is its own proof for a profile without a password.
  const pb = `u_in_2:${Date.now() + 86400000}:0:b`;
  const paired = pb + '.' + crypto.createHmac('sha256', SECRET).update(pb).digest('base64url');
  const gone = await h.call('POST', '/api/account/delete', { headers: bearer(paired), body: { name: 'Two' } });
  assert.equal(gone.status, 200, JSON.stringify(gone.body));
  assert.equal(fs.existsSync(path.join(h.dataDir, 'inbox', 'u_in_2')), false);
  assert.equal((await h.post(pathOf(d.url), gpx(5))).status, 404);
});

test('a file older than the expiry is gone at the next look', async t => {
  const h = await startServer(t, { ACTIVITY_UPLOADS: 'on' });
  const p = pathOf((await h.call('POST', '/api/inbox/address', { headers: page('u_in_1'), body: {} })).body.address.url);
  const id = (await h.post(p, gpx(1))).body.id;
  const f = path.join(h.dataDir, 'inbox', 'u_in_1', id + '.gpx');
  const old = (Date.now() - 31 * 86400000) / 1000;
  fs.utimesSync(f, old, old);
  assert.deepEqual((await h.call('GET', '/api/inbox', { headers: page('u_in_1') })).body.files, []);
  assert.equal(fs.existsSync(f), false);
});

test('the bundled nginx keeps the upload address out of its access log', () => {
  const conf = fs.readFileSync(path.join(API, '..', 'web', 'nginx.conf.template'), 'utf8');
  const block = conf.split('location ^~ ${BASE_PATH}/api/inbox/upload')[1]?.split('\n    }')[0] || '';
  assert.match(block, /access_log off;/);
  assert.match(block, /client_max_body_size 5m;/);
});
