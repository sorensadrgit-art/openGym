/* /api/data carries a server revision: GET hands it out, PUT with `baseRev` is refused (409, with
   the current document) when another write landed in between, PUT without `baseRev` overwrites
   as clients from before revisions always did. Real server.js in a child. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { boundPort, fixtureProcessEnv } from './helpers.mjs';

const API = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECRET = crypto.randomBytes(32).toString('hex');

function mintSession(uid, { sv = 0, expires = Date.now() + 86400000, secret = SECRET } = {}) {
  const payload = `${uid}:${expires}:${sv}`;
  return payload + '.' + crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}
const headers = (uid, session) => ({ Cookie: `gymsid=${mintSession(uid, session)}`, 'Content-Type': 'application/json' });

async function startServer(t, options = {}, { isolated = false, secret = SECRET } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-rev-'));
  let stop;
  t.after(async () => {
    try { await stop?.(); }
    finally { fs.rmSync(dataDir, { recursive: true, force: true }); }
  });
  fs.writeFileSync(path.join(dataDir, 'secret'), secret, { mode: 0o600 });
  const users = ['u_rev_1', 'u_rev_2'].map(id => ({ id, name: id, created: new Date().toISOString() }));
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({ users, creds: [], subs: [], invites: [] }));

  async function listen() {
    const child = spawn(process.execPath, ['server.js'], {
      cwd: API, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...(isolated ? fixtureProcessEnv() : process.env), ...options, PORT: '0', DATA_DIR: dataDir, ORIGIN: 'http://localhost:8080', RP_ID: 'localhost' }
    });
    const exited = once(child, 'exit');
    stop = () => { child.kill('SIGKILL'); return exited; };
    let log = '';
    child.stdout.on('data', d => log += d);
    child.stderr.on('data', d => log += d);
    // The boot line reports the bound port and is also the readiness signal.
    const port = await boundPort(child, () => log);
    return { api: `http://127.0.0.1:${port}`, dataDir, logs: () => log, restart: async () => { await stop(); return listen(); } };
  }
  return listen();
}

async function request(h, route, auth, body) {
  const r = await fetch(h.api + route, { headers: auth, ...(body ? { method: 'PUT', body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json() };
}

test('opt-in operation logs report save and session outcomes without request fields', async t => {
  const h = await startServer(t, { API_OPERATION_LOG: '1' });
  await request(h, '/api/me', {});
  await request(h, '/api/data?note=sensitive', headers('u_rev_1'), { state: {}, baseRev: 0 });
  await request(h, '/api/data', headers('u_rev_1'), { state: { workouts: [], routines: [] }, baseRev: 0 });
  const events = () => h.logs().split('\n').filter(l => l.startsWith('api-operation ')).map(l => JSON.parse(l.slice(14)));
  for (let n = 0; n < 50 && events().length < 3; n++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(events().map(e => [e.operation, e.status]), [['session', 401], ['save', 400], ['save', 200]]);
  for (const e of events()) {
    assert.deepEqual(Object.keys(e).sort(), ['ms', 'operation', 'status']);
    assert.ok(e.ms >= 0);
  }
});

test('an API restart keeps the session and workout; a PUT with the old base revision returns 409 without changing the document', async t => {
  const h = await startServer(t);
  const auth = headers('u_rev_1');
  const workout = { id: 'saved', d: '2026-09-01', entries: [{ id: '0001', sets: [{ w: 20, r: 8, done: true }] }] };
  const first = { baseRev: 0, stamped: true, state: { workouts: [workout], routines: [] } };
  const saved = await request(h, '/api/data', auth, first);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.rev, 1);
  assert.ok(saved.body.wid);

  const restarted = await h.restart();
  const reloaded = await request(restarted, '/api/data', auth);
  assert.equal(reloaded.status, 200);
  assert.equal(reloaded.body.rev, 1);
  assert.equal(reloaded.body.state._wid, saved.body.wid);
  assert.deepEqual(reloaded.body.state.workouts, [workout]);

  const stale = await request(restarted, '/api/data', auth, first);
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.body, { error: 'conflict', ...reloaded.body });
  assert.deepEqual(await request(restarted, '/api/data', auth), reloaded);

  const second = await request(restarted, '/api/data', auth, {
    baseRev: 1, baseWid: saved.body.wid, stamped: true,
    state: { workouts: [workout], routines: [{ id: 'r2', name: 'New routine', ex: [] }] }
  });
  assert.equal(second.status, 200);
  assert.equal(second.body.rev, 2);
  const latest = await request(restarted, '/api/data', auth);
  assert.deepEqual(latest.body.state.routines.map(r => r.id), ['r2']);
  assert.deepEqual(latest.body.state.workouts, [workout]);
});

test('a stale device can reconcile and retry without syncing its active workout or crossing profiles', async t => {
  const secret = crypto.randomBytes(32).toString('hex');
  const h = await startServer(t, {}, { isolated: true, secret });
  const uidA = 'u_rev_1', uidB = 'u_rev_2';
  const expires = Date.now() + 86400000;
  const sameOrigin = { 'Content-Type': 'application/json', Origin: 'http://localhost:8080', 'Sec-Fetch-Site': 'same-origin' };
  const auth = (uid, offset) => ({ ...headers(uid, { expires: expires + offset, secret }), ...sameOrigin });
  const a1 = auth(uidA, 0), a2 = auth(uidA, 1), b = auth(uidB, 2);
  const read = client => request(h, '/api/data', client);
  const revision = client => request(h, '/api/data/rev', client);
  const write = (client, state, baseRev, baseWid) =>
    request(h, '/api/data', client, { state, baseRev, baseWid, stamped: true });
  const onDisk = uid => JSON.parse(fs.readFileSync(path.join(h.dataDir, `state-${uid}.json`), 'utf8'));
  const assertSaved = ({ status, body }, rev, previousWid) => {
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.rev, rev);
    assert.ok(typeof body.wid === 'string' && body.wid.length);
    assert.notEqual(body.wid, previousWid);
    return body.wid;
  };
  const assertRevision = async (client, rev, wid) => {
    assert.deepEqual(await revision(client), { status: 200, body: { rev, ...(wid ? { wid } : {}) } });
  };
  assert.deepEqual(await request(h, '/api/health', sameOrigin), { status: 200, body: { ok: true, writable: true } });
  assert.notEqual(a1.Cookie, a2.Cookie);
  for (const [client, id] of [[a1, uidA], [a2, uidA], [b, uidB]]) {
    assert.deepEqual(await request(h, '/api/me', client), { status: 200, body: { user: { id, name: id, admin: false } } });
  }

  const base = { unit: 'kg', _ts: 100, workouts: [], routines: [] };
  const onlyB = { id: 'workout-b-only', d: '2026-09-02' };
  const widB = assertSaved(await write(b, { ...base, _ts: 150, workouts: [onlyB] }, 0), 1);
  const beforeB = await read(b);
  const diskB = onDisk(uidB);
  assert.equal(beforeB.status, 200);
  assert.equal(beforeB.body.rev, 1);
  assert.equal(beforeB.body.state._wid, widB);
  assert.deepEqual(beforeB.body.state.workouts, [onlyB]);
  const assertBUnchanged = async () => {
    assert.deepEqual(await read(b), beforeB);
    await assertRevision(b, 1, widB);
    assert.deepEqual(onDisk(uidB), diskB);
  };
  await assertBUnchanged();
  for (const client of [a1, a2]) {
    assert.deepEqual(await read(client), { status: 200, body: { state: null, rev: 0 } });
    await assertRevision(client, 0);
  }
  assert.deepEqual(await write(a1, base, 1, widB), { status: 409, body: { error: 'conflict', state: null, rev: 0 } });

  const wid1 = assertSaved(await write(a1, base, 0), 1);
  const fromA1 = await read(a1), fromA2 = await read(a2);
  for (const { status, body: { state, rev } } of [fromA1, fromA2]) {
    assert.equal(status, 200);
    assert.equal(rev, 1);
    assert.equal(state._wid, wid1);
    assert.deepEqual(state.workouts, []);
    assert.deepEqual(state.routines, []);
  }

  assert.equal(fromA1.body.rev, beforeB.body.rev);
  assert.notEqual(wid1, widB);
  const diskBytes = uid => fs.readFileSync(path.join(h.dataDir, `state-${uid}.json`));
  const beforeForeignDisk = [diskBytes(uidA), diskBytes(uidB)];
  const foreignEdit = { ...base, _ts: 175, workouts: [{ id: 'foreign-wid-write', d: '2026-09-02' }] };
  const foreign = await write(a1, foreignEdit, fromA1.body.rev, widB);
  assert.deepEqual(foreign, { status: 409, body: { error: 'conflict', rev: 1, state: fromA1.body.state } });
  assert.deepEqual(await read(a1), fromA1);
  assert.deepEqual(await read(a2), fromA2);
  await assertRevision(a1, 1, wid1);
  await assertRevision(a2, 1, wid1);
  await assertBUnchanged();
  assert.deepEqual([diskBytes(uidA), diskBytes(uidB)], beforeForeignDisk);

  const workout = { id: 'workout-a', d: '2026-09-01', entries: [{ id: '0001', sets: [{ w: 20, r: 8, done: true }] }] };
  const routine = { id: 'routine-a', name: 'Synthetic routine', ex: [] };
  const active = { id: 'active-local-a2' };
  const pendingA2 = { ...fromA2.body.state, _ts: 300, routines: [routine], active };
  const wid2 = assertSaved(await write(a1, { ...fromA1.body.state, _ts: 200, workouts: [workout] }, fromA1.body.rev, fromA1.body.state._wid), 2, wid1);
  const accepted = await read(a1);
  const diskAtRev2 = onDisk(uidA);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.rev, 2);
  assert.equal(accepted.body.state._wid, wid2);
  assert.deepEqual(accepted.body.state.workouts, [workout]);
  assert.deepEqual(accepted.body.state.routines, []);

  const stale = await write(a2, pendingA2, fromA2.body.rev, fromA2.body.state._wid);
  assert.deepEqual(stale, { status: 409, body: { error: 'conflict', ...accepted.body } });
  assert.equal(Object.hasOwn(stale.body.state, 'active'), false);
  assert.deepEqual(await read(a2), accepted);
  await assertRevision(a2, 2, wid2);
  assert.deepEqual(onDisk(uidA), diskAtRev2);
  await assertBUnchanged();

  // This supplies the reconciled document explicitly; it does not test the client merger.
  const reconciled = { ...stale.body.state, _ts: pendingA2._ts, routines: pendingA2.routines, active };
  const wid3 = assertSaved(await write(a2, reconciled, stale.body.rev, stale.body.state._wid), 3, wid2);
  const savedA = await read(a1);
  const diskAtRev3 = onDisk(uidA);
  for (const snapshot of [savedA, await read(a2)]) {
    assert.deepEqual(snapshot, savedA);
    assert.equal(snapshot.status, 200);
    assert.equal(snapshot.body.rev, 3);
    assert.equal(snapshot.body.state._wid, wid3);
    assert.equal(Object.hasOwn(snapshot.body.state, 'active'), false);
    assert.deepEqual(snapshot.body.state.workouts, [workout]);
    assert.deepEqual(snapshot.body.state.routines, [routine]);
  }
  await assertRevision(a1, 3, wid3);
  await assertRevision(a2, 3, wid3);
  assert.equal(Object.hasOwn(diskAtRev3, 'active'), false);
  assert.deepEqual(diskAtRev3.workouts, [workout]);
  assert.deepEqual(diskAtRev3.routines, [routine]);
  assert.deepEqual(await write(a2, pendingA2, 2, wid2), { status: 409, body: { error: 'conflict', ...savedA.body } });
  assert.deepEqual(onDisk(uidA), diskAtRev3);
  await assertBUnchanged();

  const reverse = { ...onlyB, d: '2026-09-03' };
  const widB2 = assertSaved(await write(b, { ...beforeB.body.state, _ts: 350, workouts: [reverse] }, 1, widB), 2, widB);
  const savedB = await read(b);
  const finalDiskB = onDisk(uidB);
  assert.equal(savedB.status, 200);
  assert.deepEqual(savedB.body.state.workouts, [reverse]);
  assert.deepEqual(savedB.body.state.routines, []);
  await assertRevision(b, 2, widB2);
  for (const route of ['/api/data', '/api/data/rev']) {
    assert.deepEqual(await request(h, route, sameOrigin), { status: 401, body: { error: 'not signed in' } });
  }
  assert.deepEqual(await write(sameOrigin, base, 3, wid3), { status: 401, body: { error: 'not signed in' } });
  assert.deepEqual(await read(a1), savedA);
  assert.deepEqual(await read(a2), savedA);
  assert.deepEqual(await read(b), savedB);
  assert.deepEqual(onDisk(uidA), diskAtRev3);
  assert.deepEqual(onDisk(uidB), finalDiskB);
});

test('competing conditional writes commit once and replaying the winner conflicts', async t => {
  const h = await startServer(t, {}, { isolated: true });
  const uid = 'u_rev_1';
  const expires = Date.now() + 86400000;
  const clients = [expires, expires + 1].map(expires => ({
    ...headers(uid, { expires }), Origin: 'http://localhost:8080', 'Sec-Fetch-Site': 'same-origin'
  }));
  assert.ok(clients[0].Cookie !== clients[1].Cookie, 'clients must use distinct sessions');
  const read = client => request(h, '/api/data', client);
  const revision = client => request(h, '/api/data/rev', client);
  assert.deepEqual(await request(h, '/api/health', clients[0]), { status: 200, body: { ok: true, writable: true } });
  for (const client of clients) {
    assert.deepEqual(await request(h, '/api/me', client), { status: 200, body: { user: { id: uid, name: uid, admin: false } } });
    assert.deepEqual(await read(client), { status: 200, body: { state: null, rev: 0 } });
  }
  const put = async (client, body) => {
    const r = await fetch(`${h.api}/api/data`, { method: 'PUT', headers: client, body });
    return { status: r.status, body: await r.json() };
  };
  const diskFile = path.join(h.dataDir, `state-${uid}.json`);
  const baseState = { unit: 'kg', _ts: 100, workouts: [], routines: [] };
  const seeded = await put(clients[0], JSON.stringify({ state: baseState, baseRev: 0, stamped: true }));
  assert.equal(seeded.status, 200);
  assert.equal(seeded.body.rev, 1);
  const base = await read(clients[0]);
  assert.deepEqual(await read(clients[1]), base);
  assert.equal(base.status, 200);
  const { rev: baseRev, state: { _wid: baseWid } } = base.body;
  assert.equal(baseRev, 1);
  assert.equal(baseWid, seeded.body.wid);
  assert.deepEqual(base.body.state.workouts, []);
  assert.deepEqual(base.body.state.routines, []);
  assert.ok(typeof baseWid === 'string' && baseWid.length);
  const baseDisk = JSON.parse(fs.readFileSync(diskFile, 'utf8'));

  const edits = [
    { id: 'competing-left', d: '2026-09-01', entries: [] },
    { id: 'competing-right', d: '2026-09-02', entries: [] }
  ];
  const payloads = edits.map((edit, i) => JSON.stringify({
    state: { ...base.body.state, _ts: 200 + i, workouts: [edit] }, baseRev, baseWid, stamped: true
  }));
  const replies = await Promise.all(payloads.map((payload, i) => put(clients[i], payload)));
  assert.deepEqual(replies.map(reply => reply.status).sort(), [200, 409]);
  const winner = replies.findIndex(reply => reply.status === 200);
  const loser = 1 - winner;
  const { body: receipt } = replies[winner];
  assert.deepEqual(receipt, { ok: true, ts: 200 + winner, rev: baseRev + 1, wid: receipt.wid });
  assert.ok(typeof receipt.wid === 'string' && receipt.wid.length);
  assert.notEqual(receipt.wid, baseWid);

  const saved = await read(clients[winner]);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.rev, baseRev + 1);
  assert.equal(saved.body.state._wid, receipt.wid);
  assert.equal(saved.body.state._ts, 200 + winner);
  assert.deepEqual(saved.body.state.workouts, [edits[winner]]);
  assert.deepEqual(saved.body.state.routines, []);
  const conflict = { status: 409, body: { error: 'conflict', rev: baseRev + 1, state: saved.body.state } };
  assert.deepEqual(replies[loser], conflict);

  const diskBytes = fs.readFileSync(diskFile);
  const disk = JSON.parse(diskBytes.toString('utf8'));
  assert.equal(disk._rev, baseRev + 1);
  assert.equal(disk._wid, receipt.wid);
  assert.equal(disk._ts, 200 + winner);
  assert.deepEqual(disk._wids, [...baseDisk._wids, baseWid]);
  const { _unstamped, _prior, ...publicDisk } = disk;
  assert.deepEqual(saved.body, { state: publicDisk, rev: baseRev + 1 });
  assert.deepEqual(disk.workouts, [edits[winner]]);
  const assertWinnerUnchanged = async () => {
    for (const client of clients) {
      assert.deepEqual(await read(client), saved);
      assert.deepEqual(await revision(client), { status: 200, body: { rev: baseRev + 1, wid: receipt.wid } });
    }
    assert.deepEqual(fs.readFileSync(diskFile), diskBytes);
  };
  await assertWinnerUnchanged();
  assert.deepEqual(await put(clients[winner], payloads[winner]), conflict);
  await assertWinnerUnchanged();
});

test('GET/PUT /api/data: revisions, conditional writes and the legacy overwrite', async t => {
  const h = await startServer(t);
  const uid = 'u_rev_1';
  const get = async () => { const r = await fetch(`${h.api}/api/data`, { headers: headers(uid) }); return { status: r.status, body: await r.json() }; };
  const put = async body => { const r = await fetch(`${h.api}/api/data`, { method: 'PUT', headers: headers(uid), body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const onDisk = () => JSON.parse(fs.readFileSync(path.join(h.dataDir, `state-${uid}.json`), 'utf8'));

  // nothing synced yet
  let r = await get();
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { state: null, rev: 0 });

  // first write against rev 0
  r = await put({ state: { _ts: 100, workouts: [{ id: 'w1', d: '2026-09-01' }], routines: [], active: { id: 'running' } }, baseRev: 0 });
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.rev, 1);
  assert.equal(r.body.ts, 100);
  assert.equal(onDisk()._rev, 1);
  assert.equal('active' in onDisk(), false, 'active is stripped');

  r = await get();
  assert.equal(r.body.rev, 1);
  assert.equal(r.body.state._rev, 1);
  assert.deepEqual(r.body.state.workouts.map(w => w.id), ['w1']);

  // the same baseRev again — someone else already wrote rev 1 — is a conflict, and the current
  // document comes back with it
  r = await put({ state: { _ts: 200, workouts: [], routines: [] }, baseRev: 0 });
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'conflict');
  assert.equal(r.body.rev, 1);
  assert.deepEqual(r.body.state.workouts.map(w => w.id), ['w1']);
  assert.deepEqual(onDisk().workouts.map(w => w.id), ['w1'], 'a refused write changes nothing');

  // a client from before revisions sends no baseRev and overwrites, as it always did
  r = await put({ state: { _ts: 300, workouts: [{ id: 'w2', d: '2026-09-02' }], routines: [] } });
  assert.equal(r.status, 200);
  assert.equal(r.body.rev, 2);
  assert.deepEqual(onDisk().workouts.map(w => w.id), ['w2']);

  // a matching baseRev goes through; a client-supplied _rev is ignored
  r = await put({ state: { _ts: 400, _rev: 99, workouts: [{ id: 'w3', d: '2026-09-03' }], routines: [] }, baseRev: 2 });
  assert.equal(r.status, 200);
  assert.equal(r.body.rev, 3);
  assert.equal(onDisk()._rev, 3);

  // an explicit null is "no baseRev", not "rev null"
  r = await put({ state: { _ts: 500, workouts: [], routines: [] }, baseRev: null });
  assert.equal(r.status, 200);
  assert.equal(r.body.rev, 4);

  // a baseRev that is a string never matches (no coercion)
  r = await put({ state: { _ts: 600, workouts: [], routines: [] }, baseRev: '4' });
  assert.equal(r.status, 409);

  // the shape check still comes first
  r = await put({ state: { workouts: 'nope' }, baseRev: 4 });
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'invalid state');
  assert.equal(onDisk()._rev, 4);
});

// `{}` keeps every rule this route has and still empties the profile: it is
// an object, it is not an array, `workouts` and `routines` are absent (which is legal — a client
// fills its own defaults), so the document on disk becomes `{"_rev":n+1}` with every routine,
// workout and weigh-in gone, and the revision keeps counting so the next poll sees nothing wrong.
// No shipped client sends it: the web and mobile clients push a state built on DEF, which always
// carries its keys.
test('PUT /api/data refuses an empty object, which would wipe the profile and keep counting', async t => {
  const h = await startServer(t);
  const uid = 'u_rev_1';
  const put = async body => { const r = await fetch(`${h.api}/api/data`, { method: 'PUT', headers: headers(uid), body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const rev = async () => (await fetch(`${h.api}/api/data/rev`, { headers: headers(uid) }).then(r => r.json())).rev;
  const onDisk = () => JSON.parse(fs.readFileSync(path.join(h.dataDir, `state-${uid}.json`), 'utf8'));

  assert.equal((await put({ state: { _ts: 100, workouts: [{ id: 'w1', d: '2026-09-01' }], routines: [] } })).status, 200);
  assert.equal(await rev(), 1);

  // `_rev` and `_ts` are this route's own bookkeeping — it stamps the one and echoes the other —
  // so a document carrying nothing but those is the same empty push wearing a hat, and did the
  // same damage: `{"_rev":5}` wrote `{"_rev":2}` over the profile.
  for (const state of [{}, { _rev: 5 }, { _ts: Date.now() }, { _rev: 5, _ts: Date.now() }]) {
    const r = await put({ state, baseRev: 1 });
    assert.equal(r.status, 400, `state: ${JSON.stringify(state)}`);
    assert.equal(r.body.error, 'state required');
  }
  assert.equal(await rev(), 1, 'nothing was written');
  assert.deepEqual(onDisk().workouts.map(w => w.id), ['w1'], 'the profile is still there');

  // …and a document that carries one real key alongside them is a profile, and goes through.
  assert.equal((await put({ state: { _rev: 99, _ts: 1, routines: [] }, baseRev: 1, stamped: true })).status, 200);
  assert.equal(await rev(), 2);
});

test('bookkeeping-only writes and new duplicate ids cannot replace the last good snapshot', async t => {
  const h = await startServer(t);
  const auth = headers('u_rev_1');
  const write = body => request(h, '/api/data', auth, { stamped: true, ...body });
  const state = { workouts: [{ id: 'day', entries: [] }], routines: [{ id: 'plan', ex: [] }],
    favourites: ['0010'], programmes: [{ id: 'cycle' }], unit: 'kg', active: { id: 'local' } };
  assert.equal((await write({ state, baseRev: 0 })).status, 200);
  const saved = await request(h, '/api/data', auth);
  assert.equal(saved.body.state.active, undefined);
  assert.deepEqual(saved.body.state.programmes, state.programmes);
  for (const patch of [{ _wid: 'a', _wids: [], _ts: 1 }, { active: {} }, { _rev: 1, _wid: 'a' },
    { ...state, workouts: [...state.workouts, { id: 'day', entries: [{ id: '0010' }] }] },
    { ...state, routines: [...state.routines, ...state.routines] }]) {
    assert.equal((await write({ state: patch, baseRev: 1 })).status, 400);
    assert.deepEqual(await request(h, '/api/data', auth), saved);
  }
  const update = { ...state, workouts: [{ id: 'day', name: 'Edited' }] };
  assert.equal((await write({ state: update, baseRev: 1 })).status, 200);
  assert.equal((await write({ state: update, baseRev: 1 })).status, 409);
  assert.equal((await write({ state: { ...update, workouts: [] }, baseRev: 2 })).status, 200);
  const final = await request(h, '/api/data', auth);
  assert.deepEqual(final.body.state.workouts, []);
  assert.deepEqual(final.body.state.favourites, state.favourites);
  assert.deepEqual(final.body.state.routines, state.routines);
});
