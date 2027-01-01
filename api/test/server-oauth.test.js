/* The MCP connector sign-in end to end against the real server.js: discovery, registration, the
   authorize redirect to the consent page, approval with a session, the code for a working token. */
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
const ORIGIN = 'https://gym.example';
const session = (uid, secret = SECRET) => { const p = `${uid}:${Date.now() + 86400000}:0`; return p + '.' + crypto.createHmac('sha256', secret).update(p).digest('base64url'); };

async function start(t, env = {}, { secret = SECRET, parentEnv = process.env } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-oauth-'));
  fs.writeFileSync(path.join(dataDir, 'secret'), secret, { mode: 0o600 });
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({ users: [{ id: 'u1', name: 'One', created: new Date().toISOString() }], creds: [], subs: [], invites: [] }));
  const child = spawn(process.execPath, ['server.js'], { cwd: API, stdio: ['ignore', 'pipe', 'pipe'], env: { ...parentEnv, PORT: '0', DATA_DIR: dataDir, ORIGIN, RP_ID: 'gym.example', ...env } });
  let log = '';
  child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d);
  t.after(() => { child.kill('SIGKILL'); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const port = await boundPort(child, () => log);
  return `http://127.0.0.1:${port}`;
}

test('without MCP=on there is no authorization server at all', async t => {
  const api = await start(t);
  assert.equal((await fetch(api + '/.well-known/oauth-authorization-server')).status, 404);
  assert.equal((await fetch(api + '/api/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 404);
});

async function consentFixture(t, mcp) {
  // Keep the runner's loopback preload and bind log, but not inherited app settings.
  const allowed = new Set(['PATH', 'SYSTEMROOT', 'TEMP', 'TMP', 'TMPDIR', 'NODE_OPTIONS', 'IV_BACKEND_BIND_LOG']);
  const parentEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.has(key.toUpperCase())));
  const secret = crypto.randomBytes(32).toString('hex');
  const api = await start(t, { MCP: mcp, API_TOKENS: 'on' }, { secret, parentEnv });
  const headers = { Cookie: `gymsid=${session('u1', secret)}`, Origin: ORIGIN, 'Sec-Fetch-Site': 'same-origin' };
  const get = pathname => fetch(api + pathname, { headers, redirect: 'manual' });
  const post = (route, body, requestHeaders = headers) => fetch(api + '/api/oauth/' + route, {
    method: 'POST', headers: { ...requestHeaders, 'content-type': 'application/json' }, body: JSON.stringify(body), redirect: 'manual',
  });
  const health = await get('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, writable: true });
  const me = await get('/api/me');
  assert.equal(me.status, 200);
  assert.deepEqual((await me.json()).user, { id: 'u1', name: 'One', admin: false });
  const tokens = async () => {
    const response = await get('/api/tokens');
    assert.equal(response.status, 200);
    return (await response.json()).tokens;
  };
  return { api, get, post, tokens };
}

test('MCP off leaves both consent POST routes absent for a signed-in profile', async t => {
  const { get, post, tokens } = await consentFixture(t, 'off');
  assert.equal((await get('/.well-known/oauth-authorization-server')).status, 404);
  const id = 'synthetic-pending-id';
  for (const [route, body] of [['approve', { id, scopes: { workouts: 'view' }, days: 30 }], ['deny', { id }]]) {
    await t.test(route, async () => {
      const before = await tokens();
      const response = await post(route, body);
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), { error: 'not found' });
      assert.equal(response.headers.has('location'), false);
      assert.equal(response.headers.has('set-cookie'), false);
      assert.deepEqual(await tokens(), before);
    });
  }
});

test('MCP on approves and denies distinct pending requests for the same profile', async t => {
  const { api, get, post, tokens } = await consentFixture(t, 'on');
  const callback = 'http://127.0.0.1:3001/callback';
  const clientName = 'Local consent test';
  const reg = await post('register', { client_name: clientName, redirect_uris: [callback] }, {});
  assert.equal(reg.status, 201);
  const { client_id } = await reg.json();

  const beginConsent = async state => {
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const query = new URLSearchParams({ client_id, redirect_uri: callback, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state, scope: 'workouts:view' });
    const authorization = await fetch(api + '/api/oauth/authorize?' + query, { redirect: 'manual' });
    assert.equal(authorization.status, 302);
    const consent = new URL(authorization.headers.get('location'));
    assert.equal(consent.origin, ORIGIN);
    assert.ok(consent.hash.startsWith('#/connect/'));
    const id = consent.hash.slice('#/connect/'.length);
    assert.ok(id);
    const request = await get('/api/oauth/request?' + new URLSearchParams({ id }));
    assert.equal(request.status, 200);
    const shown = await request.json();
    assert.equal(shown.client, clientName);
    assert.deepEqual(Object.fromEntries(Object.entries(shown.scopes).filter(([, level]) => level !== 'off')), { workouts: 'view' });
    return { id, verifier };
  };
  const assertCallback = async (response, state) => {
    assert.equal(response.status, 200);
    const { redirect } = await response.json();
    const back = new URL(redirect);
    assert.equal(back.origin + back.pathname, callback);
    assert.equal(back.searchParams.get('state'), state);
    return back.searchParams;
  };

  await t.test('approve records a scoped token and returns a one-time code', async () => {
    const state = 'approve-state';
    const { id, verifier } = await beginConsent(state);
    const before = await tokens();
    const back = await assertCallback(await post('approve', { id, scopes: { workouts: 'view' }, days: 30 }), state);
    const code = back.get('code');
    assert.ok(code);
    assert.equal(back.has('error'), false);
    const after = await tokens();
    assert.equal(after.length, before.length + 1);
    const added = after.find(row => !before.some(previous => previous.id === row.id));
    assert.equal(added?.connector?.client, clientName);
    const grants = Object.fromEntries(Object.entries(added.scopes).filter(([, level]) => level !== 'off'));
    assert.deepEqual(grants, { workouts: 'view' });
    const exchange = () => fetch(api + '/api/oauth/token', {
      method: 'POST', redirect: 'manual',
      body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id, redirect_uri: callback }),
    });
    const issued = await exchange();
    assert.equal(issued.status, 200);
    assert.equal((await issued.json()).scope, 'workouts:view');
    const used = await exchange();
    assert.equal(used.status, 400);
    assert.equal((await used.json()).error, 'invalid_grant');
  });

  await t.test('deny consumes its pending request without issuing a code or token', async () => {
    const state = 'deny-state';
    const { id } = await beginConsent(state);
    const before = await tokens();
    const back = await assertCallback(await post('deny', { id }), state);
    assert.equal(back.get('error'), 'access_denied');
    assert.equal(back.has('code'), false);
    assert.deepEqual(await tokens(), before);
    const request = await get('/api/oauth/request?' + new URLSearchParams({ id }));
    assert.equal(request.status, 404);
    assert.equal((await request.json()).code, 'expired');
  });
});

test('OAuth token errors are actionable and revoke does not disclose whether a token exists', async t => {
  const api = await start(t, { MCP: 'on' });
  const post = (route, body, type = 'application/x-www-form-urlencoded') => fetch(api + '/api/oauth/' + route, {
    method: 'POST', headers: { 'content-type': type }, body
  });
  for (const [body, type, error] of [
    ['grant_type=authorization_code', undefined, 'invalid_grant'],
    ['grant_type=refresh_token', undefined, 'invalid_grant'],
    ['{"grant_type":{}}', 'application/json', 'unsupported_grant_type'],
    ['{', 'application/json', 'unsupported_grant_type']
  ]) {
    const r = await post('token', body, type);
    assert.equal(r.status, 400);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const reply = await r.json();
    assert.deepEqual(Object.keys(reply).sort(), ['error', 'error_description']);
    assert.equal(reply.error, error);
    assert.ok(reply.error_description);
  }
  for (const body of ['', 'token=not-a-token']) {
    const r = await post('revoke', body);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(await r.text(), '');
  }
});

test('OAuth token and revoke answer with a readable 413 above the 16 KiB form limit', async t => {
  const api = await start(t, { MCP: 'on' });
  for (const route of ['token', 'revoke']) {
    const r = await fetch(api + '/api/oauth/' + route, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'token=' + 'x'.repeat(16385 - 'token='.length)
    });
    assert.equal(r.status, 413);
    assert.deepEqual(await r.json(), { error: 'body too large' });
  }
});

test('register, authorize, approve with a session, exchange: the token reads the profile', async t => {
  const api = await start(t, { MCP: 'on' });
  const meta = await (await fetch(api + '/.well-known/oauth-authorization-server')).json();
  assert.equal(meta.issuer, 'https://gym.example');
  const reg = await (await fetch(api + '/api/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }) })).json();
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const az = await fetch(api + '/api/oauth/authorize?' + new URLSearchParams({ client_id: reg.client_id, redirect_uri: 'https://claude.ai/api/mcp/auth_callback', response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: 'abc', scope: 'workouts:view plans:view' }), { redirect: 'manual' });
  assert.equal(az.status, 302);
  const id = az.headers.get('location').split('/#/connect/')[1];
  assert.ok(id);
  // The consent page needs a session; nobody else can read or approve the request.
  assert.equal((await fetch(api + '/api/oauth/request?id=' + id)).status, 401);
  const cookie = { Cookie: `gymsid=${session('u1')}`, 'Sec-Fetch-Site': 'same-origin' };
  const shown = await (await fetch(api + '/api/oauth/request?id=' + id, { headers: cookie })).json();
  assert.equal(shown.client, 'Claude');
  // A cross-site approve is refused like any other state change.
  const forged = await fetch(api + '/api/oauth/approve', { method: 'POST', headers: { ...cookie, 'Sec-Fetch-Site': 'cross-site', 'content-type': 'application/json' }, body: JSON.stringify({ id, scopes: shown.scopes, days: 30 }) });
  assert.equal(forged.status, 403);
  const ok = await (await fetch(api + '/api/oauth/approve', { method: 'POST', headers: { ...cookie, 'content-type': 'application/json' }, body: JSON.stringify({ id, scopes: shown.scopes, days: 30 }) })).json();
  const back = new URL(ok.redirect);
  assert.equal(back.searchParams.get('state'), 'abc');
  const tok = await fetch(api + '/api/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code'), code_verifier: verifier, client_id: reg.client_id, redirect_uri: 'https://claude.ai/api/mcp/auth_callback' }) });
  assert.equal(tok.status, 200);
  const body = await tok.json();
  assert.match(body.access_token, /^ogt_/);
  assert.equal(body.scope, 'workouts:view plans:view');
  // It is an ordinary scoped token: listed with the others, and it reads only its categories.
  const list = await (await fetch(api + '/api/tokens', { headers: cookie })).json();
  assert.ok(list.tokens.some(x => x.name === 'Claude (connector)'));
  const me = await fetch(api + '/api/token/me', { headers: { Authorization: 'Bearer ' + body.access_token } });
  assert.equal(me.status, 200);
});

// sub-connect-146: the whole connector life against server.js, the way Claude runs it.
async function signIn(api, { scope = 'workouts:view plans:view offline_access', redirect = 'https://claude.ai/api/mcp/auth_callback', resource } = {}) {
  const reg = await (await fetch(api + '/api/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'] }) })).json();
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const az = await fetch(api + '/api/oauth/authorize?' + new URLSearchParams({ client_id: reg.client_id, redirect_uri: redirect, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: 'abc', scope, ...(resource ? { resource } : {}) }), { redirect: 'manual' });
  const id = az.headers.get('location').split('/#/connect/')[1];
  const cookie = { Cookie: `gymsid=${session('u1')}`, 'Sec-Fetch-Site': 'same-origin' };
  const ok = await (await fetch(api + '/api/oauth/approve', { method: 'POST', headers: { ...cookie, 'content-type': 'application/json' }, body: JSON.stringify({ id, scopes: { workouts: 'view', plans: 'view' }, days: 0 }) })).json();
  const back = new URL(ok.redirect);
  // Basic client authentication instead of client_id in the form: what some OAuth libraries send.
  const tok = await (await fetch(api + '/api/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(reg.client_id + ':').toString('base64') }, body: new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code'), code_verifier: verifier, redirect_uri: redirect }) })).json();
  return { consent: az.headers.get('location'), reg, back, tok, cookie };
}

test('refresh, revoke and the connector in the token list (assistant, last used)', async t => {
  const api = await start(t, { MCP: 'on' });
  const { reg, back, tok, cookie } = await signIn(api);
  assert.equal(back.searchParams.get('iss'), 'https://gym.example');
  assert.match(tok.refresh_token, /^ogr_/);
  assert.equal(tok.expires_in, 86400);
  const me = t2 => fetch(api + '/api/token/me', { headers: { Authorization: 'Bearer ' + t2 } });
  assert.equal((await me(tok.access_token)).status, 200);
  const list = await (await fetch(api + '/api/tokens', { headers: cookie })).json();
  const row = list.tokens.find(x => x.connector);
  assert.deepEqual(row.connector, { assistant: 'claude', client: 'Claude' });
  assert.ok(row.used, 'the first call marks it used: the app shows "Connected"');
  const ref = await fetch(api + '/api/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: reg.client_id }) });
  assert.equal(ref.status, 200);
  const fresh = await ref.json();
  assert.equal((await me(tok.access_token)).status, 401, 'the old access token is dead');
  assert.equal((await me(fresh.access_token)).status, 200);
  const rv = await fetch(api + '/api/oauth/revoke', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: fresh.refresh_token }) });
  assert.equal(rv.status, 200);
  assert.equal((await me(fresh.access_token)).status, 401, 'revoked with its refresh token');
  const after = await (await fetch(api + '/api/tokens', { headers: cookie })).json();
  assert.equal(after.tokens.filter(x => x.connector).length, 0);
});

test('a resource naming another server is sent back as invalid_target', async t => {
  const api = await start(t, { MCP: 'on' });
  const reg = await (await fetch(api + '/api/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'] }) })).json();
  const az = await fetch(api + '/api/oauth/authorize?' + new URLSearchParams({ client_id: reg.client_id, redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect', response_type: 'code', code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', resource: 'https://elsewhere.example/mcp' }), { redirect: 'manual' });
  assert.equal(az.status, 302);
  assert.match(az.headers.get('location'), /error=invalid_target/);
  const ok = await fetch(api + '/api/oauth/authorize?' + new URLSearchParams({ client_id: reg.client_id, redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect', response_type: 'code', code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', resource: 'https://gym.example/mcp' }), { redirect: 'manual' });
  assert.match(ok.headers.get('location'), /\/#\/connect\//);
});

test('an invalid public connector origin stops the API before it listens', async t => {
  await assert.rejects(start(t, { MCP: 'on', MCP_PUBLIC_ORIGIN: 'https://connector.example/path' }), /MCP_PUBLIC_ORIGIN must be an HTTPS origin/);
});

test('separate connector origin advertises its own issuer and resource but opens consent on the web app', async t => {
  const api = await start(t, { MCP: 'on', MCP_PUBLIC_ORIGIN: 'https://connector.example/', BASE_PATH: '/gym' });
  const issuer = 'https://connector.example/gym';
  const audience = issuer + '/mcp';
  const meta = await (await fetch(api + '/.well-known/oauth-authorization-server/gym')).json();
  assert.equal(meta.issuer, issuer);
  assert.equal(meta.authorization_endpoint, issuer + '/api/oauth/authorize');
  const doc = await (await fetch(api + '/.well-known/oauth-protected-resource/gym/mcp')).json();
  assert.equal(doc.resource, audience);
  assert.deepEqual(doc.authorization_servers, [issuer]);
  const cookie = { Cookie: `gymsid=${session('u1')}` };
  const config = await (await fetch(api + '/api/config', { headers: cookie })).json();
  assert.equal(config.mcpAddress, audience);
  const redirect = 'http://localhost:3001/callback';
  const { reg, back, tok, consent } = await signIn(api, { resource: audience, redirect });
  assert.ok(consent.startsWith('https://gym.example/gym/#/connect/'));
  assert.equal(back.searchParams.get('iss'), issuer);
  assert.ok(tok.access_token);
  const params = new URLSearchParams({ client_id: reg.client_id, redirect_uri: redirect, response_type: 'code', code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', resource: 'https://gym.example/gym/mcp' });
  const wrong = await fetch(api + '/api/oauth/authorize?' + params, { redirect: 'manual' });
  assert.equal(new URL(wrong.headers.get('location')).searchParams.get('error'), 'invalid_target');
});

test('a browser OAuth client on a prefixed connector is CSRF-exempt like the unprefixed endpoints', async t => {
  const api = await start(t, { MCP: 'on', MCP_PUBLIC_ORIGIN: 'https://connector.example', BASE_PATH: '/gym' });
  const browser = { 'Content-Type': 'application/json', Origin: 'https://claude.example' }
  // What a browser sends first for a JSON POST from another origin.
  const preflight = await fetch(api + '/gym/api/oauth/register', { method: 'OPTIONS', headers: { Origin: 'https://claude.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://claude.example')
  assert.match(preflight.headers.get('access-control-allow-methods'), /POST/)
  assert.match(preflight.headers.get('access-control-allow-headers'), /Content-Type/)
  for (const pathname of ['/api/oauth/register', '/gym/api/oauth/register']) {
    const r = await fetch(api + pathname, { method: 'POST', headers: browser, body: JSON.stringify({ redirect_uris: ['http://localhost:3001/callback'] }) });
    assert.equal(r.status, 201, pathname);
  }
  const form = { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://claude.example' }
  for (const endpoint of ['token', 'revoke']) {
    const plain = await fetch(api + '/api/oauth/' + endpoint, { method: 'POST', headers: form, body: 'token=x&grant_type=authorization_code' });
    const prefixed = await fetch(api + '/gym/api/oauth/' + endpoint, { method: 'POST', headers: form, body: 'token=x&grant_type=authorization_code' });
    assert.notEqual(prefixed.status, 403, endpoint);
    assert.equal(prefixed.status, plain.status, endpoint);
  }
});

for (const [name, config] of [
  ['MCP off', {}],
  ['MCP off with a connector origin saved', { MCP_PUBLIC_ORIGIN: 'https://connector.example' }],
  ['single-origin MCP', { MCP: 'on' }],
  ['split-origin MCP', { MCP: 'on', MCP_PUBLIC_ORIGIN: 'https://connector.example' }],
]) {
  test(name + ' keeps ordinary API and web consent paths unprefixed', async t => {
    const api = await start(t, { BASE_PATH: '/gym', ...config });
    assert.equal((await fetch(api + '/api/health')).status, 200);
    for (const pathname of ['/api/health', '/api/config', '/api/oauth/request']) {
      assert.equal((await fetch(api + '/gym' + pathname)).status, 404, pathname);
    }
    const registration = await fetch(api + '/gym/api/oauth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ redirect_uris: ['http://localhost:3001/callback'] }),
    });
    assert.equal(registration.status, config.MCP && config.MCP_PUBLIC_ORIGIN ? 201 : 404);
  });
}

test('under BASE_PATH: issuer, resource and every discovery address carry the prefix', async t => {
  const api = await start(t, { MCP: 'on', BASE_PATH: '/gym' });
  for (const p of ['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/gym', '/.well-known/openid-configuration', '/.well-known/openid-configuration/gym']) {
    const m = await (await fetch(api + p)).json();
    assert.equal(m.issuer, 'https://gym.example/gym', p);
    assert.equal(m.token_endpoint, 'https://gym.example/gym/api/oauth/token', p);
  }
  for (const p of ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp', '/.well-known/oauth-protected-resource/gym/mcp']) {
    const r = await (await fetch(api + p)).json();
    assert.equal(r.resource, 'https://gym.example/gym/mcp', p);
    assert.deepEqual(r.authorization_servers, ['https://gym.example/gym'], p);
  }
  const { back } = await signIn(api, { resource: 'https://gym.example/gym/mcp' });
  assert.ok(back.searchParams.get('code'));
  assert.equal(back.searchParams.get('iss'), 'https://gym.example/gym');
});

test('registering clients and starting sign-ins without a session have a budget per address', async t => {
  const api = await start(t, { MCP: 'on', OAUTH_ANON_PER_MIN: '5' });
  const reg = () => fetch(api + '/api/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }) });
  for (let i = 0; i < 5; i++) assert.equal((await reg()).status, 201);
  const over = await reg();
  assert.equal(over.status, 429);
  assert.ok(+over.headers.get('retry-after') > 0);
  const az = await fetch(api + '/api/oauth/authorize?client_id=ogc_x', { redirect: 'manual' });
  assert.equal(az.status, 429, 'the same budget');
});
