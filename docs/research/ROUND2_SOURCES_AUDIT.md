# Round 2 sources audit (stages 1 and 2)

Date: 2026-12-08. openGym `main` at `201a02ee2` (the merge of #236), with O8 and O9 from PR #237
counted as built. Round 1 ([OPEN_SOURCE_REPOSITORY_AUDIT.md](OPEN_SOURCE_REPOSITORY_AUDIT.md),
[FEATURE_OPPORTUNITY_RANKING.md](FEATURE_OPPORTUNITY_RANKING.md)) scored O1 to O14; all fourteen
are built. This round looks at two sources round 1 did not use: the upstream backlog in
`ROADMAP.md`, and six more open-source projects. The scores are in
[ROUND2_OPPORTUNITY_RANKING.md](ROUND2_OPPORTUNITY_RANKING.md).

## How this was done

- Same rules as round 1. Each repository was cloned shallow and read-only into a scratch folder
  outside the workspace (blobs up to 300 KB), and deleted afterwards. Nothing was installed,
  built or run. Images, GIFs, videos and 3D models were not opened and were not given to any AI
  tool.
- "Verified" means the code (or the project's own docs, where said) at the cited commit was read.
  "Claimed" means only a README or feature list says so.
- Every "openGym lacks this" below was checked by searching openGym's code. Three candidates the
  first pass reported as gaps turned out to be built already and are listed under "Already in
  openGym".
- Strategies as in round 1: **A** reuse as is, **B** selective port with attribution, **C**
  independent implementation of a published idea, **D** external service, **E** reject. The
  brief bans copying whole applications and GPL code; AGPL code is compatible with openGym's
  licence, but this round treats it as ideas only (C), the same as round 1.

## Part 1: the upstream backlog

`ROADMAP.md` ("v1.4.6 candidates" and "After v1.4.6") lists 21 items. Each was checked against
the code; the issue texts upstream were not read, so a status says what the code does, not
whether the issue is satisfied.

| Item | Status | Evidence | What is missing |
|---|---|---|---|
| Weigh-ins on the right day (#682) | Built | `lib/format.js`, `lib/weigh-ins.js`, `lib/assistant-write.js` date by the local day | Nothing seen in code |
| Warm-up generator (#156) | Built | `lib/warmup-ramp.js`, `components/WarmupConfig.jsx` | Off by default; no general or cardio warm-up |
| Editable supersets (#292, #293) | Built | `lib/superset-meta.js`, A1/A2 labels in `views/RoutineEdit.jsx` | Nothing seen in code |
| Merge exercises (#656) | Built | `lib/exercise-merge.js` (`mergeExercise`, `undoMerge`, `applyExerciseMerges`) | `ROADMAP.md` still lists it |
| Account recovery (#584) | Built | `api/recover.js`, `components/LostAccess.jsx` | `ROADMAP.md` still lists it |
| Top three mistakes per exercise | Partial | `content/exercise-guides.js`: 57 guides, starter-plan exercises only | The other catalogue and custom exercises |
| Distance progression and yards | Partial | Carries are planned in metres (`lib/progression.js`); `lib/history.js` says they have "no progression of its own yet"; yards only for swim goals | Distance steps; yards for carries and sleds |
| Rep ranges and AMRAP (#154) | Partial | `lib/rep-range.js`; AMRAP only as Greyskull's last set, the last-set-to-failure flag and AMRAP circuits | A general "5+" set inside straight sets |
| Custom and built-in on equal terms (#199) | Partial | Custom exercises have muscles, kit, media, aliases, a stack | Never offered as substitutes (`lib/exercise-substitutes.js`), dropped from shared plans (`lib/plan-share.js`) and routine links (`lib/routine-link.js`), no guide |
| Session phases (#57) | Partial | The only set phase is `warmup`; mobility and cool-down exist as Learn sessions | Mobility and cool-down blocks in a routine |
| Per-stack cable weights (#671) | Partial | A machine stack per exercise and gym (`lib/dumbbells.js`, `lib/gym-inventory.js`) | One named stack shared by several exercises |
| Skins (#129) | Partial | Accent colours, two looks, seasonal themes | Anything beyond that |
| Workout display modes (#533) | Partial | Cards, List, Compact and Focus; redesign steps 3 and 4 in tests | Unclear from the code |
| Friends on the same server | Partial | Shared library (`views/Community.jsx`), trainer sharing | Friendship between two ordinary profiles |
| Routine variants (#1022) | Missing | `lib/rotation.js` repeats routines; no variant field | All of it |
| Markers in exercise videos (#1015) | Missing | `lib/youtube.js` keeps only the video id, so a start time is dropped | A start time or markers |
| Remote-User header (#522) | Missing | `docs/SELF_HOSTING.md` excludes `/api/` from forward-auth; OIDC exists | Trusting a proxy's user header |
| Exercise goals | Missing | Only `S.targetW` and weekly cardio goals | A target per exercise |
| Favourite lifts on Home | Missing | `S.favEx` is a picker shortlist; no Home card | A Home card |
| Navidrome (#291) | Missing | No music integration | All of it |
| Database storage (#191) | Missing | `state-<uid>.json` per user | All of it; a compatibility break by design |

## Part 2: six more projects

| Repository | Commit (date) | Licence | Stack | What is worth taking | Strategy |
|---|---|---|---|---|---|
| LiamMorrow/LiftLog | `2689afe` (2026-12-01) | AGPL-3.0 | Expo / React Native; .NET backend | Choosing which session edits go back into the plan; set-scoped progression rules with a preview | C |
| astashov/liftosaur | `1acd5e8` (2026-12-08) | AGPL-3.0 | TypeScript, React | Load from a reps-and-RPE target; sum-of-reps rule; set-scheme stages (GZCLP style) | C |
| Snouzy/workout-cool | `d52f9f6` (2026-11-02) | MIT (code only) | Next.js, Prisma | Calorie maths at most; its exercise data has no licence | E (C for textbook formulas) |
| wayneschuller/strengthjourneys | `4b09ac2` (2026-12-08) | AGPL-3.0-or-later | Next.js, React | Top-N rank of a set; anniversaries; consistency grades; missed attempts | C |
| openpowerlifting/openlifter (GitLab) | `1e45ab2` (2025-08-24) | AGPL-3.0-or-later | React, TypeScript | Bench-only and equipped IPF GL, Wilks 2020, age factors below 40 | C; constants from the federations' own publications |
| oliexdev/openScale | `1447a5d` (2026-12-07) | GPL-3.0 (or later, per file headers) | Android, Kotlin | Trend smoothing split at gaps; dated goals; measurement insights; BMR and TDEE | C |

### LiftLog

- **Keep session edits in the plan** (Verified: `app/src/models/blueprint-diff.ts`,
  `components/session-summary/session-diff-view.tsx`). At finish it lists every change against
  the plan (exercises added, removed or reordered, sets, rest, notes) with a checkbox each.
  openGym offers this only for exercises added mid-session and for warm-ups
  (`lib/session-routines.js` `addedInSession`).
- **Progression rules you can see run** (Verified: `blueprint-models/index.ts`,
  `docs/Progression.md`). Rules apply in order, one per session; a rule can move only the lowest
  sets; an example screen plays four sessions of the user's own exercise under the rules.
  openGym's `ProgressionLab` compares a pasted Liftoscript rule with the linear rule only.
- **Friends feed** (Verified in `docs/FeedProcess.md`; feed code not read): mutual friendship from
  a link, workouts end-to-end encrypted and signed, a live "training now" view. Large and
  privacy-heavy; taken to the owner as a decision, not scored.

### Liftosaur

- **Load from a reps-and-RPE target** (Verified: `src/models/weight.ts` `Weight_rpeMultiplier`).
  `3x12 @8` becomes a percentage of 1RM. openGym already holds the same kind of table, an RIR
  %1RM map on the RTS scale (`lib/onerm.js` `RIR_PCT`), but uses it only to estimate a 1RM from a
  logged set; `lib/programmes.js` leaves the weight of an RPE target to the policy.
- **Sum-of-reps rule** (Verified: `pages/planner/models/plannerProgramExercise.ts`): add weight
  once the sets add up to a total (`sum(30, 5lb)`). Not one of openGym's 11 `POLICIES`.
- **Set-scheme stages** (Verified: `setVariationIndex`): `5x3 / 6x2 / 10x1`, a failed session
  moves to the next scheme. openGym has no such policy (`gzcl` appears only in an import test).
- Not taken: in-workout rules (openGym adapts mid-workout through the Coach), custom dashboards
  (behaviour Claimed only, and large), per-exercise script state.
- openGym already holds attributed exercise data read from Liftosaur
  (`lib/liftosaur-exercises.js`, AGPL-3.0, commit `1931c20`); nothing in this round adds to it.

### workout.cool

- **Exercise data: do not use.** The repository ships 19 sample rows with YouTube links, and a
  prompt that asks a language model to invent exercises. No licence or attribution for the text
  or videos was found. The MIT licence covers the code only.
- Calorie maths (Verified: `calorie-calculator.utils.ts`): Mifflin-St Jeor BMR and activity
  multipliers. Textbook formulas; covered under openScale below.
- Rejected: a server-wide leaderboard (privacy), ads, premium programmes.

### Strength Journeys

- **Top-N rank of a set** (Verified: `src/lib/pr-ranking.js`): "Lifetime #3", "12-month #7"
  against the top 20. openGym's `lib/set-records.js` knows four record kinds, each record or not.
- **Anniversaries** (Verified: `src/lib/home-dashboard/story-of-the-day.js`): a PR anniversary,
  the day training started, a plate milestone in reach; looks back 7 days so a lifter training
  twice a week still sees it. openGym has none.
- **Consistency grades** (Verified: `src/lib/consistency.js`): a grade per window against one
  stated target. openGym has streaks.
- **Missed attempts** (Verified: `src/lib/missed-sets.js`): a set logged with 0 reps is a miss,
  kept out of 1RM, records and progression. openGym has no explicit missed state.
- **Third-party data, rejected:** its strength standards (`src/lib/lifting-standards-kg.js`,
  "based on the research of Professor Lon Kilgore") and its modelled percentiles.

### OpenLifter

- **The rest of IPF GL** (Verified: `src/logic/coefficients/goodlift.ts`): bench-only and
  equipped coefficient sets. openGym's `ipfGl` (`lib/calculators.js`) is raw three-lift only, and
  says so.
- **Wilks 2020** (Verified: `wilks2020.ts`) and **Foster-McCulloch age factors from 5 to 90**
  (Verified: `foster-mcculloch.ts`). openGym has Wilks 1994 and McCulloch factors from 40.
- These numbers are published by the federations. They should be taken from those publications
  and checked against known values in a test, not copied from the AGPL files.

### openScale

- **Trend smoothing** (Verified: `core/usecase/MeasurementSmoothingUseCases.kt`): moving average
  or exponential smoothing, with the series split where readings stop for a long gap. openGym has
  a 21-day least-squares rate (`lib/bodyweight.js`) but no smoothed line.
- **Dated goals** (Verified: `core/usecase/UserGoalsUseCases.kt`): a value, an optional date,
  progress, days left. Neither openScale nor Strength Journeys projects the date the trend will
  reach the goal; openGym could, from its existing rate.
- **Insights** (Verified: `MeasurementInsightsUseCase.kt`): weekday pattern (at least 5 readings
  per weekday), anomalies by rolling z-score, recomposition from fat and muscle trends.
- **Derived values** (Verified: `DerivedValuesCalculator.kt`): BMR (Mifflin-St Jeor,
  Katch-McArdle), TDEE multipliers, waist-to-hip and waist-to-height. Textbook formulas.
- Out: Bluetooth scales (Claimed; a device feature the owner removed).

## Already in openGym

Reported as gaps by a first pass, found built on a check of the code:

- A rep-record table with what the 1RM says is possible at each rep count
  (`lib/set-records.js` `repRecordTable`), the core of Strength Journeys' "strength potential".
- A deload after repeated failed sessions (`lib/progression.js` `DELOAD_AFTER`), Liftosaur's
  "drop after N failures".
- An RPE-scale %1RM table (`lib/onerm.js`), used for estimates only (see Liftosaur above).

## For the owner

- `lib/strength-level.js` says its thresholds are "rounded from the widely published Strength
  Level tables (strengthlevel.com)". That is third-party data of the kind this audit rejects
  elsewhere. Whether to keep, re-source or replace it is a decision (D8 in the roadmap).
- `ROADMAP.md` (upstream's file) still lists merge exercises (#656) and account recovery (#584),
  both built. Left as is, to keep merges from upstream easy.
