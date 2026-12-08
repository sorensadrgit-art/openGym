# Round 2 opportunity ranking (stage 3)

Date: 2026-12-08. openGym `main` at `201a02ee2`. Inputs: [ROUND2_SOURCES_AUDIT.md](ROUND2_SOURCES_AUDIT.md)
(the upstream backlog and six more projects). Candidates are numbered N1 to N22 so they do not
clash with round 1's O1 to O14, which are all built.

## Method

The same seven weighted criteria as round 1 ([FEATURE_OPPORTUNITY_RANKING.md](FEATURE_OPPORTUNITY_RANKING.md)):
user value 25, differentiation 15, architecture fit 15, feasibility 15, maintenance 10,
licensing 10, performance 10. Each is scored 1 to 5; the total is the sum of weight × score / 5,
out of 100. The scores are engineering judgement from the evidence, not user research.

## Candidates removed before scoring

| Candidate | Why it is out |
|---|---|
| Rep-range "strength potential" (Strength Journeys) | Built: `lib/set-records.js` `repRecordTable` shows the best and the possible weight per rep count |
| Drop the weight after N failed sessions (Liftosaur) | Built: `DELOAD_AFTER` in `lib/progression.js` |
| Merge exercises (#656), account recovery (#584), supersets (#292, #293), warm-up generator (#156), weigh-in day (#682) | Built (audit, part 1) |
| Friends feed (LiftLog), friends on one server | Large, and a privacy and cryptography design of its own: owner decision D9 |
| Remote-User header sign-in (#522) | An authentication change: owner decision D11 |
| Database storage (#191) | The planned compatibility break; its own release by design |
| Server leaderboard (workout.cool) | Shows one user's activity to others: privacy |
| Custom dashboards, in-workout script rules (Liftosaur) | Large; behaviour only Claimed for dashboards; the Coach already adapts mid-workout |
| Strength standards and percentiles (Strength Journeys), workout.cool's exercises | Third-party data without a licence |
| Bluetooth scales (openScale), Navidrome (#291), skins (#129), display modes (#533) | Device feature the owner removed; no request in the code or docs beyond the roadmap line; unclear what is left |

## Scores

| # | Candidate | Source | Value | Diff. | Fit | Feas. | Maint. | Lic. | Perf. | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| N1 | Suggest a weight for a reps-and-RPE target | Liftosaur idea; openGym's own RTS table | 4 | 3 | 5 | 4 | 5 | 5 | 5 | **86** |
| N2 | Smoothed body-weight trend and the date it reaches the goal | openScale idea | 4 | 3 | 5 | 4 | 5 | 5 | 5 | **86** |
| N3 | Goals per exercise (a weight for reps, by a date) | Backlog | 4 | 3 | 4 | 4 | 5 | 5 | 5 | **83** |
| N4 | Top-N rank of a set ("best in 12 months, #3 ever") | Strength Journeys idea | 3 | 4 | 5 | 4 | 5 | 5 | 4 | **82** |
| N5 | Favourite lifts on Home | Backlog | 3 | 2 | 5 | 5 | 5 | 5 | 5 | **81** |
| N6 | Anniversaries ("a year ago today: first 100 kg squat") | Strength Journeys idea | 3 | 4 | 4 | 4 | 5 | 5 | 5 | **81** |
| N7 | A general AMRAP set ("5+") in straight sets | Backlog #154 | 4 | 2 | 4 | 4 | 5 | 5 | 5 | **80** |
| N8 | Choose which session edits go back into the routine | LiftLog idea | 4 | 4 | 3 | 3 | 4 | 5 | 5 | **78** |
| N9 | Sum-of-reps progression rule | Liftosaur idea | 2 | 3 | 5 | 4 | 5 | 5 | 5 | **76** |
| N10 | Preview a progression rule over the next sessions | LiftLog, Liftosaur ideas | 3 | 4 | 4 | 3 | 4 | 5 | 5 | **76** |
| N11 | A start time on exercise videos | Backlog #1015 | 2 | 2 | 5 | 5 | 5 | 5 | 5 | **76** |
| N12 | Consistency grades | Strength Journeys idea | 2 | 2 | 5 | 5 | 5 | 5 | 5 | **76** |
| N13 | Bench-only and equipped IPF GL, Wilks 2020, age factors below 40 | OpenLifter; federation constants | 2 | 2 | 5 | 5 | 5 | 4 | 5 | **74** |
| N14 | Set-scheme stages on failure (GZCLP style) | Liftosaur idea | 3 | 3 | 4 | 3 | 4 | 5 | 5 | **73** |
| N15 | Missed attempts kept out of 1RM, records and progression | Strength Journeys idea | 2 | 3 | 4 | 4 | 5 | 5 | 5 | **73** |
| N16 | BMR, daily energy, waist-to-hip and waist-to-height | openScale; textbook formulas | 3 | 1 | 4 | 5 | 4 | 5 | 5 | **73** |
| N17 | Weigh-in insights (weekday pattern, unusual readings) | openScale idea | 2 | 3 | 4 | 4 | 4 | 5 | 5 | **71** |
| N18 | Distance steps for carries and sleds; yards | Backlog | 2 | 3 | 4 | 3 | 4 | 5 | 5 | **68** |
| N19 | Mobility and cool-down blocks in a routine | Backlog #57 | 3 | 2 | 3 | 3 | 4 | 5 | 5 | **67** |
| N20 | Custom exercises as substitutes, in shared plans and links | Backlog #199 | 3 | 1 | 4 | 3 | 4 | 5 | 5 | **67** |
| N21 | Routine variants | Backlog #1022 | 3 | 3 | 2 | 2 | 3 | 5 | 5 | **62** |
| N22 | One named cable stack for several exercises | Backlog #671 | 2 | 2 | 3 | 3 | 4 | 5 | 5 | **62** |

## Why each score

- **N1.** Every RPE-based plan needs a starting weight; today the user guesses. The table already
  exists in `lib/onerm.js`; this reads it the other way, from the best estimated 1RM. Pure helper.
- **N2.** Most body-weight users look at the line weekly; a smoothed line and "at this rate, by
  14 March" answer the question they open the screen with. Built on `lib/bodyweight.js`'s rate.
- **N3.** A per-exercise target is a common request in trackers. Fit 4: it is new stored state,
  one more synced field (`lib/sync-merge.js` and `api/sync-stamps.js` change together).
- **N4.** A veteran rarely sets an all-time record; "best in 12 months" keeps the trophy honest
  and frequent. Read-only over history, beside `lib/set-records.js`. Performance 4: a ranking per
  ticked set needs a cached sorted list.
- **N5.** Small and visible: a Home card over `S.favEx` with each lift's best and trend.
- **N6.** Real moments from the user's own history; one pure helper and one Home line.
- **N7.** "5+" is how many published programmes write their last set. Differentiation 2: some
  apps do it, and openGym has the failure flag already.
- **N8.** The plan follows how the user actually trains. Fit and feasibility 3: it touches the
  finish flow and routine editing, both busy code.
- **N9, N14.** Rules from published programmes that openGym's 11 policies do not express. N14 is
  bigger: a stage index per exercise.
- **N10.** Shows a rule's next sessions before the user trains on it; reuses the policies'
  `next` functions on a copy of the history.
- **N11, N12, N13, N15.** Small, cheap and low value each. N13's licensing is 4 because the
  constants must be re-sourced from the federations, not taken from OpenLifter.
- **N16.** Textbook formulas, but health-adjacent text: owner decision D10 on whether to show it.
- **N17 to N22.** Lower value or larger changes to routines and data.

## Recommendation

Phase 7: N1, N2, N4 and N6, four pure helpers over data openGym already holds, with no new
stored state. Then phase 8 (N3 with N5: goals per exercise and a Home card for favourite lifts,
one new synced field) and phase 9 (N7 and N8, the workout model and the finish flow).
Everything from N9 down waits for the owner. The phases are in
[OPENGYM_FEATURE_INTEGRATION_ROADMAP.md](../roadmap/OPENGYM_FEATURE_INTEGRATION_ROADMAP.md).
