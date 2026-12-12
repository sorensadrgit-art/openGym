# Rule-based plan generator (O7): design

Status: approved 2026-12-08. Roadmap item O7 in
`docs/roadmap/OPENGYM_FEATURE_INTEGRATION_ROADMAP.md`, spec text in
`docs/architecture/OPENGYM_EVOLUTION_SPEC.md`. Depends on O6 (exercise `level` and `pattern`,
merged) and on the hard-set counting of O5 (`effort.js` `countsAsHardSet`, merged).

Calls marked **[my call]** were made by the author, not the user. Everything else below was
decided with the user.

## 1. Why

"Find my plan" (EP22, `frontend/src/lib/planner.js`) picks one of eight hand-written starter plans
(`api/coach/core/starter-plans.js`), doses it and trims it to the minutes. It is deterministic and
honest, but the templates leave muscles out. Measured against the app's own weekly floors
(`frontend/src/lib/muscle-targets.js` `DEFAULT_TARGETS`, the low end of each range), counting sets
with `muscles.js` (`musclesOf`, a secondary muscle counts 0.4):

- All 240 gym quiz combinations leave at least one muscle under its floor; on average 8.9 of the
  13 muscles are short.
- How many of the 240 leave each muscle short: abs 240, side delts 232, rear delts 222, biceps
  213, lats 210, calves 204, chest 175, triceps 174, upper back 160, quads 139, hamstrings 90,
  front delts 81, glutes never.
- Example, goal muscle, 3 days, 45 min, some experience (full body): lats 7.2/10, rear delts
  3.6/6, biceps 3.6/8, calves 4.8/8, abs 1.2/6, while quads sit at 10.2/8 and hamstrings at 11.4/6.

The floors add up to about 100 sets a week. Two days of 30 minutes hold about 20. So the
generator cannot always reach every floor, and has to say so instead of quietly skipping muscles.

## 2. What the user decided

1. **Where:** the generator replaces the starter-plan pick *inside* Find my plan. Starter plans
   stay as their own chooser (`starterPlanOptions`), unchanged. The switch happens only once the
   generator beats the starter plans on the gate in section 8. The Coach and the MCP server get the
   same engine.
2. **What it optimises:** every main muscle reaching its weekly floor in hard sets. Nothing left
   at zero.
3. **When the minutes are short:** scale every floor down by the same share, so each muscle gets
   its fair part. The plan then says plainly which muscles sit under their range and how many more
   minutes, or days, would close the gap.
4. **How:** build from movement patterns (section 5). Rejected: filling the starter templates
   (their structure is the problem: a 3-day PPL trains each muscle once a week) and a solver (slow,
   unexplainable, a dependency).

## 3. Goals, non-goals, anti-goals

Goals:
- One pure, deterministic function: the same answers and the same data give the same plan, byte
  for byte.
- Every main muscle gets sets; every one is trained on at least two days when there are two or more
  days; floors are met where the minutes allow and scaled evenly where they do not.
- The plan explains itself with short codes the app turns into copy.
- Usable from the app, the MCP server and the Coach without copying the logic.

Non-goals (this design):
- Periodisation, blocks, deloads (programmes already exist, `starter.js` `PROGRAMMES`).
- Choosing loads. See 6.6.
- Changing the starter plans, the starter chooser or the quiz questions.
- Injury-specific programming. Limitations only make the plan gentler, as today.

Anti-goals:
- No solver, no new dependency, no network call, no AI in the engine.
- No rules copied from Ironvellum or any GPL source; rules come from published principles
  (weekly hard-set ranges per muscle, twice-a-week frequency, compounds before isolation) and from
  this repository's own numbers.
- Limitation answers are never stored (unchanged from today).

## 4. Constraints

- AGPL-3.0-or-later. Dependency-light: nothing added to any `package.json`.
- The api image cannot import the frontend; the frontend may import `api/coach/core/` (it does
  already: streak walk, starter plans, plan validator). So the engine lives in `api/coach/core/`.
- Generated files are never hand-edited.
- New user-facing strings go through `t()` into all 25 packs, pt-BR included; no em dashes.
- The Safari 15.5 bundle guard holds (no syntax or API newer than it; same as the rest of
  `api/coach/core/`, which the app bundles).
- Training logic gets a unit test beside the code (`api/coach/core/*.test.js` is run by
  `cd api && npm test`; the app-side wiring gets a vitest beside it in `frontend/src/lib`).
- Exercise media: not touched.

## 5. The design

### 5.1 Inputs

`generatePlan(input, pool)`:

```
input = {
  goal:       'general' | 'muscle' | 'strength' | 'fatloss'   // mobility never reaches it, 5.8
  days:       2..5                                             // after MAX_DAYS capping, as today
  minutes:    20 | 30 | 45 | 60                                // any positive number accepted
  kit:        string[]         // equipment values available (eqAvailable vocabulary)
  machines:   string[] | null  // machine kinds, as eqAvailable takes them
  level:      'beginner' | 'intermediate'                      // levelFor(experience)
  caution:    boolean          // any limitation ticked
  targets:    { [muscle]: [low, high] } | null                 // S.muscleTargets, else defaults
}
pool = the generated data of 5.7
```

The quiz bucket maps to `kit` in the app wiring, not in the engine. **[my call]** Gym: the active
equipment profile's list when one exists, else every equipment value. Away buckets: the kit their
starter plan is written for (dumbbells: dumbbell, body weight, bench; bands: band, body weight;
none: body weight; hotel: dumbbell, body weight). The builder confirms each list against the
exercises the four away starter plans use and writes the test that pins it.

### 5.2 Split by days

| days | sessions |
|---|---|
| 2 | full body A, full body B |
| 3 | full body A, B, C |
| 4 | upper, lower, upper, lower |
| 5 | upper, lower, push, pull, legs |

Weekdays as today (`WEEKDAYS`). Each session type covers a fixed set of patterns:

- full body: one lower-body compound that rotates, one push, one pull, core. A: squat,
  push-h, pull-v. B: hinge, push-v, pull-h. C: lunge, push-h, pull-h. Two days use A and B.
  Four slots plus core per session; the frequency step (5.4) adds what the rotation misses.
- upper: push-h, push-v, pull-h, pull-v. lower: squat, hinge, lunge, core.
- push: push-h, push-v. pull: pull-h, pull-v. legs: squat, hinge, lunge.

**Pattern fallback [my call].** A slot whose pattern has no exercise in the filtered pool takes
the nearest one instead: pull-v to pull-h, push-v to push-h, lunge to squat, squat to lunge,
hinge has none. Only when the fallback is empty too does the slot stay empty (5.5).

### 5.3 Step 1: compounds

For each session, one exercise per covered pattern (the pick rule is 5.5), in the order listed,
each at the goal's starting set count (5.6). If the session is over `minutes + 2`, shrink in this
order until it fits: lower every exercise's sets by one, down to 2; drop the core slot; drop the
last compound, never below `MIN_EXERCISES` (3). If it still does not fit (only possible at 20
minutes with long rests), it stays as it is: the same rule today's planner follows, where 182 of
960 non-mobility answers already run over. **[my call]**

### 5.4 Step 2: frequency, then fill

Credit: an exercise's sets credit each muscle by `musclesOf` weight (primary 1, secondary 0.4,
generic shoulder split as `GENERIC`). Every generated working set is a hard set (no warm-ups are
generated). A muscle counts as **trained on a day** when it gets at least 1.0 credit that day, so
three sets of rows (3 x 0.4) count for the biceps, one set does not. **[my call]**

1. **Frequency.** With two or more days, every muscle must be trained on at least two days. A
   muscle short of that gets an exercise for it (5.5, muscle slot) at 2 sets on the session, among
   the days it is missing from, with the most minutes left, if it fits within `minutes + 2`. If no
   such session has the minutes, the muscle stays on one day (or none) and the plan says so.
2. **Fill toward the floors, evenly.** Repeat until nothing fits: take the muscle with the lowest
   `credit / low` (ties: `DEFAULT_TARGETS` key order) among those still under their low floor.
   Add one set to an exercise already in the plan that has it as primary, on the session with the
   most minutes left, if that exercise is under the set cap (5.6); else add a new exercise for it
   (5.5) at 2 sets. A step that would push a session past `minutes + 2` is skipped for that
   session; when no session can take it, that muscle is closed. Serving the lowest ratio first
   is what scales every floor by the same share when the minutes run out (decision 3); no share
   is computed up front.
3. **Fill the rest of the time.** When every muscle is at its low floor or closed and minutes are
   left, keep going the same way toward the middle of each range, `(low + high) / 2`, by the
   ratio `credit / middle`. Never past the high end. **[my call]**: today's plans fill the session,
   and a user who gave 60 minutes expects 60 minutes of work.

`share` (reported, 5.9) = the lowest `min(1, credit / low)` over the 13 muscles after filling.

All loops have a fixed order, so the result is deterministic.

### 5.5 Choosing an exercise

The pool (5.7), filtered:
- equipment available (`eqAvailable(kit, ex, machines)` semantics, accessories included);
- level: advanced exercises are never picked; beginner and intermediate both are, whatever the
  experience answer, because today's plans already give new lifters the barbell basics
  (squat 0043, bench 0025, deadlift 0085 are intermediate). With `caution`, beginner only.
  **[my call]**
- not already in that session.

Ranked, first key first **[my call]**:
1. In the starter plan today's planner would pick for the same equipment bucket (the hand-picked
   choices, so a gym user keeps the squat, bench, row and pulldown), then in any starter plan.
2. Tier: form-guided, then v1.3 classic.
3. Not yet used on another day for the same slot (so A and B differ).
4. Credit to the slot's muscle: a muscle slot's own muscle; a pattern slot's lead muscle (squat
   quadriceps, lunge quadriceps, hinge hamstring, push-h chest, push-v front-delts, pull-h
   upper-back, pull-v lats, core abs). Highest first.
5. Lowest id.

A pattern slot takes the first exercise with that `pattern`. A muscle slot takes the first
`isolation` exercise with that muscle as primary, else the first compound with it as primary.

If nothing survives for a slot, even after the pattern fallback, the slot is left empty and the
code `no-exercise:<pattern or muscle>` is added (5.9).

### 5.6 Dose

Reps, rest and starting sets follow today's `doseFor`, unchanged: `GENTLE_DOSE` with caution,
else `BEGINNER_DOSE[goal]` for beginners, else the trained values (strength 4×6 rest 150, fatloss
3×12 rest 60, otherwise 3×10 rest 90 **[my call]**, which is what the written intermediate plans
mostly use). The dose's sets are the starting count for a pattern slot; added exercises start at
2; sets drop to 2 when a session must shrink (5.3), never lower, except in the single-set run of
section 9. Set cap per exercise per
session: 5 (strength 6). Timed holds (core) keep their seconds as today (`isTimed`).

### 5.7 Data: a generated pool

The api cannot import the frontend and `musclesOf` lives in the frontend, so the build computes the
pool once. `scripts/build-coach-assets.mjs` writes `api/coach/core/plan-pool-data.js`:

```
export const POOL = [ { id, tier, level, pattern, eq, acc, mk, mu: { muscle: weight } }, ... ]
```

- Members: every exercise with a form guide (tier 0) or in the v1.3 list (tier 1), that is a live
  exercise (`isExercise`), not retired, and has both `level` and `pattern` (O6). Drawings are left
  out.
- `eq`, `acc`, `mk`: what `eqAvailable` and `machineKindOf` read, so the engine can run the same
  test without the frontend. `mu`: `musclesOf` weights restricted to the 13 target muscles, rounded
  to 0.1.
- Sorted by tier then id. `--check` fails when the file is stale, like the other coach assets.

The engine's equipment test is a copy of `eqAvailable` reduced to these fields, with a parity test
that runs both over every pool entry and every bucket's kit **[my call]**. That is one more pair of
"code that exists twice", listed in CLAUDE.md with the others.

### 5.8 Goals that do not use it

- **mobility** stays on today's path (starter plan with the mobility dose): it is not about muscle
  floors.
- **Strength, 60 minutes, 3 days or fewer, no limitation** today gets 5×5. **[my call]** It keeps
  5×5: a strength programme with fixed lifts is the point of that answer, and the starter
  programmes build on it. The generator handles the other strength answers.
- Everything else goes to the generator; the run-time selection in section 8 decides, per answer,
  whether its plan or today's is shown.

### 5.9 Output

The engine returns a neutral plan:

```
{
  sessions: [ { key: 'A' | 'upper-1' | ..., kind: 'full'|'upper'|'lower'|'push'|'pull'|'legs',
                day: 1..6, items: [ { id, sets, reps, mode?: 'time', seconds?, why } ] } ],
  dose: { sets, reps, rest },
  minutes: longest session estimate,
  coverage: { [muscle]: { sets, days, low, goal } },
  share,                                   // 1 when every floor fits
  short: [ { muscle, sets, low } ],        // under the low floor, in DEFAULT_TARGETS order
  extra: { minutes, days } | null,         // what would close the gap, see below
  why: [ codes ]
}
```

`extra`: the smallest session length in the quiz's steps (30, 45, 60) and, separately, the
smallest day count up to the experience cap, at which `share` reaches 1; either is null when no
step reaches it, `extra` is null when both are.
Computed by re-running the engine, which is cheap at this size.

Codes (new, each with a `t()` line in Onboarding's `WHY_COPY`, all 25 packs): `gen-split-<kind>`,
`gen-floors-met`, `gen-floors-scaled` (with the short list and `extra`), `gen-twice-weekly`,
`gen-single-sets`, `no-exercise:*`. The existing codes `days-capped`, `caution`, `equipment` keep their meaning.

### 5.10 Adapters

- **Find my plan.** `planFor` keeps its signature and return shape. For answers the generator
  serves, it converts the neutral plan to the starter catalogue shape (`[key, name, glyph, list]`
  routines, `[day, key]` schedule) so `buildPlanFrom` and the screen work unchanged. `planId`
  becomes `'generated'`; `starterPlanName('generated')` gets a name per split ("Full body",
  "Upper/lower", "Upper/lower and push/pull/legs"). Session names come from the split.
- **Coach and MCP.** `toCoachPlan(neutral, meta)` returns the `create.md` shape
  (`coach_contract: 1, opengym_plan: 1`, `week`, `routines[].ex[]` with `id, sets, mode, reps,
  why`), and must pass `validatePlan`.
- **MCP input (phase 3) [my call].** A read tool `draft_plan` takes the quiz's own fields (goal of
  the four, days 2 to 5, minutes, equipment bucket, experience, a caution flag) and uses the
  user's stored `muscleTargets` and, for the gym bucket, the active equipment profile. Out-of-range
  values are refused with the allowed range, not clamped. It returns the Coach shape; saving goes
  through the existing `create_programme`/`create_routine` flow, dry run first.
- **Coach input (phase 4).** The Coach profile's goal is free text and its days run 1 to 7 with
  preferred weekdays, which the engine does not take. Phase 4 starts with a short addendum to
  this design that maps the profile onto the engine's input (or leaves the draft out when it does
  not map). The engine does not change for it. The Coach's prompt and contract keep their shape;
  the draft is passed as context in the create job, to explain or adjust.

### 5.11 Weights

The generator sets no weights. **[my call]** The spec says "loads from the existing e1RM"; this
design leaves that out of the engine: Find my plan runs before there is any history, and the app
already starts a new exercise from its first logged set. If wanted later, an adapter can fill a
weight from history at or below the best set actually lifted, never above.

## 6. Limitations and safety

Unchanged behaviour: any limitation gives the gentle dose and the `caution` code; pregnancy and
"a clinician told me" give `askFirst`. Added: with caution only beginner-level exercises are
picked. No joint-specific rules (no "knees, so no lunges"): that would be medical advice the app
does not give. **[my call]**

## 7. Phasing

1. Engine, pool asset and tests. No UI change. Ships dark.
2. Find my plan switch, with the run-time selection of section 8. Copy in all packs.
3. MCP `draft_plan` read tool, with its `mcp/` test.
4. Coach: the draft passed into the create job.

Each phase is its own draft PR.

## 8. The gate and the tests

**Selection per answer, at run time [my call].** `planFor` builds both the generated plan and
today's starter plan and shows the generated one only when, for those answers:

1. no session is longer than `minutes + 2`, or longer than today's plan's longest session where
   today's also runs over;
2. every exercise passes the kit test and the level rule, and there is no `no-exercise` code;
3. its shortfall below the low floors (sum over muscles of `max(0, low - credit)`) is smaller than
   today's plan's, and it leaves no more muscles untrained (0 credit) than today's.

Otherwise the screen shows today's plan, exactly as now. This is decision 1's "only once it holds
up", applied to each answer instead of to a whole bucket: a bucket the generator cannot serve,
such as no kit without anything for the side delts, simply keeps its starter plan. Both plans are
cheap to build.

Tests, over `everyAnswer()` and over each answer again with a limitation ticked (caution):
- deterministic: two runs deep-equal;
- the run-time checks above hold whenever the generated plan is chosen;
- the Coach adapter's output passes `validatePlan` for every answer;
- a coverage report, printed by the test and pinned as a snapshot: how many answers per bucket
  the generator serves, and the average shortfall before and after. Phase 2 does not ship unless
  the gym bucket is served for most answers; the PR states the numbers.

Plus unit tests on the steps: shrinking order, the frequency rule and the 1.0 credit day, the
even fill (two muscles with the same floors end within one set of each other), the middle-of-range
fill, tie-breaking, the pattern fallback, the `extra` calculation, personal targets honoured, and
a snapshot of three named answers so a reviewer can read real plans.

## 9. Single sets at the shortest answers (decided)

The user chose single sets over leaving muscles out. The engine runs once with a set floor of 2
(as above). If that leaves any of the 13 muscles at 0 credit, it runs again with a set floor of 1:
sessions may shrink to 1 set per exercise (5.3), and exercises added by the frequency and fill
steps start at 1 set (5.4). It keeps the second run only if it leaves fewer muscles at 0 credit;
on a tie, the first. The plan's `why` gets `gen-single-sets` when the second run is kept. A test
pins that 20 minutes, 2 days, gym, goal muscle leaves no muscle at 0.

## 10. Left to the builder

- Exact file split inside `api/coach/core/` (one engine file plus the generated pool is the
  intent).
- Glyphs and the per-session display names, in the starter plans' style.
- How the shortfall line reads on screen, within: plain words, names the muscles, says the extra
  minutes or days.
- Whether `extra` re-runs the engine or computes it more cleverly, as long as it is exact.
