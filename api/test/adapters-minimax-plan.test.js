/* The MiniMax subscription plan (M Plan, once called Token Plan) as its own provider.
 *
 * It calls the same host with the same request shape as MiniMax API, but the plan issues its own
 * key (MiniMax says the two are not interchangeable), so it has its own id, its own key variable and
 * its own row in core/providers.js. What is asserted here is the request it puts on the wire and
 * that the two MiniMax providers never read each other's key.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { tempData } from './helpers.mjs';

tempData();
const minimaxPlan = (await import('../coach/core/adapters/minimax-plan.js')).default;
const minimax = (await import('../coach/core/adapters/minimax.js')).default;
const { HTTP_PROVIDERS } = await import('../coach/core/providers.js');
const { CREATE_SCHEMA } = await import('../coach/core/schemas.js');
const { attemptOnce } = await import('../coach/core/pipeline.js');
const { userMessageFor, USER_MESSAGE } = await import('../coach/core/failure.js');

const answer = { choices: [{ message: { content: '{"coach_contract":1,"nochange":true,"reading":"fine"}' }, finish_reason: 'stop' }] };
const PLAN_ENV = { MINIMAX_PLAN_API_KEY: 'sk-cp-test-key' };

/** A fetch that records what it was asked and answers with `body` (the chat answer by default). */
function recordingFetch(body = answer, status = 200) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : null });
    return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
  };
  fetch.calls = calls;
  return fetch;
}

test('the plan is described next to MiniMax API, with its own key variable, key page and model', () => {
  const plan = HTTP_PROVIDERS['minimax-plan'];
  assert.ok(plan, 'minimax-plan has a row in core/providers.js');
  assert.equal(plan.label, 'MiniMax M Plan (Token Plan)');
  assert.equal(plan.runtime, 'HTTPS');
  assert.equal(plan.http, true);
  assert.equal(plan.apiKeyEnv, 'MINIMAX_PLAN_API_KEY');
  assert.equal(plan.oauthEnv, null);
  assert.equal(plan.defaultBase, 'https://api.minimax.io/v1');
  assert.equal(plan.defaultModel, 'MiniMax-M4');
  assert.equal(plan.keyPlaceholder, 'sk-cp-…');
  assert.equal(plan.keyUrl, 'https://platform.minimax.io/console/plan');
  assert.equal(plan.keyPattern, undefined, 'no key pattern, like the MiniMax API row');
  assert.ok(!plan.web, 'no web research, like the MiniMax API row');

  // The pay-as-you-go row keeps what it had, and the two never share a key variable.
  const payg = HTTP_PROVIDERS.minimax;
  assert.equal(payg.label, 'MiniMax API');
  assert.equal(payg.apiKeyEnv, 'MINIMAX_API_KEY');
  assert.equal(payg.defaultModel, 'MiniMax-M3.1-Flash');
  assert.equal(payg.defaultBase, plan.defaultBase, 'the same host');
  assert.notEqual(payg.apiKeyEnv, plan.apiKeyEnv);
  assert.notEqual(payg.keyUrl, plan.keyUrl);

  // The plan sits right after MiniMax API in the picker.
  const ids = Object.keys(HTTP_PROVIDERS);
  assert.equal(ids.indexOf('minimax-plan'), ids.indexOf('minimax') + 1);
});

test('MiniMax M Plan uses its default model and the MiniMax API endpoint', async () => {
  const fetch = recordingFetch();

  const result = await minimaxPlan.invoke({ cfg: {}, prompt: 'P', env: PLAN_ENV, fetch });

  assert.equal(result.code, 0, result.stderr);
  assert.equal(fetch.calls.length, 1);
  const c = fetch.calls[0];
  assert.equal(c.url, 'https://api.minimax.io/v1/chat/completions');
  assert.equal(c.headers.authorization, 'Bearer sk-cp-test-key');
  assert.equal(c.body.model, 'MiniMax-M4');
  assert.equal(c.body.model, HTTP_PROVIDERS['minimax-plan'].defaultModel);
  assert.ok('max_tokens' in c.body);
  assert.ok(!('max_completion_tokens' in c.body));
  assert.deepEqual(c.body.response_format, { type: 'json_object' }, 'JSON mode when no schema is given');
  assert.ok(!c.url.includes('sk-cp'), 'the key is never in the URL');
});

test('MiniMax M Plan sends a schema as json_schema, like MiniMax API', async () => {
  const fetch = recordingFetch();

  const result = await minimaxPlan.invoke({ cfg: {}, prompt: 'P', schema: CREATE_SCHEMA, env: PLAN_ENV, fetch });

  assert.equal(result.code, 0, result.stderr);
  const rf = fetch.calls[0].body.response_format;
  assert.equal(rf.type, 'json_schema');
  assert.equal(rf.json_schema.name, 'coach_answer');
  assert.deepEqual(rf.json_schema.schema, CREATE_SCHEMA);

  // The same request, by the MiniMax API adapter, has the same shape.
  const other = recordingFetch();
  await minimax.invoke({ cfg: {}, prompt: 'P', schema: CREATE_SCHEMA, env: { MINIMAX_API_KEY: 'k' }, fetch: other });
  assert.deepEqual(Object.keys(fetch.calls[0].body).sort(), Object.keys(other.calls[0].body).sort());
});

test('a model chosen on the card replaces the plan default', async () => {
  const fetch = recordingFetch();

  const result = await minimaxPlan.invoke({ cfg: {}, prompt: 'P', env: PLAN_ENV, model: 'MiniMax-M3.1-Flash', fetch });

  assert.equal(result.code, 0, result.stderr);
  assert.equal(fetch.calls[0].body.model, 'MiniMax-M3.1-Flash');
});

test('the plan lists models with its own key, at the same host', async () => {
  const fetch = recordingFetch({ data: [{ id: 'MiniMax-M4' }, { id: 'MiniMax-M3.1-Flash' }] });

  const r = await minimaxPlan.models({}, PLAN_ENV, { fetch });

  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.models, ['MiniMax-M3.1-Flash', 'MiniMax-M4']);
  assert.equal(fetch.calls[0].url, 'https://api.minimax.io/v1/models');
  assert.equal(fetch.calls[0].method, 'GET');
  assert.equal(fetch.calls[0].headers.authorization, 'Bearer sk-cp-test-key');
});

test('each MiniMax provider reads only its own key variable', async () => {
  const fetch = recordingFetch();

  const planWithPaygKey = await minimaxPlan.invoke({ cfg: {}, prompt: 'P', env: { MINIMAX_API_KEY: 'sk-payg' }, fetch });
  assert.equal(planWithPaygKey.code, -1);
  assert.equal(planWithPaygKey.spawnError, true, 'no key for the plan: reported like an absent runtime');
  assert.match(planWithPaygKey.stderr, /no API key configured for minimax-plan/);

  const paygWithPlanKey = await minimax.invoke({ cfg: {}, prompt: 'P', env: PLAN_ENV, fetch });
  assert.equal(paygWithPlanKey.code, -1);
  assert.equal(paygWithPlanKey.spawnError, true);
  assert.match(paygWithPlanKey.stderr, /no API key configured for minimax\b/);

  assert.equal(fetch.calls.length, 0, 'nothing was sent with the wrong key');

  // The check the admin card renders says a key is missing rather than trying one.
  const check = await minimaxPlan.check({}, { MINIMAX_API_KEY: 'sk-payg' });
  assert.deepEqual(check, { ok: true, version: 'HTTPS · api.minimax.io', needsKey: true });
});

test('a used-up plan reads as a spent quota through the plan adapter, not as a speed limit', async () => {
  // MiniMax's answer when the plan's allowance is gone (code 2067): HTTP 402, and none of the
  // OpenAI or Anthropic billing words. The failure classes key on the words and the status, not
  // on the provider id, so the plan is covered; this pins it through its own adapter.
  const spent = 'The Token Plan usage limit has been reached. To avoid interruption, please upgrade your plan or buy credits and turn on auto consumption. (2067)';
  const payload = { plan: { routines: [], week: {} } };

  const a = await attemptOnce({ adapter: minimaxPlan, cfg: {}, kind: 'review', payload, invokeOpts: { env: PLAN_ENV, fetch: recordingFetch({ error: { message: spent } }, 402), retryDelayMs: 0 } }, null);
  assert.equal(a.errorClass, 'quota');
  assert.equal(userMessageFor(a.errorClass, a.detail), USER_MESSAGE.quota);

  // The same words on a 429 are still a spent plan.
  const b = await attemptOnce({ adapter: minimaxPlan, cfg: {}, kind: 'review', payload, invokeOpts: { env: PLAN_ENV, fetch: recordingFetch({ error: { message: spent } }, 429), retryDelayMs: 0 } }, null);
  assert.equal(b.errorClass, 'quota');
  assert.equal(userMessageFor(b.errorClass, b.detail), USER_MESSAGE.quota);
});
