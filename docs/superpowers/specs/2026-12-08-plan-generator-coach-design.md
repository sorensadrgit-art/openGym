# Plan generator in the Coach (O7 phase 4): design addendum

Addendum to [2026-12-08-plan-generator-design.md](2026-12-08-plan-generator-design.md) §5.10
("Coach input (phase 4)") and §7 step 4. The engine (`api/coach/core/plan-generator.js`) does not
change. Marks: **[decided]** is the user's call, **[my call]** is mine and open to correction.

## 1. Why

The Coach designs a new plan from its intake answers with nothing but a language model. The
generator was built because hand-made plans leave muscles out (spec §1: the starter plans left on
average 8.9 of 13 muscles under their weekly floor). The user's decision in spec §2.1 was that the
Coach gets the same engine. So when the Coach builds a plan, it first gets the generator's draft
from the same answers, and its job becomes adjusting a plan that already covers every muscle,
instead of designing one from scratch.

## 2. Goals, non-goals, anti-goals

Goals:
- Every Coach `create` job whose intake maps onto the engine carries a `draft`: the generator's plan
  in the Coach's own `create.md` shape, plus plain notes on where it falls short of what the person
  asked.
- The Coach starts from the draft, keeps its muscle coverage, and changes it where the person's free
  text (likes, dislikes, limitations, notes), history or chat asks for it.
- The draft is built in `payload.build`, which builds every Coach job. Since ADR 0016 the Coach
  runs only on the api server (`api/coach/jobs.js`); the app imports `payload.js` in tests only.

Non-goals:
- No change to the engine, the intake screen, the Coach's output contract (`coach_contract` stays 1)
  or the validator's rules.
- No check that the Coach's answer kept the draft's coverage (a possible later phase).
- No draft for `review`, `ask`, `debrief`, `adapt`, or a `refine` of an existing proposal.
- No weights in the draft (spec §5.11).

Anti-goals:
- The draft never overrides what the person asked for: their day count wins (create.md's rule), and
  their limitations, dislikes and equipment still bind the Coach.
- No model call, network call or dependency added.

## 3. Approaches

What happens when the intake goes past what the engine builds (the engine: four goals, 2 to 5 days,
20/30/45/60 minutes, at most 3 days for a new lifter and 4 for a returning one):

- A. No draft for those people. Simplest; but "new lifter, 5 days" and 90-minute sessions are common,
  so many would get nothing.
- **B. The nearest draft, plus a note on the gap. [decided]** The draft is built at the nearest
  answers the engine takes, and a note tells the Coach what to add (days, minutes). Where nothing is
  near (the endurance goal, one day a week, under 20 minutes), no draft.
- C. The engine's caps win: the Coach holds a new lifter to 3 days. Rejected: it overrides what the
  person asked and the Coach's own rule.

Where the code runs [my call]: in `payload.build` (`api/coach/core/payload.js`), beside the rest of
what the Coach is sent. Rejected: having the client send it (the server builds the payload from the
synced state; a client-sent plan is one more thing to bound and distrust).

## 4. The mapping

`draftForCoach(S, coachProfile)` returns `{ plan, covers, gaps, short }` or `null`. Its input is the
cleaned profile *after* `payload.build`'s own equipment fallbacks (empty equipment gets the active
equipment profile's; the no-dumbbells switch removes dumbbells), so the draft sees the same kit the
Coach is told about.

| Coach intake | Engine input | No draft when |
|---|---|---|
| goal `strength`, `muscle`, `general`, `fatloss` | same goal | `endurance`, or any other word |
| experience `new` / `returning` / `regular` | `never` / `some` / `regular` | any other word |
| `daysPerWeek` 2 to 7 | `min(days, 5)`, then the engine's cap by experience (3/4/5) | 1 day |
| `sessionMin` | the largest of 20/30/45/60 that is not over it | under 20 |
| `equipment` (list) | the gym bucket with this list as `kit`, plus accessories (below); `machines` from the active gym (`gymMachines`) | never (an empty list is the whole library, as the Coach treats it today) |
| `limitations` (free text) | `caution: true` when non-empty after trimming | never |
| `S.muscleTargets` | `targets`, read the way Settings reads them (`targetOf`) | never |

- Accessories [my call]. The Coach's equipment chips are catalogue `eq` values and never hold the
  bench, adjustable bench or pull-up bar, but the engine's `kitFits` needs them (without them the
  barbell bench press and every pull-up drop out). With an active equipment profile, its accessories
  join the kit, as its machines do. Without one, all three join: the Coach's library and validator do
  not check accessories today, so this keeps the draft to what the Coach may already propose.
- No dumbbells [my call]. The switch removes dumbbells from the kit in every case, including an empty
  list read as the whole library.
- 5x5 is never handed out; those answers get the full-body plan and dose, as in MCP `draft_plan`
  (`draftInputFor`'s rule).
- No draft either for a refine without a previous plan whose text asks for body weight only
  (`asksForBodyweightOnly`): the library slice and the validator then hold the Coach to body-weight
  exercises, which a draft from the profile's kit would break. [my call]
- `likes`, `dislikes`, `notes`, history and chat are not engine inputs. They stay the Coach's to act
  on.

### 4.1 Gaps (English, for the model)

- Days: when the draft has fewer days than asked: "They asked for N days; the draft has M
  (openGym holds a new lifter to 3 days / a returning lifter to 4 / plans at most 5). Add N − M
  days." Which reason is named follows the cause.
- Minutes: when the draft's step is under what was asked: "The draft is built for S minutes a
  session; they have T. Use the extra time where it helps most, or leave it." When a session
  runs more than 2 minutes over T instead (the engine keeps a floor of exercises and sets, and
  the draft is fitted with the person's own rest timers, between sets and into the next exercise,
  since a Coach plan carries no rest; no rest is counted after the final set, where the workout
  starts no timer):
  "These sessions run over their T minutes: r1 about R1, r2 about R2. Trim them to fit: fewer
  sets, or supersets.", naming only the sessions that run over. [added after review]
- Short muscles: the engine's `short` muscles with their weekly sets, and the under-one-set note.
  The range they fall short of is left out [my call]: personal weekly targets are not among the data
  the Coach consent sheet lists, and the Coach does not need the number to know a muscle is short.
- Caution: "A gentler plan because they listed limitations; their limitations text still applies."

### 4.2 Weekdays [my call]

The engine places sessions on its own weekdays. When `preferredDays` holds at least as many days as
the draft has sessions, the sessions move, in order, onto that many preferred days spread across the
week. When it holds fewer, the preferred days are used first and the rest keep the engine's days that
do not clash. With no preferred days, the engine's days stand. The draft's `week` is rebuilt to match.

## 5. What the Coach is told

`payload.draft` (create only, also the "refine with nothing to refine" case that payload.build
already treats as a fresh plan):

```
draft: {
  plan:   <toCoachPlan output: week, routines[] with ex[] id, sets, mode, reps|sec, why>,
  covers: { days: M, minutes: S },
  gaps:   [ "<sentence>", ... ],
  short:  [ { muscle, weekly_sets } ]
}
```

`create.md` gets one new section (the constraints and output stay as they are):

> If `draft` is present, openGym's own plan rules built it from these same answers so that every
> main muscle gets weekly sets, trained on two days where there are two. Start from it. Keep its
> muscle coverage. Change it where their limitations, dislikes, likes, notes, history or the
> conversation ask, and fill each gap in `draft.gaps`. You may swap an exercise for one that trains
> the same muscles and that they already train or prefer. Say in `summary` what you changed from the
> draft and why. The constraints above still win over the draft.

`basedOn` keeps its meaning. `toCoachPlan` already returns `basedOn: 'no history yet'`; the Coach
writes its own.

## 6. Code placement [my call]

- `api/coach/core/plan-input.js` (new): the pure pieces of `frontend/src/lib/planner.js`'s input
  building (`MAX_DAYS`, `planIdFor`, the doses, `TRAINED_DEFAULT`, `buildInput`, `levelFor`) and the
  Settings way of reading a muscle range (`targetOf` with its legacy keys and `DEFAULT_TARGETS`).
  `planner.js` and `muscle-targets.js` import them back and keep exporting what they export today.
  One copy, the same pattern as the starter plans.
- `api/coach/core/coach-draft.js` (new): `draftForCoach`, the gaps and the weekday move.
- `payload.js`: calls it for `create`, and adds the draft's exercise ids to the library slice's
  `keep`, ahead of its size limit, so the validator sees them as offered (`pipeline.js` builds
  `offered` from `payload.library`). Offered ids skip the validator's equipment, no-dumbbells and
  machine checks (`validate.js` `offEquipment`), so the draft has to honour those itself: a test
  below checks it.
- The engine runs on the whole `POOL`, as MCP `draft_plan` does.
- `create.md` and the generated coach assets (`scripts/build-coach-assets.mjs`).

## 7. Tests

Beside the code (`cd api && npm test`), plus `node scripts/build-coach-assets.mjs --check`:
- The mapping table, row by row, including every "no draft" case.
- A grid of intakes (4 goals × 3 experiences × days 1 to 7 × minutes 10, 20, 40, 45, 60, 90 ×
  a few equipment lists, with and without an equipment profile and the no-dumbbells switch ×
  limitations empty or not): each gives `null` or a draft whose `plan` passes `validatePlan` with the
  context `pipeline.js` would build, with `daysPerWeek` set to `covers.days` (the validator requires
  exactly that many training days, and a capped draft has fewer than asked), ids in the library slice.
- Every draft id would also pass the validator's equipment, no-dumbbells and machine checks if it
  were not offered.
- Gaps: a new lifter asking 5 days gets the 3-day cap note; 90 minutes gets the 60-minute note.
- Weekdays: the three cases of §4.2.
- `payload.build` puts `draft` on `create` only; `review`, `ask`, `debrief`, `adapt`, a refine
  with a previous plan and a body-weight-only refine get none; the app's planner tests still pass unchanged after the move.

## 8. Left to the builder

- Function names inside the new files, and how the gap sentences are worded beyond §4.1.
- How the weekday spread in §4.2 picks among preferred days, as long as sessions keep their order.
- Whether `muscle-targets.js` re-exports the moved names or imports and re-exports them.
