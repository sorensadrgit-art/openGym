# Plan generator draft in the Coach (O7 phase 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Coach `create` job whose intake maps onto the plan generator carries the generator's draft and its gaps, and `create.md` tells the Coach to start from it.

**Architecture:** The pure input-building rules move from `frontend/src/lib/planner.js` (and the
Settings way of reading a muscle range from `frontend/src/lib/muscle-targets.js`) into
`api/coach/core/plan-input.js`, which the app imports back. A new `api/coach/core/coach-draft.js`
maps a cleaned Coach profile onto the engine, runs it, moves sessions onto preferred weekdays and
writes the gaps. `payload.build` attaches it to `create` and pins its ids in the library slice.

**Tech Stack:** Node 22 ESM, `node:test` (api), vitest (frontend). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-08-plan-generator-coach-design.md` (addendum to
`docs/superpowers/specs/2026-12-08-plan-generator-design.md`).

## Global Constraints

- The engine (`api/coach/core/plan-generator.js`), the intake screen, the Coach's output contract (`coach_contract` 1) and the validator's rules do not change.
- The api image cannot import the frontend; the frontend may import `api/coach/core/`.
- No new dependency, no model or network call in the draft.
- Training logic gets a unit test beside the code (`api/test/*.test.js`, `cd api && npm test`).
- Gap sentences are English (they are for the model); no em dashes in any new text.
- The draft carries no weights and no personal target ranges (`short` is `{ muscle, weekly_sets }` only).
- `node scripts/build-coach-assets.mjs --check` passes after `create.md` changes (regenerate with the script, never hand-edit `api/coach/core/prompts.js`).
- Draft PR only; agents never merge.

## Review Focus

1. An intake with an empty equipment list, no equipment profile and the no-dumbbells switch on: the draft holds no dumbbell lift (pinned ids skip the validator's dumbbell check).
2. A gym profile with a flat bench or no bench: no draft exercise needs a bench the person lacks (pinned ids skip `benchAllows` in `librarySlice`).
3. `preferredDays` with duplicates, fewer days than the draft, or more: every session lands on a distinct weekday and sessions keep their order.
4. A stale or odd `coachProfile` (experience `'beginner'`, goal `'Strength'`, `daysPerWeek` missing): `null`, never a throw, and the create job still builds.
5. A `create` that is a refine of a previous proposal, or a body-weight-only refine: no `draft`, so the Coach is not pulled back to a fresh plan.

Each has a test in the task that owns it (Tasks 2 and 3).

---

### Task 1: Move the input rules into `api/coach/core/plan-input.js`

No behaviour change: the app's planner and muscle-target tests pass untouched.

**Files:**
- Create: `api/coach/core/plan-input.js`
- Modify: `frontend/src/lib/planner.js` (lines 63-130 and 170-222: `levelFor`, `MAX_DAYS`, `AWAY`, `planIdFor`, the three dose tables, `doseFor`, `TRAINED_DEFAULT`, `buildInput`, and `planOptsFor`'s targets line)
- Modify: `frontend/src/lib/muscle-targets.js` (lines 26-71: `DEFAULT_TARGETS`, `TARGET_MAX`, `LEGACY_TARGET`, `savedTargetOf`, `validRange`, `personalTargetOf`, `targetOf`)
- Test: `api/test/plan-input.test.js`

**Interfaces:**
- Produces, from `api/coach/core/plan-input.js`:
  - `DEFAULT_TARGETS`, `TARGET_MAX` (40), `targetOf(S, slug) -> [lo, hi] | null`, `personalTargetOf(S, slug) -> [lo, hi] | null` (moved as they are)
  - `targetsOf(S) -> { [muscle]: [lo, hi] } | null`: `null` when `S.muscleTargets` is absent, else every `TARGET_MUSCLES` entry through `targetOf` (what `planOptsFor` computes today)
  - `levelFor(experience) -> 'beginner' | 'intermediate'`, `MAX_DAYS` (`{ never: 3, some: 4, regular: 5 }`)
  - `buildInput(a, caution, { kit, machines, targets }, allow5x5) -> input | null`. `a` is clean quiz answers `{ goal, days, minutes, equipment, experience }`. `kit` is the resolved list used for the `gym` bucket (the caller supplies a default); other buckets use `BUCKET_KIT`. Otherwise identical to today's `buildInput`.
- `planner.js` keeps every export it has (`levelFor`, `inputFor`, `draftInputFor`, `planOptsFor`, ...); `inputFor`/`draftInputFor` call `buildInput(a, caution, { ...opts, kit: opts.kit || ALL_EQUIPMENT }, allow5x5)`.
- `muscle-targets.js` keeps exporting `DEFAULT_TARGETS`, `TARGET_MUSCLES`, `TARGET_MAX`, `personalTargetOf`, `targetOf` (re-exported from `plan-input.js`); `scripts/build-coach-assets.mjs` still reads `DEFAULT_TARGETS` from it.

- [ ] **Step 1: Write the failing test** `api/test/plan-input.test.js`:
  - `targetOf reads ranges the Settings way`: `targetOf({ muscleTargets: { deltoids: [5, 9] } }, 'side-delts')` → `[5, 9]`; `targetOf({ muscleTargets: { chest: ['12', '18'] } }, 'chest')` → `[12, 18]`; `targetOf({ muscleTargets: { chest: [3, 99] } }, 'chest')` → `[10, 20]` (over `TARGET_MAX`, default); `targetOf({}, 'nope')` → `null`.
  - `targetsOf is null without saved targets and complete with them`: `targetsOf({})` → `null`; `Object.keys(targetsOf({ muscleTargets: {} }))` deep-equals `TARGET_MUSCLES` from `plan-pool-data.js`.
  - `buildInput doses and caps as Find my plan does`: `buildInput({ goal: 'muscle', days: 5, minutes: 45, equipment: 'gym', experience: 'never' }, false, { kit: ['barbell'] }, false)` → `days` 3, `maxDays` 3, `dose` `{ sets: 3, reps: 10, rest: 90 }`, `kit` `['barbell']`; with `caution` true → `dose` `{ sets: 2, reps: 12, rest: 90 }`; `equipment: 'bands'` → `kit` `['band', 'body weight']`; goal `strength`, 3 days, 60 min, `regular`, `allow5x5` false → `planId` `'full-body'`, `dose` `{ sets: 4, reps: 6, rest: 150 }`; same with `allow5x5` true → `null`; goal `mobility` → `null`.
- [ ] **Step 2: Run it.** `cd api && node --test test/plan-input.test.js` → FAIL, cannot find module `plan-input.js`.
- [ ] **Step 3: Create `plan-input.js`** by moving the listed code (header comment naming the design and that the app imports it back). It imports `BUCKET_KIT` from `./plan-kit.js` and `TARGET_MUSCLES` from `./plan-pool-data.js`. Then make `planner.js` and `muscle-targets.js` import and re-export as in Interfaces; delete the moved code from them.
- [ ] **Step 4: Run.** `cd api && node --test test/plan-input.test.js` → PASS. `cd frontend && npx vitest run src/lib/planner.test.js src/lib/muscle-targets.test.js src/lib/plan-kit-parity.test.js` → all pass, no test edited. `node scripts/build-coach-assets.mjs --check` → clean.
- [ ] **Step 5: Commit** `refactor(coach): plan input rules and muscle ranges in api/coach/core` (plan-input.js, planner.js, muscle-targets.js, the test).

### Task 2: `draftForCoach` in `api/coach/core/coach-draft.js`

**Files:**
- Create: `api/coach/core/coach-draft.js`
- Test: `api/test/coach-draft.test.js`

**Interfaces:**
- Consumes: `buildInput`, `targetsOf` (Task 1); `generatePlan` (plan-generator.js); `toCoachPlan` (plan-coach.js); `POOL` (plan-pool-data.js); `gymMachines`, `ownsNoDumbbells`, `benchKind` (library.js).
- Produces:
  - `placeDays(engineDays: number[], preferred: number[]) -> number[]`: one weekday per session, same length and order as `engineDays`, all distinct, sorted ascending.
  - `draftForCoach(S, profile) -> { plan, covers: { days, minutes }, gaps: string[], short: [{ muscle, weekly_sets }] } | null`. `profile` is `payload.build`'s cleaned `coachProfile` (after its equipment fallbacks). `plan` is `toCoachPlan` output with `name: 'openGym draft'` and a one-line `summary`, its `week` rebuilt on the placed days.

Mapping (spec §4): goal `strength|muscle|general|fatloss` → same, else null. Experience `new|returning|regular` → `never|some|regular`, else null. `daysPerWeek` < 2 or not a number → null; engine days `min(days, 5)` (then `buildInput`'s cap). `sessionMin` → largest of `[20, 30, 45, 60]` not over it; under 20 or missing → null. Equipment `gym` bucket with kit = the profile's list (empty: every `eq` value in `POOL`), plus accessories, minus `'dumbbell'` when `ownsNoDumbbells(S)`. Accessories: `benchKind(S)` `'adjustable'` → `bench`, `adjustable bench`; `'flat'` → `bench`; `'none'` → neither; `pull-up bar` unless the active filtered profile (`equipFilterOn`, `activeEquipId`) has `accV >= 1` and lacks it. `machines` = `gymMachines(S)`. `caution` = `limitations.trim() !== ''`. `targets` = `targetsOf(S)`. `allow5x5` false. A throw anywhere inside returns null (the create job must not fail on a draft).

Gaps, exact copy, in this order, each only when it applies:
- `They asked for ${N} days; the draft has ${M} (${why}). Add ${N - M} days.` where `why` is `openGym holds a new lifter to 3 days` (never), `openGym holds a returning lifter to 4 days` (some), else `openGym plans at most 5 days`.
- `The draft is built for ${S} minutes a session; they have ${T}. Use the extra time where it helps most, or leave it.` when `T > S`.
- `With this time and equipment, these get fewer weekly sets than their target: ${names}.` from `gen.short` (names: slug with `-` as a space, joined with `, `).
- `These get less than one hard set a week: ${names}.` for `short` entries with `sets < 1`.
- `A gentler plan because they listed limitations; their limitations text still applies.` when caution.

`placeDays` rule [builder's choice within this]: preferred = distinct valid weekdays 0-6, sorted. If `preferred.length >= n`, take `n` of them at indices `Math.floor(i * preferred.length / n)`; else all of them plus the first engine days not among them, until `n`. Return sorted; sessions are assigned in that order.

- [ ] **Step 1: Write the failing tests** `api/test/coach-draft.test.js` (import `validatePlan` from validate.js, `LIB_BY_ID`, `benchAllows`, `benchKind`, `isDumbbellLift`, `machineAllows` from library.js, helpers from `./helpers.mjs` if library.js needs `DATA_DIR` as payload.test.js does):
  - `maps the intake`: profile `{ goal: 'muscle', experience: 'returning', daysPerWeek: 4, preferredDays: [], sessionMin: 50, equipment: ['barbell', 'dumbbell', 'cable'], limitations: '' }` with `S = {}` → `covers` `{ days: 4, minutes: 45 }`, `gaps` holds no day gap, and every exercise in every routine has `sets === 3` and, in `reps` mode, `reps === 10` (returning maps to `some`, a beginner, whose muscle dose is 3 × 10).
  - `no draft where nothing is near`: each of goal `endurance`, goal `Strength`, experience `beginner`, `daysPerWeek` 1, `daysPerWeek` undefined, `sessionMin` 15 → `null`.
  - `day gap names its cause`: experience `new`, 5 days → `covers.days` 3, `gaps[0]` === `They asked for 5 days; the draft has 3 (openGym holds a new lifter to 3 days). Add 2 days.`; `regular`, 7 days → `... the draft has 5 (openGym plans at most 5 days). Add 2 days.`; `returning`, 6 days → `... 4 (openGym holds a returning lifter to 4 days). Add 2 days.`
  - `minute gap`: `sessionMin` 90 → a gap equal to `The draft is built for 60 minutes a session; they have 90. Use the extra time where it helps most, or leave it.`; 45 → no minute gap.
  - `caution`: limitations `'sore knee'` → every exercise `sets <= 2`, the caution gap present; `'   '` → no caution gap.
  - `no dumbbells, even with no list`: `S = { dumbbells: { none: { on: true } } }`, equipment `[]` → no draft id with `isDumbbellLift(id)`.
  - `bench kind is honoured`: `S = { bench: 'none' }` → every id passes `benchAllows('none', id)`; `S = { bench: 'flat' }` → every id passes `benchAllows('flat', id)`; `S = {}` → some routine holds `'0025'` (barbell bench press) for goal muscle, regular, 3 days, 60 min, equipment `['barbell', 'dumbbell', 'cable', 'leverage machine']`.
  - `placeDays`: `placeDays([1, 3, 5], [])` → `[1, 3, 5]`; `placeDays([1, 3, 5], [2, 4, 6, 0])` → three distinct days from `[0, 2, 4, 6]`, sorted; `placeDays([1, 3, 5], [6, 6])` → `[1, 3, 6]`; `placeDays([1, 4], [9, -1, 2.5])` → `[1, 4]`.
  - `week follows the placed days`: preferredDays `[1, 2, 4, 6]`, 3 days → the draft's `week` has exactly 3 non-rest days, all within `[1, 2, 4, 6]`.
  - `the grid`: for goals `strength, muscle, general, fatloss, endurance` × experience `new, returning, regular` × days 1..7 × minutes `[10, 20, 40, 45, 60, 90]` × equipment `[[], ['body weight'], ['dumbbell', 'body weight'], ['barbell', 'dumbbell', 'cable', 'leverage machine']]` × limitations `['', 'back']`, with `S` each of `{}`, `{ dumbbells: { none: { on: true } } }`, `{ bench: 'flat' }`: the result is `null` exactly when the mapping says so; otherwise `validatePlan(d.plan, { customIds: [], equipment: profile.equipment, offered: new Set(), noDumbbells, machines: null, daysPerWeek: d.covers.days })` has no errors, and every id passes `benchAllows(benchKind(S), id)`. Keep it under 10 s; trim the grid's equipment lists if not.
- [ ] **Step 2: Run.** `cd api && node --test test/coach-draft.test.js` → FAIL, module not found.
- [ ] **Step 3: Implement `coach-draft.js`** per Interfaces and the mapping above. Pass `offered: new Set()` in the grid test on purpose: it makes the validator run the equipment, dumbbell and machine checks that pinned ids would otherwise skip.
- [ ] **Step 4: Run.** `cd api && node --test test/coach-draft.test.js` → PASS.
- [ ] **Step 5: Commit** `feat(coach): the plan generator's draft for a Coach intake`.

### Task 3: The draft in the create payload, and `create.md`

**Files:**
- Modify: `api/coach/core/payload.js` (the `else` create branch near line 786, and imports)
- Modify: `api/coach/prompts/create.md` (a new section after "## Constraints")
- Regenerate: `api/coach/core/prompts.js` via `node scripts/build-coach-assets.mjs`
- Test: `api/test/payload-draft.test.js`

**Interfaces:**
- Consumes: `draftForCoach(S, profile)` (Task 2).
- Produces: `payload.draft` on `create` jobs, shape as Task 2's return value.

Rules: in the create branch, before `librarySlice`, when `p.coachProfile` is set, `!(opts.refine && opts.previous)` and `!asksForBodyweightOnly(opts.refine)`: `const draft = draftForCoach(S, p.coachProfile)`. When non-null: `p.draft = draft`, and the slice's `keep` becomes `[...draftIds, ...trainedIds(S, S.workouts || [])]` (draft ids first; `librarySlice` pins every `keep` id regardless of `max`).

`create.md` section, verbatim:

```
## The draft

If `draft` is present, openGym's own plan rules built it from these same answers so that every main muscle gets weekly sets, trained on two days where there are two. Start from it. Keep its muscle coverage. Change it where their limitations, dislikes, likes, notes, history or the conversation ask, and fill each gap in `draft.gaps`. You may swap an exercise for one that trains the same muscles and that they already train or prefer. Say in `summary` what you changed from the draft and why. The constraints above still win over the draft.
```

- [ ] **Step 1: Write the failing tests** `api/test/payload-draft.test.js` (set up like `payload.test.js`: `tempData()`, then dynamic import of payload.js; `intake` = goal `muscle`, experience `regular`, 3 days, 60 min, equipment `['barbell', 'dumbbell', 'cable']`):
  - `a create carries the draft and offers its exercises`: `build(sampleState(), { handle: 'h'.repeat(16), kind: 'create', intake })` → `p.draft.plan.routines.length` 3; every draft id is in `p.library.map(e => e.id)`.
  - `only a fresh plan gets one`: kinds `review`, `ask`, `debrief`, `adapt` → no `draft`; `create` with `refine: 'fewer days'` and `previous: {}` → no `draft`; `create` with `refine: 'body weight only please'` and no previous → no `draft`; `create` with intake goal `endurance` → no `draft`, and `p.library.length > 0`.
  - `no intake, no draft`: `create` on a state with no `coach.profile` and no `intake` → no `draft`, no throw.
  - `the prompt tells the Coach`: `PROMPTS.create` from `../coach/core/prompts.js` includes ``If `draft` is present``.
- [ ] **Step 2: Run.** `cd api && node --test test/payload-draft.test.js` → FAIL (`p.draft` undefined; prompt text missing).
- [ ] **Step 3: Implement** the payload rules above; add the section to `create.md`; run `node scripts/build-coach-assets.mjs`.
- [ ] **Step 4: Run.** `cd api && node --test test/payload-draft.test.js` → PASS. Then `cd api && npm test` (whole suite, `payload.test.js`, `payload-bounds.test.js`, `payload-parity.test.js` included) → 0 fail. `node scripts/build-coach-assets.mjs --check` → clean. `cd frontend && npx vitest run src/lib/coach-parity.test.js src/lib/planner.test.js` → pass.
- [ ] **Step 5: Commit** `feat(coach): the create job starts from the plan generator's draft` (payload.js, create.md, prompts.js, the test).

### Final checks (before the PR)

- `cd frontend && npm test`, `cd api && npm test`, `cd mcp && npm test`: all pass.
- `cd frontend && node scripts/check-locales.mjs && node scripts/check-source-strings.mjs --strict`, `node scripts/build-coach-assets.mjs --check`, `node scripts/build-api-docs.mjs --check`: clean.
- `cd frontend && npm run build`: the Safari 15.5 bundle guard passes.
