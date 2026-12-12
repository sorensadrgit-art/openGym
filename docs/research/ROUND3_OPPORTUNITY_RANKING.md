# Round 3 opportunity ranking (stage 3)

Date: 2026-12-09. openGym at `19cc126e5`. Inputs: [ROUND3_SOURCES_AUDIT.md](ROUND3_SOURCES_AUDIT.md)
(what is left of the upstream backlog, seven more projects, and gaps in openGym's own code).
Candidates are numbered R1 to R14 so they do not clash with round 1's O1 to O14 and round 2's N1
to N23, which are all built.

## Method

The same seven weighted criteria as rounds 1 and 2
([FEATURE_OPPORTUNITY_RANKING.md](FEATURE_OPPORTUNITY_RANKING.md)): user value 25,
differentiation 15, architecture fit 15, feasibility 15, maintenance 10, licensing 10,
performance 10. Each is scored 1 to 5; the total is the sum of weight × score / 5, out of 100.
The scores are engineering judgement from the evidence, not user research.

Every candidate is an independent implementation of an idea (strategy C). None needs a new
dependency, a migration, third-party data or media. A "new synced field" means one more stamped
key in the profile document, so `lib/sync-merge.js` and `api/sync-stamps.js` change together.

## Candidates removed before scoring

| Candidate | Source | Why it is out |
|---|---|---|
| Weekly summary against the weeks before | LiftTrace | Built: `lib/recap.js` with `lib/report.js` `prev`. An e-mail copy would need mail settings for little gain |
| RPE trend chart | LiftTrace roadmap | Built: `lib/effort.js` `effortWeeks` on Stats |
| Rest by set type; ntfy or Discord notifications | Ryot | Built: warm-up and per-set rest (`lib/supersetFlow.js`); the signed webhook (`api/integrations/providers/webhook.js`) |
| Heatmap, plate calculator, photo compare, warm-ups, OIDC, MCP, offline merge, imports | LiftTrace, Lyftr | Built (audit, "Already in openGym") |
| Timer pause (#29), touch reorder (#114), relabelling imported exercises | Backlog | Built (audit, part 1) |
| Accept or decline each progression suggestion | Lyftr | Goes against upstream's "Automatic working weight, no confirmation prompt" (`ROADMAP.md` v1.3.2, !92, #18); N8 already lets the user keep session edits |
| Push/pull and compound/isolation fields from free-exercise-db | Ryot, LiftTrace use it | Round 1's dataset audit weighed it (169 exact name matches, review hints only) and O6 covered the pattern mapping |
| Log by voice | LiftTrace | Browser speech recognition sends the audio to the browser maker's service: an external service the rules exclude. The AI parse is also left out; the deterministic text reader is R5 |
| A trainer's notes on a client's set video | LiftTrace | openGym never shows form videos to a trainer (`api/trainers/projections.js`), a privacy rule. Not proposed |
| Coaching chat, followers, posts, reactions, a feed of other users' activities | LiftTrace, Endurain, Workout Tracker | People-to-people features on one server: owner decision D9 |
| Gear sync from Strava or Garmin Connect | Endurain | Garmin cloud is D15; Strava's gear list is not needed for R13 |
| GPS recording, route segments, a map of places | FitoTrack, OpenTracks, Workout Tracker | A PWA cannot record GPS with the screen off; location history is a privacy cost; openGym has no maps |
| Bluetooth sensors, Android and Wear OS apps, openScale sync through Android | OpenTracks, LiftTrace, FastNFitness | Device integrations the owner removed (D6, ADR 0016) |
| A music or radio player | LiftTrace, FastNFitness | Navidrome (#291) was removed in round 2; no new request |
| LiftTrace's and Lyftr's exercise data and photos; ExerciseDB through a paid key | LiftTrace, Lyftr | Third-party data and media rules; a paid service; D1 |
| Fasting and bowel logs | Endurain | Not training data, and health-adjacent with no request |
| Mechanics, force, MET per exercise, unilateral field | openGym inventory | Data curation with no request; see the removal above |

## Scores

| # | Candidate | Source | Value | Diff. | Fit | Feas. | Maint. | Lic. | Perf. | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| R1 | Rising effort at the same load, shown in the plateau view | LiftTrace roadmap idea; openGym's effort log | 3 | 3 | 5 | 4 | 4 | 5 | 5 | **79** |
| R2 | When you train: workouts by time of day on Stats | Ryot idea; `lib/wrapped.js` daypartOf | 2 | 2 | 5 | 5 | 5 | 5 | 5 | **76** |
| R3 | Your own goals for a month or a year (workouts, volume, cardio time or distance) | Endurain idea | 3 | 2 | 4 | 4 | 5 | 5 | 5 | **75** |
| R4 | Records for holds and cardio: longest hold, longest distance, best pace | Ryot, Workout Tracker ideas | 3 | 2 | 4 | 4 | 5 | 5 | 4 | **73** |
| R5 | Log a past workout from text (paste or type, one exercise per line) | LiftTrace Smart Add, Traindown format, openGym's own "Copy as text" | 3 | 3 | 4 | 3 | 4 | 5 | 5 | **73** |
| R6 | The best set on a folded exercise card ("4 sets · 100 × 5") | LiftTrace roadmap idea | 2 | 1 | 5 | 5 | 5 | 5 | 5 | **73** |
| R7 | Programme weeks that move on by sessions done, and repeat a week | LiftTrace | 3 | 3 | 3 | 3 | 4 | 5 | 5 | **70** |
| R8 | Your own calorie and macro targets in the food diary | Lyftr idea | 2 | 1 | 4 | 5 | 5 | 5 | 5 | **70** |
| R9 | Your own daily step and sleep targets beside the vitals | Endurain idea | 2 | 1 | 4 | 5 | 5 | 5 | 5 | **70** |
| R10 | Leave an exercise out of statistics and records | Ryot idea | 2 | 2 | 4 | 4 | 4 | 5 | 5 | **68** |
| R11 | Common mistakes for more exercises | Backlog ("top three mistakes") | 3 | 2 | 4 | 2 | 2 | 5 | 5 | **63** |
| R12 | Keep and show the laps of an imported run or ride | Endurain idea | 2 | 2 | 3 | 4 | 4 | 5 | 4 | **63** |
| R13 | Gear: shoes and kit with distance, time and an expected life | Endurain, Workout Tracker ideas | 2 | 2 | 3 | 3 | 4 | 5 | 5 | **62** |
| R14 | An upload address for phone trackers' automatic export (FitoTrack) | Workout Tracker, FitoTrack | 2 | 3 | 2 | 3 | 3 | 5 | 5 | **60** |

## Why each score

- **R1 (79).** A lift can keep progressing while each step costs more: the same weight and reps
  logged at RIR 3, then 2, then 0. Stall counts see nothing until the miss. One pure helper over
  the effort already logged (`lib/effort.js`), a line in the plateau view (`lib/plateaus.js`).
  Value 3, not 4: effort logging is off by default, so only lifters who rate sets see it.
  Maintenance 4: the threshold needs a tested ruling (how many sessions, how big a drop).
- **R2 (76).** "Do I train better in the morning?" The hour is in every saved workout, and Wrapped
  already sorts it into parts of the day once a year. Small, read-only, and low value.
- **R3 (75).** A goal the person sets for a longer stretch, next to the weekly cardio goals and the
  monthly challenges openGym picks itself. Fit 4: a new synced list, shaped like `S.cardioGoals`.
- **R4 (73).** A plank or a 5 km run never earns a trophy today. Read-only beside
  `lib/set-records.js`. Pace needs a distance and a time on the same set; best pace over a fixed
  distance inside a run is out of reach without track points (see R12). Performance 4: one more
  baseline per exercise in the live trophy cache.
- **R5 (73).** For logging after the fact, or moving a notes-app log in: "Squat 140x5x3" per line,
  names matched by openGym's own search and shown for review before saving, built on
  `lib/set-shorthand.js` and the MCP's `lib/log-workout.js`. Its own "Copy as text" output reads
  back, and Traindown's lines are a second accepted form. Feasibility 3: matching names well and
  showing what was not understood is most of the work. No AI and no speech.
- **R6 (73).** Small and visible every session with folding on. One label in `views/Workout.jsx`
  from the set labels the history already writes. Differentiation 1: a UI detail.
- **R7 (70).** In a calendar-week programme a missed session skips that week's targets for good;
  counting sessions holds the block instead. A "repeat this week" is the other half. Fit and
  feasibility 3: `lib/programmes.js`, the session start and the programme screen all assume the
  calendar. The calendar stays the default, so a running programme is unchanged.
- **R8, R9 (70).** The person's own numbers next to totals openGym already shows, the way the
  hydration goal works. Differentiation 1: common elsewhere. One stamped setting each, so no merge
  change. Nothing is filled in and nothing says good or bad (D20).
- **R10 (68).** For a test lift, a rehab movement or a one-off class that skews the charts. One
  per-exercise setting read by the statistics, records, volume and plateau readers; the list of
  readers is long, which is the risk.
- **R11 (63).** Real value for beginners, but it is writing, translating into 25 locales and a named
  review per exercise under ADR 0012, not code. Feasibility and maintenance 2. Blocked on D19.
- **R12 (63).** The FIT and TCX readers already parse the laps and then sum them. Keeping up to a
  few dozen per activity in the document is modest; showing them is one table. Fit 3: a new array
  on imported activities, synced with them. Low value in a gym tracker.
- **R13 (62).** Useful for runners who import their runs (shoes at 700 km), little for lifting.
  A new synced map and a link on workouts and activities.
- **R14 (60).** FitoTrack (and anything that can POST a GPX) would send each run to the server as
  it ends. Fit 2: it is the first route that takes a file for later, which goes against N23's
  "read on the device" unless the server only holds the file until a signed-in device reads and
  deletes it. Blocked on D18.

## Proposed phases

Numbered after round 2's phases 7 to 11.

| Phase | Items | Score | Gate | Size |
|---|---|---|---|---|
| 12. Read what is logged | R1 rising effort, R2 time of day, R4 hold and cardio records, R6 best set on a folded card | 79, 76, 73, 73 | Owner approval. No new stored state | 4 × S |
| 13. Goals and targets | R3 goals for a month or a year, R8 food targets, R9 step and sleep targets | 75, 70, 70 | Owner approval; D20 for R8 and R9; R3 is one new synced list (both sync sides) | M, S, S |
| 14. Logging and programmes | R5 log from text, R7 programme weeks by sessions, R10 leave an exercise out of statistics | 73, 70, 68 | Owner approval. R7 keeps the calendar as the default | M, M, S |
| 15. Waits for the owner | R11 common mistakes, R12 laps, R13 gear, R14 upload address | 63, 63, 62, 60 | D19 for R11, D18 for R14; R12 and R13 on request only | L (review), S, M, M |

Phase 12 can run as four independent PRs: each is a pure helper with its test and one place in the
UI. Every PR carries its locale strings in every pack, the MCP caller check, and the Safari 15.5
bundle guard.

## New decisions for the owner

| # | Decision | Blocks | Default if unanswered |
|---|---|---|---|
| D18 | An upload address for activity files (R14): a token-scoped POST that keeps the raw GPX under `DATA_DIR` until the next signed-in device reads it, then deletes it. It is the first time the server holds a file it does not read, which N23 avoided | R14 | Not built; files are imported on the device as now |
| D19 | Who reviews new "common mistakes" text (R11). ADR 0012 shows a guide as reviewed only with a named reviewer, and all 56 existing guides are still drafts | R11 | Not built beyond the 56; they stay drafts |
| D20 | Food, step and sleep targets (R8, R9) are the person's own numbers: empty until set, no suggested values (Lyftr fills in 2000 kcal and 150 g protein), no colours or verdicts, the same line as D10 and the hydration goal | R8, R9 | As proposed |

D1 to D17 stand. Nothing here re-opens D9 (friends), D11 (proxy-header sign-in), D6 (Bluetooth) or
D15 (Garmin cloud); the candidates that would are in the removed table.

## Recommendation

Phase 12 first: four small, read-only helpers over data openGym already holds. Then phase 13 once
D20 is answered, and phase 14. Phase 15 waits for D18 and D19, and for a request for R12 or R13.
This round is thinner than the first two: the gym-tracker projects read here mostly do what
openGym already does, and the backlog is nearly empty, so the scores sit lower (60 to 79 against
62 to 86 in round 2).
