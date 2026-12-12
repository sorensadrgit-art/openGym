# Plan generator phase 3: MCP `draft_plan` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only MCP tool, `draft_plan`, that drafts a week of routines with the O7 plan generator from the quiz's own answers and the user's stored targets and equipment, ready to save with `create_routine`.

**Architecture:** `frontend/src/lib/planner.js` gains `draftInputFor`, the generator's input for the MCP's fields (a caution flag instead of the quiz's limitation list, and no 5×5 hand-off). A new `mcp/src/plan-tools.js` holds the tool: it validates the fields with zod, reads the profile, runs `generatePlan` on the whole pool, and answers with the Coach shape (`toCoachPlan`), plain-English notes and the `create_routine` arguments. `mcp/src/server.js` registers it under Plans: See.

**Tech Stack:** Node 22, zod, vitest (mcp, frontend). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-08-plan-generator-design.md` (§5.10 "MCP input (phase 3)", §6, §7 item 3). Earlier rulings: `docs/superpowers/plans/2026-12-08-plan-generator.md` and PR sorensadrgit-art/openGym#224 (Coach and MCP keep the full pool; the Find my plan gate does not apply here).

## Global Constraints

- AGPL-3.0-or-later. Dependency-light: nothing added to any `package.json`.
- The api image cannot import the frontend; the MCP may import `frontend/src/lib/` and `api/coach/core/` (its image copies both: `mcp/Dockerfile`).
- "A read tool `draft_plan` takes the quiz's own fields (goal of the four, days 2 to 5, minutes, equipment bucket, experience, a caution flag) and uses the user's stored `muscleTargets` and, for the gym bucket, the active equipment profile."
- "Out-of-range values are refused with the allowed range, not clamped."
- "It returns the Coach shape; saving goes through the existing `create_programme`/`create_routine` flow, dry run first."
- Limitations: "any limitation gives the gentle dose and the `caution` code"; "with caution only beginner-level exercises are picked"; no joint-specific rules.
- Training logic gets a unit test beside the code. MCP output text is English (labels.js), no em dashes in user-facing text.
- Fork rules: one draft PR on `claude/kind-ptolemy-8f24cy`, agents never merge, no telemetry.

## Decisions (my calls)

1. **Caution flag.** `draftInputFor` takes `caution: boolean` and doses exactly as a ticked limitation does in Find my plan (gentle dose, beginner-level exercises). No `askFirst`: the MCP has no pregnancy or clinician answer to read, so every caution draft carries one note that a professional's word comes first.
2. **No 5×5 hand-off.** Find my plan keeps the 5×5 starter for strength, 2 or 3 days, 60 min, some or regular experience (`inputFor` returns null). Someone asking an assistant for a draft asked for one: `draftInputFor` uses the full-body preferences there, with the trained strength dose (4 × 6, 150 s).
3. **Days capped as the quiz caps them** (never: 3, some: 4, regular: 5). The answer says `days_asked`, `days` and a note when they differ. Not refused: the range 2 to 5 is the field's, the cap is a training rule.
4. **Whole pool** (`POOL`, tiers 0 and 1), as the Task 6 ruling kept it for Coach and MCP.
5. **Scope** `['plans', 'view']`: it reads plan settings (targets, equipment profiles) and writes nothing.
6. **The answer** carries, beside the Coach shape, `save_with_create_routine`: one argument object per routine (`name`, `weekdays`, `exercises[]` with `exercise` id, `sets`, `reps` or `seconds`, `rest_sec`), so the assistant saves exactly the draft.

## Review Focus

1. A profile with no synced state yet → the same `noState()` answer the other read tools give, not a throw.
2. Gym bucket with an active profile that holds body weight only → every exercise passes `kitFits` for that kit; the bucket list is not used.
3. Stored targets in older or text form (`{ chest: ['12', '18'] }`, a legacy key) → read through `planOptsFor` (`targetOf`), so the draft aims at the ranges Settings shows.
4. `days: 6`, `minutes: 50`, `goal: 'mobility'` → refused at the schema with the allowed values in the message; nothing is clamped.
5. Every exercise id in the answer resolves in the catalogue (`EXIDX`), so `create_routine` matches it without `problems`.

---

### Task 1: `draftInputFor` in planner.js

**Files:**
- Modify: `frontend/src/lib/planner.js` (beside `inputFor`, ~line 180)
- Test: `frontend/src/lib/planner.test.js` (new `describe('draftInputFor')`)

**Interfaces:**
- Consumes: `cleanAnswers`, `planIdFor`, `doseFor`, `MAX_DAYS`, `BUCKET_KIT`, `TRAINED_DEFAULT` (all in planner.js).
- Produces: `export function draftInputFor(fields, opts = {})` → generator input `{ goal, days, minutes, kit, machines, caution, dose, targets, maxDays, planId }`. `fields`: `{ goal, days, minutes, equipment, experience, caution }`; `opts` as `planOptsFor(S)` returns. Callers validate the fields first; this function does not clamp beyond `cleanAnswers`.

- [ ] **Step 1: Write the failing tests**

```js
describe('draftInputFor', () => {
  const base = { goal: 'general', days: 3, minutes: 45, equipment: 'gym', experience: 'some', caution: false }
  test('matches inputFor for answers Find my plan generates for', () => {
    expect(draftInputFor(base)).toEqual(inputFor({ ...base, limits: [] }))
  })
  test('a caution flag gives the gentle dose, as a ticked limitation does', () => {
    expect(draftInputFor({ ...base, caution: true })).toEqual(inputFor({ ...base, limits: ['back'] }))
  })
  test('drafts where Find my plan would hand out 5x5, with the full-body preferences and the trained strength dose', () => {
    const f = { ...base, goal: 'strength', minutes: 60 }
    expect(inputFor({ ...f, limits: [] })).toBe(null)
    const input = draftInputFor(f)
    expect(input.planId).toBe('full-body')
    expect(input.dose).toEqual({ sets: 4, reps: 6, rest: 150 })
  })
  test('caps the days by experience, as the quiz does', () => {
    expect(draftInputFor({ ...base, days: 5, experience: 'never' }).days).toBe(3)
  })
  test('the gym bucket takes the profile kit, the others their bucket', () => {
    expect(draftInputFor(base, { kit: ['body weight'] }).kit).toEqual(['body weight'])
    expect(draftInputFor({ ...base, equipment: 'bands' }, { kit: ['body weight'] }).kit).toEqual([...BUCKET_KIT.bands])
  })
})
```

- [ ] **Step 2: Run, expect FAIL** (`draftInputFor is not a function`)

Run: `cd frontend && npx vitest run src/lib/planner.test.js -t draftInputFor`

- [ ] **Step 3: Implement.** Move `inputFor`'s body into one internal builder taking `(a, caution, opts, { allow5x5 })`; `inputFor` calls it with the limitation list's caution and `allow5x5: true` (returning null for 5×5 as now), `draftInputFor` with `fields.caution === true` and `allow5x5: false` (5×5 becomes `'full-body'` before `doseFor`). Mobility stays null in both (the MCP schema never sends it).

- [ ] **Step 4: Run, expect PASS**, then the whole file: `cd frontend && npx vitest run src/lib/planner.test.js`

- [ ] **Step 5: Commit** `feat(planner): draftInputFor, the generator's input for an assistant's draft`

### Task 2: the `draft_plan` tool

**Files:**
- Create: `mcp/src/plan-tools.js`
- Modify: `mcp/src/server.js` (ALL_TOOLS, TOOL_NEEDS `draft_plan: ['plans', 'view']`, one INSTRUCTIONS sentence)
- Modify: `.github/workflows/test.yml` mcp filter: add `'api/coach/core/**'`
- Modify: `mcp/README.md` (tool table), `docs/MCP_REMOTE.md` (scope table)
- Test: `mcp/test/plan-tools.test.js`

**Interfaces:**
- Consumes: `draftInputFor`, `planOptsFor` (planner.js); `generatePlan` (plan-generator.js); `toCoachPlan` (plan-coach.js); `POOL` (plan-pool-data.js); `kitFits` (plan-kit.js, tests only); `getState` (state.js); `muscleName` (labels.js); `EXIDX` (exercises.js, tests only).
- Produces: `export const draftPlan = { name: 'draft_plan', description, schema, handler }` and `export const PLAN_TOOLS = [draftPlan]`.

Schema (refusals name the allowed values):
- `goal`: `z.enum(['general', 'muscle', 'strength', 'fatloss'])`
- `days`: integer, `min(2, 'days must be 2 to 5')`, `max(5, 'days must be 2 to 5')`
- `minutes`: integer refined to one of `[20, 30, 45, 60]`, message `'minutes must be one of 20, 30, 45, 60'`
- `equipment`: `z.enum(['gym', 'dumbbells', 'bands', 'none', 'hotel'])`, described: gym uses the active equipment profile
- `experience`: `z.enum(['never', 'some', 'regular'])`
- `caution`: `z.boolean().optional()`: any injury, condition or limitation

Answer: `{ answers, days_asked, days, session_minutes, dose: { reps, rest_sec }, equipment_from: 'equipment profile' | 'bucket', targets_from: 'own' | 'defaults', covered, short: [{ muscle, name, weekly_sets, low }], would_cover: { minutes, days } | null, notes: [string], plan: <toCoachPlan>, save_with_create_routine: [...], next }`. `weekly_sets` rounded to 0.1. `notes` in the plan's `why` order, from one English map (split, floors met, twice weekly, single sets, a `no-exercise:<pattern>` line naming the movement, days capped, caution). `next`: show the draft, then save each routine with `create_routine`, `dry_run: true` first.

- [ ] **Step 1: Write the failing tests** (seed with `_seedStateForTests`, as `tools.test.js` does)

```js
test('drafts the Coach shape, which validatePlan accepts', ...)          // validatePlan(out.plan).ok === true
test('every exercise id is in the catalogue', ...)                         // Review Focus 5
test('the gym bucket follows the active equipment profile', ...)           // Review Focus 2: kitFits(POOL entry, ['body weight'], machines)
test('reads stored targets the way Settings shows them', ...)              // Review Focus 3: same input as planOptsFor gives
test('says what is short and what would cover it', ...)                    // 2 days, 20 min, none: short non-empty, notes name the muscles
test('caps days by experience and says so', ...)                           // days_asked 5, days 3, a note
test('caution: the gentle dose and a professional first', ...)             // every ex sets <= 2, a note
test('save_with_create_routine passes create_routine\'s own schema', ...)  // z.object(createRoutineTool.schema).safeParse ok for each
test('no synced state answers like the other read tools', ...)             // Review Focus 1
test('refuses out-of-range fields with the allowed values', ...)           // Review Focus 4: days 6, minutes 50, goal mobility
test('is offered to a Plans: See token and not to a workouts-only one', ...) // toolAllowed
```

- [ ] **Step 2: Run, expect FAIL** (module missing): `cd mcp && npx vitest run test/plan-tools.test.js`

- [ ] **Step 3: Implement** `plan-tools.js`, register it in `server.js`, add the CI filter line and the two doc rows.

- [ ] **Step 4: Run, expect PASS**, then `cd mcp && npm test` and `cd api && node --test test/ci-paths.test.js`

- [ ] **Step 5: Commit** `feat(mcp): draft_plan drafts a week with the plan generator`
