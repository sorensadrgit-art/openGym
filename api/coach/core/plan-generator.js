/* The rule-based plan generator (roadmap O7). Design and the reasons for every rule:
 * docs/superpowers/specs/2026-12-08-plan-generator-design.md (section numbers below are its).
 *
 * A pure, deterministic function of its input and the generated pool (plan-pool-data.js): the
 * same answers give the same plan. It builds each session from movement patterns, then makes
 * sure each muscle is trained on two days, then fills sets toward each muscle's weekly floor
 * within the minutes given. The rules come from published principles (weekly hard-set ranges per
 * muscle, twice-a-week frequency, compounds before isolation) and this repository's own numbers.
 */
import { POOL } from './plan-pool-data.js';
import { kitFits } from './plan-kit.js';
import { STARTER_PLANS, AWAY_PLANS } from './starter-plans.js';
import { WEEKDAYS, sessionMinutes } from './session-minutes.js';

const GRACE = 2;           // minutes over the answer an estimate may run (as planner.js trims)
const MIN_EXERCISES = 3;

// §5.2: the sessions for each day count, and the patterns each covers, in order.
const FULL = [['full-a', ['squat', 'push-h', 'pull-v', 'core']], ['full-b', ['hinge', 'push-v', 'pull-h', 'core']], ['full-c', ['lunge', 'push-h', 'pull-h', 'core']]];
const UPPER = ['push-h', 'push-v', 'pull-h', 'pull-v'], LOWER = ['squat', 'hinge', 'lunge', 'core'];
const session = (key, kind, patterns) => Object.freeze({ key, kind, patterns: Object.freeze(patterns) });
export const SPLITS = Object.freeze({
  2: FULL.slice(0, 2).map(([key, p]) => session(key, 'full', p)),
  3: FULL.map(([key, p]) => session(key, 'full', p)),
  4: [session('upper-1', 'upper', UPPER), session('lower-1', 'lower', LOWER), session('upper-2', 'upper', UPPER), session('lower-2', 'lower', LOWER)],
  5: [session('upper', 'upper', UPPER), session('lower', 'lower', LOWER), session('push', 'push', ['push-h', 'push-v']), session('pull', 'pull', ['pull-h', 'pull-v']), session('legs', 'legs', ['squat', 'hinge', 'lunge'])],
});

// §5.2: a pattern with nothing in the pool takes its nearest neighbour.
const FALLBACK = { 'pull-v': 'pull-h', 'push-v': 'push-h', lunge: 'squat', squat: 'lunge' };
// §5.5 ranking key 4: the muscle each pattern leads with.
const LEAD = { squat: 'quadriceps', lunge: 'quadriceps', hinge: 'hamstring', 'push-h': 'chest', 'push-v': 'front-delts', 'pull-h': 'upper-back', 'pull-v': 'lats', core: 'abs' };

// The starter plans written for the same kind of kit: the gym plans for a gym plan, an away plan alone.
const groupOf = planId => (AWAY_PLANS.includes(planId) ? [planId]
  : [planId, ...Object.keys(STARTER_PLANS).filter(id => id !== planId && !AWAY_PLANS.includes(id)).sort()]);

// Holds written in seconds in any starter plan (a plank): a pick of one keeps its seconds.
const TIMED = new Map();
for (const id of Object.keys(STARTER_PLANS).sort()) for (const [, , , list] of STARTER_PLANS[id].routines) {
  for (const [exId, , seconds, mode] of list) if (mode === 'time' && !TIMED.has(exId)) TIMED.set(exId, seconds);
}

/** The starter plan `planId`'s exercises in plan order, then those of the other plans written for the
 *  same kind of kit (ids sorted), each once: the hand-picked choices §5.5 ranks first. */
export function preferredLines(planId) {
  const out = [], seen = new Set();
  for (const id of groupOf(planId)) {
    for (const [, , , list] of STARTER_PLANS[id]?.routines || []) for (const [exId, , amount, mode] of list) {
      if (seen.has(exId)) continue;
      seen.add(exId);
      out.push(mode === 'time' ? { id: exId, mode: 'time', seconds: amount } : { id: exId });
    }
  }
  return out;
}

const linesOf = items => items.map(i => (i.mode === 'time' ? [i.id, i.sets, i.seconds, 'time'] : [i.id, i.sets, i.reps]));
const minutesOf = (items, rest) => sessionMinutes(linesOf(items), rest);

// The pool this input may use (§5.5): the kit, and the level rule.
const usable = (input, pool) => pool.filter(e => kitFits(e, input.kit, input.machines) &&
  (input.caution ? e.level === 'beginner' : e.level !== 'advanced'));

// §5.5: the best exercise for a slot. `slotKey` is 'pattern:<p>' or 'muscle:<m>'; `used` maps a
// slot key to the ids it already holds on other days.
function pick(ctx, candidates, slotKey, lead, taken) {
  const usedHere = ctx.used.get(slotKey) || new Set();
  let best = null, bestKey = null;
  for (const e of candidates) {
    if (taken.has(e.id)) continue;
    const pref = ctx.prefIndex.has(e.id) ? ctx.prefIndex.get(e.id) : Infinity;
    const key = [pref === Infinity ? 1 : 0, usedHere.has(e.id) ? 1 : 0, pref, e.tier, -(e.mu[lead] || 0)];
    if (!best || less(key, e.id, bestKey, best.id)) { best = e; bestKey = key; }
  }
  return best;
}
function less(a, aId, b, bId) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return aId < bId;
}

function itemFor(ctx, e, sets, why) {
  return TIMED.has(e.id)
    ? { id: e.id, sets, reps: ctx.dose.reps, mode: 'time', seconds: TIMED.get(e.id), why }
    : { id: e.id, sets, reps: ctx.dose.reps, why };
}

function remember(ctx, slotKey, id) {
  if (!ctx.used.has(slotKey)) ctx.used.set(slotKey, new Set());
  ctx.used.get(slotKey).add(id);
}

// §5.3: one exercise per pattern, then shrink to the minutes.
function compounds(ctx, split, floor) {
  return split.map(({ key, kind, patterns }, i) => {
    const items = [], taken = new Set();
    for (const pattern of patterns) {
      let e = null;
      for (const p of [pattern, FALLBACK[pattern]].filter(Boolean)) {
        e = pick(ctx, ctx.byPattern.get(p) || [], 'pattern:' + pattern, LEAD[pattern], taken);
        if (e) break;
      }
      if (!e) { ctx.missing.add('no-exercise:' + pattern); continue; }
      taken.add(e.id);
      remember(ctx, 'pattern:' + pattern, e.id);
      items.push(itemFor(ctx, e, ctx.dose.sets, 'pattern:' + pattern));
    }
    shrink(ctx, items, floor);
    return { key, kind, day: WEEKDAYS[split.length][i], items };
  });
}

function shrink(ctx, items, floor) {
  const over = () => minutesOf(items, ctx.dose.rest) > ctx.minutes + GRACE;
  while (over() && items.some(i => i.sets > floor)) for (const i of items) if (i.sets > floor) i.sets--;
  const core = items.findIndex(i => i.why === 'pattern:core');
  if (over() && core >= 0 && items.length > MIN_EXERCISES) items.splice(core, 1);
  while (over() && items.length > MIN_EXERCISES) items.pop();
}

function context(input, pool) {
  const prefs = preferredLines(input.planId);
  const ctx = {
    dose: input.dose, minutes: input.minutes, used: new Map(), missing: new Set(),
    prefIndex: new Map(prefs.map((p, i) => [p.id, i])),
    byPattern: new Map(),
  };
  for (const e of usable(input, pool)) {
    if (!ctx.byPattern.has(e.pattern)) ctx.byPattern.set(e.pattern, []);
    ctx.byPattern.get(e.pattern).push(e);
  }
  return ctx;
}

function build(input, pool, floor) {
  const ctx = context(input, pool);
  const sessions = compounds(ctx, SPLITS[input.days], floor);
  return { sessions, ctx };
}

/** The plan for `input` (§5.1), from `pool` (the generated POOL unless a test passes its own). */
export function generatePlan(input, pool = POOL) {
  const { sessions, ctx } = build(input, pool, 2);
  return {
    sessions,
    dose: { ...input.dose },
    minutes: Math.max(...sessions.map(s => minutesOf(s.items, input.dose.rest))),
    why: [...ctx.missing],
  };
}
