/* The rule-based plan generator (api/coach/core/plan-generator.js), design in
 * docs/superpowers/specs/2026-12-08-plan-generator-design.md. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePlan, preferredLines, SPLITS } from '../coach/core/plan-generator.js';
import { POOL } from '../coach/core/plan-pool-data.js';
import { sessionMinutes } from '../coach/core/session-minutes.js';

const EVERYTHING = [...new Set(POOL.map(e => e.eq)), 'bench', 'adjustable bench', 'pull-up bar'].sort();
const LEVEL = Object.fromEntries(POOL.map(e => [e.id, e.level]));
const BY_ID = Object.fromEntries(POOL.map(e => [e.id, e]));

const gymInput = (over = {}) => ({
  goal: 'muscle', days: 3, minutes: 45, kit: EVERYTHING, machines: null, caution: false,
  dose: { sets: 3, reps: 10, rest: 90 }, targets: null, maxDays: 4, planId: 'full-body', ...over,
});
const lines = s => s.items.map(i => (i.mode === 'time' ? [i.id, i.sets, i.seconds, 'time'] : [i.id, i.sets, i.reps]));
const session = (plan, key) => plan.sessions.find(s => s.key === key);
const slot = (s, why) => s.items.find(i => i.why === why);

test('split: the sessions for each day count', () => {
  assert.deepEqual(SPLITS[2].map(s => s.key), ['full-a', 'full-b']);
  assert.deepEqual(SPLITS[3].map(s => s.key), ['full-a', 'full-b', 'full-c']);
  assert.deepEqual(SPLITS[4].map(s => s.key), ['upper-1', 'lower-1', 'upper-2', 'lower-2']);
  assert.deepEqual(SPLITS[5].map(s => s.key), ['upper', 'lower', 'push', 'pull', 'legs']);
  assert.deepEqual(SPLITS[3].map(s => s.patterns), [
    ['squat', 'push-h', 'pull-v', 'core'], ['hinge', 'push-v', 'pull-h', 'core'], ['lunge', 'push-h', 'pull-h', 'core'],
  ]);
  const plan = generatePlan(gymInput({ days: 4, planId: 'upper-lower' }));
  assert.deepEqual(plan.sessions.map(s => [s.key, s.day]), [['upper-1', 1], ['lower-1', 2], ['upper-2', 4], ['lower-2', 5]]);
});

test('preferredLines: the bucket plan first, then plans for the same kit, each id once', () => {
  const pref = preferredLines('full-body').map(p => p.id);
  assert.equal(new Set(pref).size, pref.length);
  assert.ok(pref.indexOf('0043') < pref.indexOf('0251'));
  assert.ok(!pref.includes('0905'), 'no band exercise for a gym');
  assert.deepEqual(preferredLines('bands').map(p => p.id).sort(), ['0905', '0909', '0915', '0997', '1004', '1503', '3896', '4063', '4143', '4618']);
});

test('holds keep the seconds a starter plan gives them', () => {
  const core = session(generatePlan(gymInput()), 'full-b').items.find(i => i.why === 'pattern:core');
  if (core.id === '0463') assert.deepEqual([core.mode, core.seconds], ['time', 40]);
  const home = generatePlan(gymInput({ kit: ['body weight'], planId: 'home-bw' }));
  assert.ok(home.sessions.some(s => s.items.some(i => i.mode === 'time' && i.seconds > 0)));
});

test('picks: the starter plan choices win for a gym', () => {
  const a = session(generatePlan(gymInput()), 'full-a');
  assert.equal(slot(a, 'pattern:squat').id, '0043');
  assert.equal(slot(a, 'pattern:push-h').id, '0025');
  assert.equal(slot(a, 'pattern:pull-v').id, '2330');
});

test('level: beginner only with a limitation, never advanced without', () => {
  const ids = p => p.sessions.flatMap(s => s.items.map(i => i.id));
  for (const id of ids(generatePlan(gymInput({ caution: true, dose: { sets: 2, reps: 12, rest: 90 } })))) assert.equal(LEVEL[id], 'beginner', id);
  for (const id of ids(generatePlan(gymInput()))) assert.notEqual(LEVEL[id], 'advanced', id);
});

test('fallback: a missing pattern takes its neighbour, then the slot stays empty', () => {
  const noPullV = POOL.filter(e => e.pattern !== 'pull-v');
  const a = session(generatePlan(gymInput(), noPullV), 'full-a');
  assert.equal(BY_ID[slot(a, 'pattern:pull-v').id].pattern, 'pull-h');
  assert.ok(!generatePlan(gymInput(), noPullV).why.some(w => w.startsWith('no-exercise')));
  const noPull = POOL.filter(e => e.pattern !== 'pull-v' && e.pattern !== 'pull-h');
  assert.ok(generatePlan(gymInput(), noPull).why.includes('no-exercise:pull-v'));
});

test('machines: only the kinds the gym has', () => {
  const plan = generatePlan(gymInput({ machines: ['leg-press'] }));
  for (const s of plan.sessions) for (const i of s.items) {
    const mk = BY_ID[i.id].mk;
    assert.ok(mk === null || mk === 'none' || mk === 'leg-press', `${i.id} ${mk}`);
  }
});

test('shrink: 20 minutes fits, or is down to three exercises at the floor; core goes first', () => {
  const plan = generatePlan(gymInput({ minutes: 20 }));
  for (const s of plan.sessions) {
    const fits = sessionMinutes(lines(s), 90) <= 22;
    assert.ok(fits || (s.items.length === 3 && s.items.every(i => i.sets <= 2)), s.key);
  }
  const long = generatePlan(gymInput({ minutes: 20, goal: 'strength', dose: { sets: 4, reps: 6, rest: 150 } }));
  for (const s of long.sessions) assert.ok(!slot(s, 'pattern:core') || s.items.length > 3, s.key);
});

test('distinct days: full-a and full-c press differently when the pool allows', () => {
  const plan = generatePlan(gymInput());
  assert.notEqual(slot(session(plan, 'full-a'), 'pattern:push-h').id, slot(session(plan, 'full-c'), 'pattern:push-h').id);
});
