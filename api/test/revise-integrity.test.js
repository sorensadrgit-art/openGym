/* A revision may not quietly change the plan it revises.
 *
 * A chat answer can propose two routines on one weekday (core/ask-actions.js), so a plan waiting
 * for approval can hold a combined day. The revision of that proposal comes back as a whole plan
 * (core/refine-changes.js lays a change list onto the previous plan instead), and the validator
 * had no idea what the plan it was revising looked like: it accepted a revision that answered a
 * combined day with one routine id, and the routine that was dropped from the day was left in
 * the plan unscheduled - a routine that never trains again. The approval card shows the days
 * that train and nothing else, so nobody saw it go.
 *
 * The rules below:
 *   - a routine the previous plan trained is still trained by the revision;
 *   - a day that trained routines still trains the same ones, in the same order;
 *   - a day may be left empty (its routines moved elsewhere) or filled (a day that was rest);
 *   - a routine the revision took out of the plan is not a loss: the person sees the routine go;
 *   - a day the revision names as changed is its own business: that is the one place a schedule
 *     change can be stated.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { tempData } from './helpers.mjs';

tempData();
const { runPipeline } = await import('../coach/core/pipeline.js');
const { build } = await import('../coach/core/payload.js');
const { validatePlan } = await import('../coach/core/validate.js');
const { schemaFor, SCHEMAS } = await import('../coach/core/schemas.js');
const { sortActions } = await import('../coach/core/ask-actions.js');

const ROUTINES = [
  { id: 'r0', name: 'Push', emoji: 'arm', ex: [{ id: '0025', sets: 3, mode: 'reps', reps: 8 }] },
  { id: 'r1', name: 'Pull', emoji: 'legs', ex: [{ id: '0043', sets: 3, mode: 'reps', reps: 8 }] },
  { id: 'r2', name: 'Legs', emoji: 'legs', ex: [{ id: '0043', sets: 3, mode: 'reps', reps: 8 }] }
];

const S = {
  lang: 'en', unit: 'kg',
  routines: [{ id: 'mine', name: 'Mine', ex: [{ id: '0025', sets: 3, reps: 8 }] }],
  week: { 1: ['mine'] }, workouts: [], bodyweight: [],
  coach: { consent: { agreedAt: 'x', version: 1 }, profile: { goal: 'muscle', daysPerWeek: 2, equipment: ['barbell'] }, log: [] }
};

// The proposal the person is revising: Monday trains Push AND Pull (a combined day), Thursday
// trains Legs.
const combined = {
  opengym_plan: 1, name: 'Coach routines', summary: 'Two on Monday.', basedOn: 'x',
  week: { 1: ['r0', 'r1'], 4: 'r2' }, routines: ROUTINES, customEx: []
};
// The same proposal with one routine a day: nothing combined to keep.
const single = { ...combined, week: { 1: 'r0', 4: 'r2' } };

const payloadFor = previous => build(S, { handle: 'h'.repeat(16), kind: 'create', refine: 'make Pull a little shorter', previous });

function stub(answers) {
  const calls = [];
  return { calls, adapter: { spawns: false, async invoke(req) { calls.push(req); return { code: 0, text: answers[calls.length - 1] }; } } };
}

// A whole plan, as the refine task asks for: every weekday, "rest" where nothing trains.
const planAnswer = (week, routines = ROUTINES) => JSON.stringify({
  coach_contract: 1, name: 'Coach routines', summary: 'Pull is shorter.',
  week, routines
});

test('a revision that keeps the combined day is accepted', async () => {
  const s = stub([planAnswer({ 0: 'rest', 1: ['r0', 'r1'], 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' })]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.result.bundle.week, { 1: ['r0', 'r1'], 4: 'r2' });
});

test('a revision that drops a routine from the combined day is refused and sent for repair', async () => {
  // The model answers Monday with one routine id: Pull is gone from the day, and nothing else
  // trains it.
  const answer = planAnswer({ 0: 'rest', 1: 'r0', 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' });
  const s = stub([answer, answer]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, false);
  assert.equal(s.calls.length, 2, 'one repair round');
  assert.match(r.errors.join(' '), /r1/, 'the error names the routine that was dropped');
});

test('a revision that leaves a routine in the plan but trains it nowhere is refused too', async () => {
  const answer = planAnswer({ 0: 'rest', 1: 'r0', 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' });
  const s = stub([answer, answer]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /no day trains it/, 'the routine is an orphan');
});

test('a revision that moves a routine off the combined day is refused', async () => {
  // Monday trains Legs now, and Push trains nowhere: the day was reshuffled, not asked for.
  const answer = planAnswer({ 0: 'rest', 1: 'r2', 2: 'rest', 3: 'rest', 4: 'r1', 5: 'rest', 6: 'rest' });
  const s = stub([answer, answer]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /week\[1\]/, 'the error names the day that changed');
});

test('a revision that takes the routine out of the plan is not a loss', async () => {
  const without = ROUTINES.filter(x => x.id !== 'r1');
  const s = stub([planAnswer({ 0: 'rest', 1: 'r0', 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' }, without)]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.result.bundle.week, { 1: 'r0', 4: 'r2' });
});

test('the routines on a combined day keep their order', async () => {
  const answer = planAnswer({ 0: 'rest', 1: ['r1', 'r0'], 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' });
  const s = stub([answer, answer]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /order/i);
});

test('a day the revision changed on purpose may differ', async () => {
  // The change list says Legs trains on Friday now: a move the person asked for. The days it
  // names are the ones that may differ.
  const changes = JSON.stringify({
    coach_contract: 1, summary: 'Moved Legs to Friday.',
    changes: [
      { id: 'c1', type: 'week', target: { weekday: 4 }, after: 'rest', why: 'You asked for Legs on Friday.' },
      { id: 'c2', type: 'week', target: { weekday: 5 }, after: 'r2', why: 'You asked for Legs on Friday.' }
    ]
  });
  const s = stub([changes]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.result.bundle.week, { 1: ['r0', 'r1'], 5: 'r2' });
});

test('a revision of a plan with one routine a day is left alone', async () => {
  const s = stub([planAnswer({ 0: 'rest', 1: 'r0', 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' })]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(single) });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.result.bundle.week, { 1: 'r0', 4: 'r2' });
});

test('a revision that names a routine that is not in the plan is refused', async () => {
  const answer = planAnswer({ 0: 'rest', 1: ['r0', 'r9'], 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' });
  const s = stub([answer, answer]);
  const r = await runPipeline({ adapter: s.adapter, cfg: {}, kind: 'create', payload: payloadFor(combined) });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /r9/);
});

test('a standard create plan refuses a day that holds a list', () => {
  const r = validatePlan({
    name: 'P', summary: 's',
    week: { 0: 'rest', 1: ['r0', 'r1'], 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' },
    routines: ROUTINES
  }, { task: 'create' });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /week\[1\]/);
});

test('a chat answer may still put two routines on one day', () => {
  const r = validatePlan({
    name: 'P', summary: 's',
    week: { 0: 'rest', 1: ['r0', 'r1'], 2: 'rest', 3: 'rest', 4: 'r2', 5: 'rest', 6: 'rest' },
    routines: ROUTINES
  }, { task: 'ask' });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.bundle.week, { 1: ['r0', 'r1'], 4: 'r2' });
});

test('a day that holds one routine in a list is not a combined day', () => {
  const one = { ...combined, week: { 1: ['r0'], 4: 'r2' } };
  assert.equal(schemaFor('refine', payloadFor(one)), SCHEMAS.refine);
  assert.equal(schemaFor('refine', payloadFor(single)), SCHEMAS.refine);
});

test('a day that holds two routines is a combined day', () => {
  assert.notEqual(schemaFor('refine', payloadFor(combined)), SCHEMAS.refine);
});

test('a day that holds two ids that are not routines of the plan is not a combined day', () => {
  const stray = { ...combined, week: { 1: ['r0', 'r9'], 4: 'r2' } };
  assert.equal(schemaFor('refine', payloadFor(stray)), SCHEMAS.refine);
});

test('two routine actions with the same name are refused', () => {
  // Two routines answering to one name make the name ambiguous: the schedule action would name
  // one of them, and the other would be left in the plan unscheduled.
  const answer = {
    coach_contract: 1, answer: 'Two routines.',
    actions: [
      { type: 'routine', name: 'Push', items: [{ id: '0025', sets: 3, reps: 8 }] },
      { type: 'routine', name: 'push', items: [{ id: '0043', sets: 3, reps: 8 }] },
      { type: 'schedule', name: 'Push', day: 1 }
    ]
  };
  const payload = { plan: { routines: [], week: {} }, library: [], routineLibrary: [], question: 'two routines' };
  const sorted = sortActions(answer, payload, answer.answer, {});
  assert.equal(sorted.ok, false);
  assert.match(sorted.errors.join(' '), /Push/, 'the error names the name that is ambiguous');
});

test('a chat answer may still put two routines on one day', () => {
  const answer = {
    coach_contract: 1, answer: 'Two on Monday.',
    actions: [
      { type: 'routine', name: 'Push', items: [{ id: '0025', sets: 3, reps: 8 }] },
      { type: 'routine', name: 'Pull', items: [{ id: '0043', sets: 3, reps: 8 }] },
      { type: 'schedule', name: 'Push', day: 1 },
      { type: 'schedule', name: 'Pull', day: 1 }
    ]
  };
  const payload = { plan: { routines: [], week: {} }, library: [], routineLibrary: [], question: 'two routines' };
  const sorted = sortActions(answer, payload, answer.answer, {});
  assert.equal(sorted.ok, true, JSON.stringify(sorted.errors));
  assert.deepEqual(sorted.proposal.bundle.week, { 1: ['r0', 'r1'] });
});
