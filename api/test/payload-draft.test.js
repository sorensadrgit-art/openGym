/* The plan generator's draft in a Coach create payload, and the prompt that tells the Coach to
   start from it. Design: docs/superpowers/specs/2026-12-08-plan-generator-coach-design.md §5. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { tempData, sampleState } from './helpers.mjs';

tempData();
const payload = await import('../coach/core/payload.js');
const { PROMPTS } = await import('../coach/core/prompts.js');

const handle = 'h'.repeat(16);
const intake = { goal: 'muscle', experience: 'regular', daysPerWeek: 3, preferredDays: [], sessionMin: 60, equipment: ['barbell', 'dumbbell', 'cable'], limitations: '', likes: '', dislikes: '', notes: '' };
const draftIds = p => p.draft.plan.routines.flatMap(r => r.ex.map(e => e.id));

test('a create carries the draft and offers its exercises', () => {
  const p = payload.build(sampleState(), { handle, kind: 'create', intake });
  assert.equal(p.draft.plan.routines.length, 3);
  const offered = new Set(p.library.map(e => e.id));
  assert.deepEqual(draftIds(p).filter(id => !offered.has(id)), []);
});

test('only a fresh plan gets one', () => {
  for (const kind of ['review', 'ask', 'debrief', 'adapt']) {
    assert.equal('draft' in payload.build(sampleState(), { handle, kind, intake }), false, kind);
  }
  assert.equal('draft' in payload.build(sampleState(), { handle, kind: 'create', intake, refine: 'fewer days', previous: {} }), false);
  assert.equal('draft' in payload.build(sampleState(), { handle, kind: 'create', intake, refine: 'no equipment, just body weight' }), false);
  const endurance = payload.build(sampleState(), { handle, kind: 'create', intake: { ...intake, goal: 'endurance' } });
  assert.equal('draft' in endurance, false);
  assert.ok(endurance.library.length > 0);
});

test('no intake, no draft', () => {
  const S = sampleState();
  delete S.coach.profile;
  const p = payload.build(S, { handle, kind: 'create' });
  assert.equal('draft' in p, false);
});

test('the prompt tells the Coach', () => {
  assert.ok(PROMPTS.create.includes('If `draft` is present'));
  assert.ok(PROMPTS.create.includes('Write every name, `why`, `note` and the `summary` yourself, in their language'));
});
