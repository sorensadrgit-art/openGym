# Rule-based plan generator (O7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deterministic plan generator in `api/coach/core/` that builds sessions from movement patterns and fills sets toward each muscle's weekly floor, then shows its plan in Find my plan wherever it beats today's starter plan.

**Architecture:** A build step precomputes a small exercise pool (level, pattern, kit fields, muscle credits) into `api/coach/core/plan-pool-data.js`, so the engine needs nothing from the frontend. `plan-generator.js` is a pure function of its input and that pool. The app imports it (the allowed direction), converts its output to the starter catalogue shape and picks per answer between it and today's plan.

**Tech Stack:** Plain ES modules, `node --test` (api), vitest (frontend). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-08-plan-generator-design.md` (approved 2026-12-08). Read it with this plan; section numbers below (§) refer to it.

## Global Constraints

- Nothing added to any `package.json`. AGPL-3.0-or-later. No rules or code from Ironvellum or any GPL source.
- The api never imports `frontend/`. The frontend may import `api/coach/core/`.
- Generated files (`plan-pool-data.js`, `library-data.js`, `exercises-data.js`, `exercise-levels.js`) are never hand-edited; regenerate with `node scripts/build-coach-assets.mjs`.
- Every new `t()` string goes into all 25 packs in `frontend/src/locales/`, pt-BR included; `node scripts/check-locales.mjs && node scripts/check-source-strings.mjs --strict` (from `frontend/`) pass.
- User-facing text: plain, no em dashes.
- Safari 15.5 bundle guard: `cd frontend && npm run build && node scripts/check-bundle-syntax.mjs` passes (no `??=`, `.at()`, `structuredClone`, top-level await, etc. in `api/coach/core/`).
- Deterministic: no `Date`, `Math.random`, or iteration over unordered input without sorting.
- Limitation answers are never stored.
- Constants from the spec, verbatim: grace `minutes + 2`; `MIN_EXERCISES` 3; set cap 5 (strength 6); a muscle is trained on a day at ≥ 1.0 credit; secondary credit 0.4 (from `musclesOf`); added exercises start at 2 sets (1 in the single-set run); shrink floor 2 sets (1 in the single-set run); minute steps for `extra`: 30, 45, 60.
- Draft PRs only; never merge. Phase 1 (Tasks 1 to 5) and phase 2 (Tasks 6 and 7) are each their own draft PR.

## Review Focus

1. Personal targets with a muscle's low at 0, or a muscle missing from `S.muscleTargets`: no division by zero; a low of 0 means no floor for that muscle (it still may get sets from compounds); missing keys take `DEFAULT_TARGETS`. Test in Task 4.
2. A gym profile with almost nothing (body weight only, no pull-up bar): the engine returns `no-exercise:*` codes without throwing, and `planFor` falls back to today's plan. Test in Task 6.
3. A profile with machine kinds set: the kit test follows `machines` exactly as `eqAvailable` does (a leg press missing from the kinds is never picked). Covered by the parity test in Task 2 and a pick test in Task 3.
4. Targets passed with keys in a different order, or `kit` in a different order: identical output. Test in Task 4.
5. Experience caps the days (never: 3): the generated plan keeps `days-capped` in `why` and uses the capped days, and `extra.days` never exceeds the cap. Test in Task 6.

---

### Task 1: The pool asset

**Files:**
- Modify: `scripts/build-coach-assets.mjs` (new `// --- plan pool ---` block after the library block)
- Create (generated): `api/coach/core/plan-pool-data.js`
- Test: `api/test/plan-pool.test.js`

**Interfaces:**
- Produces: `api/coach/core/plan-pool-data.js` exporting
  `POOL: Array<{ id: string, tier: 0|1, level: 'beginner'|'intermediate'|'advanced', pattern: string, eq: string, known: boolean, acc: string[], mk: string|null, mu: { [muscle]: number } }>`
  and `TARGET_MUSCLES: string[]` (the 13 keys of `DEFAULT_TARGETS`, in its order).

- [ ] **Step 1: Write the failing test** `api/test/plan-pool.test.js`:
  - `POOL` is sorted by `tier` then `id`; ids unique.
  - Every entry has `level` in the three levels and `pattern` in `squat, lunge, hinge, push-h, push-v, pull-h, pull-v, core, isolation`.
  - `mu` keys are all in `TARGET_MUSCLES`; values are multiples of 0.1 in (0, 1].
  - Known members: `0043` is tier 0, `intermediate`, `squat`, `mu.quadriceps === 1`, `mu.hamstring === 0.4`; `2330` is tier 0 `pull-v`.
  - `TARGET_MUSCLES.length === 13`, first `'chest'`.
  - No entry is a drawing or retired: for every entry, `catalogue/exercises/<id>.json` passes `isExercise` from `scripts/catalogue/entries.mjs` and has no `replacedBy`.
- [ ] **Step 2: Run** `cd api && node --test test/plan-pool.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement the block** in `build-coach-assets.mjs`. Members: ids in `EXERCISE_GUIDES` (`frontend/src/content/exercise-guides.js`, tier 0) or in `frontend/src/lib/catalogue-v13-ids.json` (tier 1), present in `EXIDX`, live per Step 1's rule, with an entry in `EXERCISE_LEVELS` (`frontend/src/content/exercise-levels.js`). Fields: `eq` = `ex.eq`; `known` = `ALL_EQUIPMENT.includes(ex.eq)`; `acc` = `accessoriesOf(ex)`; `mk` = `machineKindOf(ex)`; `mu` = `musclesOf(ex)` restricted to `TARGET_MUSCLES`, `Math.round(w * 10) / 10`, zeros dropped. Header comment `/* GENERATED by scripts/build-coach-assets.mjs ... do not edit. */`. Same `--check` handling as the other outputs. Run `node scripts/build-coach-assets.mjs`.
- [ ] **Step 4: Run** the test and `node scripts/build-coach-assets.mjs --check`. Expected: PASS, no stale output.
- [ ] **Step 5: Commit** `feat(coach): generated exercise pool for the plan generator`.

### Task 2: The kit test and its parity check

**Files:**
- Create: `api/coach/core/plan-kit.js`
- Test: `frontend/src/lib/plan-kit-parity.test.js`
- Modify: `CLAUDE.md` ("Code that exists twice on purpose": add `lib/equipment.js eqAvailable` and `api/coach/core/plan-kit.js kitFits`, parity test)

**Interfaces:**
- Consumes: `POOL` entry shape (Task 1).
- Produces: `kitFits(entry, kit: string[], machines: string[]|null): boolean` and `BUCKET_KIT: { gym: null, dumbbells: string[], bands: string[], none: string[], hotel: string[] }` (`null` = the caller supplies the gym kit).

- [ ] **Step 1: Write the failing test.** For every `POOL` entry, for every kit in `[...Object.values(BUCKET_KIT).filter(Boolean), ALL_EQUIPMENT, ['body weight']]`, and for machines in `[null, [], ['leg-press']]` (use a real id from `KIND_IDS`), `kitFits(entry, kit, machines) === eqAvailable(kit, EXIDX[entry.id], machines)`. A second test: for each away bucket, every exercise in that bucket's starter plan (`STARTER_PLANS[planId]`, plan ids `dumbbells`, `bands`, `home-bw`, `hotel`) passes `eqAvailable(BUCKET_KIT[bucket], EXIDX[id])`.
- [ ] **Step 2: Run** `cd frontend && npx vitest run src/lib/plan-kit-parity.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `kitFits` as the `eqAvailable` logic over `entry.eq`, `entry.known`, `entry.acc`, `entry.mk` (`NO_MACHINE` is `'none'`, body weight is `'body weight'`). Start `BUCKET_KIT` from §5.1 (dumbbells: dumbbell, body weight, bench; bands: band, body weight; none: body weight; hotel: dumbbell, body weight) and correct each list until the second test passes, keeping it minimal.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(coach): kit test for the plan generator, checked against eqAvailable`.

### Task 3: Engine, step 1 (split, picks, compounds, shrink)

**Files:**
- Create: `api/coach/core/session-minutes.js` (moved from `frontend/src/lib/planner.js`: `WORK_SEC` 40, `SETUP_SEC` 60, `WARMUP_SEC` 300, `DEFAULT_REST` 90, `sessionMinutes(lines, rest)` and `WEEKDAYS`, unchanged)
- Modify: `frontend/src/lib/planner.js` (import `sessionMinutes` and `WEEKDAYS` from there and keep exporting `sessionMinutes`; delete the local copies)
- Create: `api/coach/core/plan-generator.js`
- Test: `api/test/plan-generator.test.js`

**Interfaces:**
- Consumes: `POOL`, `TARGET_MUSCLES` (Task 1); `kitFits` (Task 2); `STARTER_PLANS` (`api/coach/core/starter-plans.js`).
- Produces:
  - `generatePlan(input, pool = POOL)` returning the neutral plan of §5.9 (Task 4 completes `coverage`, `share`, `short`, `extra`).
  - `input = { goal: 'general'|'muscle'|'strength'|'fatloss', days: 2..5, minutes: number, kit: string[], machines: string[]|null, caution: boolean, dose: { sets, reps, rest }, targets: object|null, maxDays: number, planId: string }`. `planId` is the starter plan today's planner would pick; it drives ranking key 1.
  - `preferredLines(planId): Array<{ id, mode?: 'time', seconds? }>`: that plan's exercises in plan order, then every other starter plan's (plan ids sorted), de-duplicated.
  - `SPLITS: { 2: [...], 3: [...], 4: [...], 5: [...] }` of `{ key, kind, patterns }` with keys `full-a full-b full-c`, `upper-1 lower-1 upper-2 lower-2`, `upper lower push pull legs`, patterns per §5.2.
  - Item shape: `{ id, sets, reps, mode?: 'time', seconds?, why: 'pattern:<p>'|'muscle:<m>' }`.

- [ ] **Step 1: Write failing tests** in `api/test/plan-generator.test.js`, with a helper `gymInput(over)` = goal muscle, 3 days, 45 min, `kit` = every equipment value plus accessories, `machines` null, no caution, dose `{sets:3,reps:10,rest:90}`, targets null, maxDays 4, planId `full-body`:
  - `split`: days 2/3/4/5 give session keys as above; full-a patterns `['squat','push-h','pull-v','core']`, full-b `['hinge','push-v','pull-h','core']`, full-c `['lunge','push-h','pull-h','core']`.
  - `picks`: full-a's squat slot is `0043`, push-h `0025`, pull-v `2330` (the starter plan's choices win key 1).
  - `level`: with `caution: true` no picked id has level other than beginner; without it none is advanced.
  - `fallback`: a pool with every `pull-v` entry removed gives full-a a `pull-h` pick and no `no-exercise` code; a pool with every pull entry removed gives `no-exercise:pull-v`.
  - `machines`: with `machines: ['<some kind>']`, no picked entry has an `mk` outside it (other than `'none'`/null).
  - `shrink`: at 20 minutes every session's `sessionMinutes` (lines from items) is ≤ 22, or it has exactly 3 items at 2 sets; core is dropped before any compound.
  - `distinct days`: full-a and full-c pick different push-h ids when the pool allows.
- [ ] **Step 2: Run** `cd api && node --test test/plan-generator.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** step 1 of the engine per §5.2, §5.3, §5.5, §5.6, and the `session-minutes.js` move. Ranking keys exactly as §5.5 (lead muscles: squat quadriceps, lunge quadriceps, hinge hamstring, push-h chest, push-v front-delts, pull-h upper-back, pull-v lats, core abs). Core picks that appear timed in `preferredLines` keep `mode: 'time'` and their seconds.
- [ ] **Step 4: Run** `cd api && npm test` and `cd frontend && npx vitest run src/lib/planner.test.js`. Expected: PASS (the move changes no planner result).
- [ ] **Step 5: Commit** `feat(coach): plan generator builds sessions from movement patterns`.

### Task 4: Engine, step 2 (frequency, fill, single sets, extra)

**Files:**
- Modify: `api/coach/core/plan-generator.js`
- Test: `api/test/plan-generator.test.js`

**Interfaces:**
- Produces the full §5.9 output: `coverage: { [muscle]: { sets, days, low, goal } }` (`sets` = credit rounded to 0.1, `days` = days at ≥ 1.0, `goal` = middle of range), `share`, `short: [{ muscle, sets, low }]`, `extra: { minutes: number|null, days: number|null } | null`, `why` codes `gen-split-full|gen-split-upper-lower|gen-split-ppl`, then `gen-floors-met` or `gen-floors-scaled`, `gen-twice-weekly` when every muscle with a low > 0 has `days ≥ 2`, `gen-single-sets`, `no-exercise:*`.

- [ ] **Step 1: Write failing tests:**
  - `frequency`: gym, 3 days, 45 min: every muscle `days >= 2`; biceps counts on a day with 3 sets of a row (credit 1.2) and not with 2 (0.8).
  - `even fill`: with targets where chest and lats share `[10, 20]` and minutes too short for both, their final credits differ by at most 1.0.
  - `middle fill`: gym, 5 days, 60 min, goal muscle: no muscle above its high; at least one above its low.
  - `share`: equals the lowest `min(1, credit / low)` over muscles with low > 0; `gen-floors-met` iff `share === 1`.
  - `single sets`: 20 min, 2 days, gym, goal muscle: no muscle with low > 0 at 0 credit, and `why` includes `gen-single-sets`; at 60 min, 4 days it does not.
  - `extra`: 2 days, 30 min reports `extra.minutes` in `{45, 60, null}` and `extra.days` ≤ `maxDays`; re-running with `extra.minutes` gives `share === 1`.
  - Review Focus 1: targets `{ abs: [0, 0] }` and targets missing `calves` both run; abs has no floor, calves uses `[8, 16]`.
  - Review Focus 4: the same targets object with keys reversed, and `kit` reversed, give `deepStrictEqual` output.
  - `deterministic`: two runs `deepStrictEqual`.
- [ ] **Step 2: Run** the test file. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** §5.4 (frequency, fill toward low by lowest `credit / low`, then toward the middle by `credit / middle`, never past high, ties in `TARGET_MUSCLES` order) and §9 (second run with set floor 1, kept only if it leaves fewer muscles at 0 credit). `extra` re-runs `generatePlan` with larger minute steps (days fixed) and with more days up to `maxDays` (minutes fixed). Session days come from `WEEKDAYS[days]` in `session-minutes.js`.
- [ ] **Step 4: Run** `cd api && npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(coach): plan generator fills sets toward each muscle's floor`.

### Task 5: Coach adapter and the coverage report

**Files:**
- Create: `api/coach/core/plan-coach.js`
- Test: `api/test/plan-coach.test.js`; `frontend/src/lib/plan-gate.test.js` (+ its snapshot)

**Interfaces:**
- Consumes: `generatePlan` (Tasks 3 and 4), `validatePlan` (`api/coach/core/validate.js`).
- Produces: `toCoachPlan(plan, { name, summary }): object` in the `api/coach/prompts/create.md` shape (`coach_contract: 1, opengym_plan: 1, name, summary, week: { '0'..'6': routineId|'rest' }, routines: [{ id, name, emoji, ex: [{ id, sets, mode, reps, why }] }], customEx: [] }`), `week` keyed as `create.md` defines its day numbering. And, in the frontend, `inputFor(answers, opts)` exported from `frontend/src/lib/planner.js`, the quiz-to-engine mapping Task 6 reuses: kit (`BUCKET_KIT`, or `opts.kit` for gym), dose from `doseFor`, `planId` from `planIdFor`, capped days.

- [ ] **Step 1: Write failing tests.** `plan-coach.test.js`: for three named inputs the adapter's output passes `validatePlan`; timed items become `mode: 'time'`. `plan-gate.test.js`: for every `everyAnswer()` answer except mobility and the 5×5 case, and each again with `limits: ['knees']`: `generatePlan(inputFor(a))` is deterministic, its Coach form passes `validatePlan`, and a report object `{ [bucket]: { answers, served, shortfallToday, shortfallGenerated } }` (served = passes the §8 run-time checks; shortfall = sum of `max(0, low - credit)`, today's measured with `loadOf`/`musclesOf` over `planFor(a)` routines) matches a vitest snapshot. Also a readable snapshot of three plans: gym muscle 3 days 45 min some; gym strength 4 days 60 min regular; dumbbells general 2 days 30 min never.
- [ ] **Step 2: Run** `cd api && node --test test/plan-coach.test.js` and `cd frontend && npx vitest run src/lib/plan-gate.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `toCoachPlan` and `inputFor`. Write the snapshot (`npx vitest run src/lib/plan-gate.test.js -u`), then read it: gym must be served for most answers (spec §8). If not, stop and report the numbers instead of tuning constants that the spec pins.
- [ ] **Step 4: Run** both suites in full: `cd api && npm test`, `cd frontend && npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(coach): plan generator Coach adapter and coverage report`. Push and open the phase 1 draft PR, with the coverage numbers from the snapshot in its body.

### Task 6: Find my plan picks per answer (phase 2, new PR)

**Files:**
- Modify: `frontend/src/lib/planner.js`
- Test: `frontend/src/lib/planner.test.js`

**Interfaces:**
- Consumes: `generatePlan`, `inputFor`, `sessionMinutes`.
- Produces: `planFor(answers, opts = {})` with the same return shape, plus, when generated: `planId: 'generated'`, `split: 'full'|'upper-lower'|'ppl'`, `share`, `short`, `extra`. `opts.kit` / `opts.machines` / `opts.targets` come from the active equipment profile and `S.muscleTargets` (Onboarding passes them; absent, gym means every equipment value and targets are the defaults).

- [ ] **Step 1: Write failing tests:**
  - Generated plan converted to the starter shape: `routines` are `[key, name, glyph, lines]` with lines `[id, sets, reps]` or `[id, sets, seconds, 'time']`; `schedule` `[day, key]`; `buildPlanFrom({ routines, schedule })` returns a non-null plan.
  - Selection: an answer the report marks served returns `planId: 'generated'`; mobility, the 5×5 case, and Review Focus 2 (`opts.kit: ['body weight']`) return today's `planId`.
  - Review Focus 5: `{ experience: 'never', days: 5 }` gives `days: 3`, `why` includes `days-capped`, `extra.days` ≤ 3.
  - `caution` and `askFirst` unchanged for both kinds of plan.
- [ ] **Step 2: Run** `cd frontend && npx vitest run src/lib/planner.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the §8 run-time selection inside `planFor`. `why` for a generated plan: `equipment` (away buckets) or the `gen-split-*` code, then the generator's codes, then `days-capped`, `caution` as today. Glyphs per split from the starter plans' set (left to the builder).
- [ ] **Step 4: Run** `cd frontend && npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(planner): Find my plan uses the generated plan where it covers the muscles better`.

### Task 7: Copy, names and the shortfall line

**Files:**
- Modify: `frontend/src/views/Onboarding.jsx` (`WHY_COPY` gains the new codes; entries take `(plan)`), `frontend/src/sheets.jsx` (`PLAN_COPY.generated` with a name per `plan.split`; `starterPlanName(id, plan)`), all 25 `frontend/src/locales/*.js`
- Test: `frontend/src/views/Onboarding.test.jsx`

**Interfaces:**
- Consumes: `planFor` output from Task 6; `MUSCLE_NAME` (`frontend/src/lib/muscles.js`).

- [ ] **Step 1: Write failing tests:** rendering a generated plan shows one `li[data-why]` per code with non-empty text; `gen-floors-scaled` names each `short` muscle via `t(MUSCLE_NAME[m])` and the `extra` minutes or days (the line reads without them when `extra` is null); the plan title is the split's name.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** the copy. English, plain, no em dashes; one `t()` key per sentence with `{muscles}`, `{minutes}`, `{days}` placeholders as the other packs use them. Translate into all 25 packs.
- [ ] **Step 4: Run** `cd frontend && npm test && node scripts/check-locales.mjs && node scripts/check-source-strings.mjs --strict && node scripts/pt-br-inheritance-fingerprint.mjs`, then `npm run build && node scripts/check-bundle-syntax.mjs`. Expected: all pass. Try the quiz in the dev server for one gym and one dumbbell answer and take a screenshot for the PR.
- [ ] **Step 5: Commit** `feat(onboarding): explain the generated plan and what it leaves short`. Push and open the phase 2 draft PR with the screenshots.

Phases 3 (MCP `draft_plan`) and 4 (Coach draft, after its addendum) get their own short plans once phase 2 is merged.
