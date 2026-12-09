# Round 3 sources audit (stages 1 and 2)

Date: 2026-12-09. openGym at `19cc126e5` (one docs commit after the merge of PR 238). Round 1
([OPEN_SOURCE_REPOSITORY_AUDIT.md](OPEN_SOURCE_REPOSITORY_AUDIT.md),
[FEATURE_OPPORTUNITY_RANKING.md](FEATURE_OPPORTUNITY_RANKING.md)) scored O1 to O14 and round 2
([ROUND2_SOURCES_AUDIT.md](ROUND2_SOURCES_AUDIT.md),
[ROUND2_OPPORTUNITY_RANKING.md](ROUND2_OPPORTUNITY_RANKING.md)) scored N1 to N22, with N23 added at
the owner's request. All 37 are built. This round looks at what is left in the upstream backlog,
seven open-source projects neither round used, and gaps visible in openGym's own code. The scores
are in [ROUND3_OPPORTUNITY_RANKING.md](ROUND3_OPPORTUNITY_RANKING.md).

## How this was done

- Same rules as rounds 1 and 2. Each repository was cloned shallow and read-only into a scratch
  folder outside the workspace (blobs up to 300 KB, and a sparse checkout that left out every
  image, video, font, 3D model and track file), and deleted afterwards. Nothing was installed,
  built or run. No image, GIF, video, SVG or 3D model was opened or given to any AI tool.
- "Verified" means the code, or the project's own docs where said, was read at the cited commit.
  "Claimed" means only a README, a roadmap or a web page says so.
- Every "openGym lacks this" below was checked by searching `frontend/src`, `api` and `mcp`.
  Many things the projects do turned out to be built in openGym already; they are listed under
  "Already in openGym".
- Strategies as before: **A** reuse as is, **B** selective port with attribution, **C**
  independent implementation of a published idea, **D** external service, **E** reject. GPL and
  AGPL code is ideas only (C), as in rounds 1 and 2.
- Projects already used, and not read again: GymMane, LibreFit, GetFitPro, wger (server and
  Flutter), RepForge, SimpleHIIT, Ironvellum, OpenWorkout, GymLog, GymRoutines, gymbro, Flex,
  GymLoga, iTrack (round 1); LiftLog, Liftosaur, workout.cool, Strength Journeys, OpenLifter,
  openScale (round 2). FitTrackee was looked at as a connector earlier (ADR-0002 in `docs/next/adr`)
  and is left alone here.

## Part 1: the upstream backlog

Round 2 scored or removed every item in `ROADMAP.md`'s "v1.4.6 candidates" and "After v1.4.6"
except the ones below, which come from the "left over" lines of earlier releases and from the
v1.4.6 list. Each was checked against the code.

| Item | Status | Evidence | What is missing |
|---|---|---|---|
| Top three mistakes per exercise | Partial | `content/exercise-guides.js`: 56 guides, each `draft` until a named person reviews it, under ADR 0012 (`docs/next/adr/0012-health-content.md`); a test ties them to the starter plans | The other catalogue exercises; a named reviewer for any new text |
| A real pause for the workout timers (#29) | Built | `lib/workout-pause.js` | Nothing seen in code |
| Drag-and-drop on touch (#114) | Built | `lib/use-list-reorder.js` (Plan, rotation), the routine editor's own drag | Nothing seen in code |
| Relabel an "Unknown" exercise after an import | Built another way | `lib/import-csv.js` keeps unmatched names as custom exercises; `lib/exercise-merge.js` moves their history onto a catalogue exercise | Nothing needed |
| Weigh-ins on the right day (#682), routine variants (#1022), video markers (#1015), distance steps and yards | Built in round 2 | N2, N21, N11, N18 | Nothing |
| Skins (#129), display modes (#533), Navidrome (#291), friends on the same server, Remote-User header (#522), database storage (#191) | Out | Round 2 removed them; D9 and D11 for the two decisions | Not re-proposed |
| "Deeper openNutrition", "whatever people ask for most on the integrations page", native features one at a time | Not specific | No issue or design note in the repository | Nothing to score |

The backlog is close to empty for this kind of work: one partial item is left (common mistakes),
and it is mostly writing and review, not code.

## Part 2: seven projects

| Repository | Commit (date) | Licence | Stack | What is worth taking | Strategy |
|---|---|---|---|---|---|
| TraceApps/lifttrace | `bfde1fe` (2026-10-16) | AGPL-3.0 | Svelte PWA, Node + SQLite, Capacitor | Programme weeks that advance by sessions, with a week you can repeat; ideas from its roadmap (effort creep, best set on a folded card) | C |
| IgnisDa/ryot | `c51b7af` (2026-12-08) | GPL-3.0 | Rust, React | Records for time, pace and distance; an exercise left out of statistics; a time-of-day chart | C |
| joaovitoriasilva/endurain | `8ababe3` (2026-12-07) | AGPL-3.0, plus a trademark notice on the name | Python FastAPI, Vue | Your own goals per day, week, month or year; gear with distance and expected life; laps of an activity; daily health targets | C |
| jovandeginste/workout-tracker | `3cdded6` (2026-12-07) | MIT | Go, templ | Equipment linked to workouts; records per activity type; an upload address that FitoTrack posts GPX files to | C (B possible, MIT) |
| Cawlumm/lyftr | `b4e7498` (2026-12-08) | MIT | Go + SQLite, Expo | Calorie and macro targets in the food diary | C |
| codeberg.org/jannis/FitoTrack | `b60eb9d` (2026-11-12) | GPL-3.0-or-later | Android, Kotlin | Automatic export of each workout to a folder or an HTTP address | C |
| traindown/traindown (website) and traindown.com/spec | `183bad7` (2024-03-07) | No licence file in the repository; the spec page says "Free for use under the BSD license" (Claimed) | Go static site | A plain-text format for a training log | C (the format only) |

Also looked at, nothing taken: **OpenTracksApp/OpenTracks** (`3c23a9f`, 2025-08-24, Apache-2.0;
README only, Claimed): GPS recording, Bluetooth sensors, KML/GPX export with a track id against
duplicates. **brodeurlv/fastnfitness** (`3aebe22`, 2026-11-15, BSD-3-Clause; source list read):
strength, cardio and static exercises, an openScale sync through Android's content provider
(`DAO/export/OpenScaleSync.java`), a built-in music player. openGym has the first three, and the
last two are native-device features.

### LiftTrace

The closest project in shape: a self-hosted lifting tracker with a PWA, MCP, OIDC, an AI coach,
trainers, imports from Strong, Hevy, FitNotes, Jefit and Garmin FIT, and offline logging merged
set by set. Most of it openGym has (see "Already in openGym").

- **Programme weeks by sessions** (Verified: `server/lib/programWeek.js` `currentPlanWeek`). A
  programme has `advance_mode: 'sessions' | 'calendar'` and `on_complete: 'hold' | 'repeat'`;
  in sessions mode the week is the number of programme sessions done divided by sessions per
  week, so a missed session holds the block instead of skipping a week's targets. A manual
  `week_cursor` repeats or goes back a week and advances again from there. openGym's programmes
  run on the calendar only (`lib/programmes.js`: "THE WEEK IS THE CALENDAR WEEK"), with a pause
  but no way to repeat a week (no cursor in the file).
- **Smart Add** (Verified: `src/lib/smartLogWorkout.js`). Typed or spoken prose ("3x5 @ 225",
  "BW+25 3x8", "A1: bench, A2: rows") becomes a reviewed list of exercises and sets. The parsing
  is done by an AI model (`parseInput` calls the configured provider), and the voice input is the
  browser's speech recognition. openGym has typed shorthand per exercise (`lib/set-shorthand.js`,
  O3) and "Copy as text" (`lib/workout-text.js`), but no way to log a whole session from text.
  The deterministic part (shorthand per line, names matched by openGym's own search) is the
  candidate; the AI and speech parts are not (see the ranking).
- **Weekly summary** (Verified: `server/lib/weekly-summary.js`): the week against the average week
  of the 28 days before, sent by e-mail. openGym already has a week and month recap with "vs
  before" (`lib/recap.js`, `lib/report.js` `prev`).
- **From its roadmap** (Claimed: planned there, not built): a deload suggestion when one lift is
  logged at RPE 9 or more three sessions in a row; the best working set on the header of a folded
  exercise card. openGym's plateau view (`lib/plateaus.js`) and deload trigger
  (`lib/deload-cycle.js`) do not read effort at the same load over sessions, and a folded card
  shows only "{n} sets" (`views/Workout.jsx`, `wl-summary`).
- **Coach notes on set videos** (Claimed in the README): a trainer leaves a note at a moment in the
  client's clip. openGym never shows form videos to a trainer (`api/trainers/projections.js`), a
  privacy rule; not proposed.
- **Data, rejected:** its exercise sources (wger records under CC BY-SA, ExerciseDB through a paid
  RapidAPI key). **Out:** the Android and Wear OS apps, the radio player.

### Ryot

A self-hosted tracker for media and fitness; the fitness part is a workout log with an exercise
library from free-exercise-db.

- **Records beyond the load** (Verified: `crates/models/enum/src/exercise_enums.rs`
  `WorkoutSetPersonalBest` = time, pace, reps, one-rm, volume, weight, distance;
  `crates/utils/dependent/fitness/src/lib.rs` reads each from the set). openGym's set records
  (`lib/set-records.js`) are for rep work only ("holds and cardio have their own lines
  elsewhere"); the exercise history keeps the longest hold, but cardio's best is minutes, and no
  hold, distance or pace earns a trophy.
- **Leave an exercise out of statistics** (Verified: `crates/models/fitness/src/user_models.rs`
  `exclude_from_analytics`; `crates/utils/dependent/analytics/src/lib.rs` skips it). openGym has no
  such flag (searched for exclude, skip, hide and no-stats names in `lib/`); a slot can only be
  marked mobility or cool-down (N19), which keeps it out per routine, not per exercise.
- **Time of day** (Verified: `apps/frontend/app/routes/_dashboard.analytics.tsx`
  `TimeOfDayChart`): workouts per hour of the day. openGym counts parts of the day only for the
  yearly Wrapped (`lib/wrapped.js` `daypartOf`).
- Built in openGym already: rest by set type (`SetRestTimersSettings`; openGym has a warm-up rest
  and a rest per set, `lib/supersetFlow.js`), notifications to ntfy or Discord (openGym's signed
  webhook names ntfy, `api/integrations/providers/webhook.js`), measurements, templates,
  supersets, imports.

### Endurain

A self-hosted Strava alternative (activities from files, Strava and Garmin Connect), on a feature
freeze since May 2026.

- **Goals for a period** (Verified in its docs: `docs/features/goals.md`). Daily, weekly, monthly
  or yearly; an activity group (run, bike, swim, walk, strength, cardio); a metric (calories,
  count, distance, elevation, duration); progress capped at 100 %. openGym has weekly cardio goals
  (`lib/cardio-goals.js`), workouts per week (`S.weekTarget`) and monthly challenges it picks
  itself (`lib/challenges.js`), but no goal the person sets for a month or a year ("1,000 km this
  year", "16 workouts in January").
- **Gear** (Verified: `docs/features/gear.md`, `backend/app/modules/gears/gear/models.py`,
  `gears/gear_components/models.py`). A piece of gear has an initial distance and adds up the
  distance and time of the activities that used it; components have an expected distance and a
  retired date; a default gear per activity type. openGym has nothing of the kind (searched for
  gear, shoe, mileage).
- **Laps** (Verified: `backend/app/modules/activities/activity_laps/models.py`): each lap's time,
  distance, heart rate and cadence. openGym's TCX and FIT readers sum the laps into totals
  (`lib/track-files.js`, `lib/fit-health.js`) and keep none.
- **Health targets** (Verified: `backend/app/modules/health/health_targets/models.py`: weight,
  steps, sleep, water, and two the brief keeps out). openGym has a weight goal and a hydration goal
  of the person's own; steps and sleep are shown against the person's usual
  (`lib/vitals.js`), with no target.
- **Out:** the Strava and Garmin Connect gear sync (D15), followers, posts and reactions (its
  roadmap; D9), fasting and bowel logs.

### Workout Tracker

A self-hosted tracker for GPS activities with manual workouts beside them.

- **Equipment** (Verified: `pkg/database/equipment.go`): name, notes, active, default for workout
  types, linked to workouts. The same idea as Endurain's gear, simpler.
- **Records per activity type** (Verified: `pkg/database/user_statistics.go` `WorkoutRecord`):
  best average speed, maximum speed, distance, climb, duration.
- **An upload address** (Verified: `pkg/importers/fitotrack.go`): FitoTrack posts each recorded
  GPX with `FitoTrack-Type` and `FitoTrack-Workout-Type` headers, and it is imported. openGym reads
  activity files on the device only (N23, "read on the device, never uploaded"); its api has no
  route that takes a file (`POST /api/activity` is the live-workout heartbeat).
- **Out:** route segments and the place heatmap (GPS and location history; openGym has no maps),
  the dashboard of other users' activities (D9).

### Lyftr

- **Food targets** (Verified: `backend/models/models.go` `CalorieTarget`, `ProteinTarget`,
  `CarbTarget`, `FatTarget`). It fills in 2000 kcal and 150 g protein by default. openGym's food
  diary has totals per day and an optional hydration goal, but no calorie or macro target
  (`components/nutrition/`, `lib/nutrition/`).
- Everything else it lists (Gym Mode, a consistency heatmap, muscle balance, barcode lookup,
  body weight trend) openGym has.

### FitoTrack

- **Automatic export** (Verified: `data/autoexport/target/HTTPPostTarget.kt`,
  `DirectoryTarget.kt`): each finished workout goes as GPX to a folder or an HTTP address. The other
  half of Workout Tracker's upload address. openGym's WebDAV backup goes the other way.
- **Out:** GPS recording and Bluetooth sensors. A PWA cannot record GPS with the screen off, and
  sensors are a device integration the owner removed (D6).

### Traindown

- **A plain-text training log** (Claimed: traindown.com/spec, read 2026-12-09): `@` date, a
  movement name ending in `:`, then lines like `135 5r 3s`, `bw+10 8r`, `*` notes, `#key: value`
  metadata. openGym's own "Copy as text" (`lib/workout-text.js`) and typed shorthand
  (`lib/set-shorthand.js`: `100x5x3`) already cover the common gym way of writing this; a reader
  for that, with Traindown's lines as a second accepted form, is the candidate. No code is taken;
  the repository has no licence file.

## Part 3: gaps in openGym's own code

Read against [OPENGYM_CURRENT_FEATURE_INVENTORY.md](OPENGYM_CURRENT_FEATURE_INVENTORY.md) and
[COMPETITIVE_FEATURE_MATRIX.md](COMPETITIVE_FEATURE_MATRIX.md). Their gap lists are now built
(O1 to O14, N1 to N23). What is left there:

- **Mechanics and force fields** (inventory 2.1, Missing). Round 1's dataset audit already weighed
  free-exercise-db's `force` and `mechanic` (Unlicense, 169 exact name matches) as review hints
  only, and O6 covered the pattern mapping. Not a new candidate.
- **MET per exercise** (Partial) and **unilateral by regex** (Partial): data curation, with no
  request in the code or docs. Not scored.
- Found while checking the projects: a folded exercise card says only "{n} sets"; no hold or cardio
  set earns a record; programme weeks cannot be repeated; the food diary and the vitals have no
  targets. These are scored under their project ideas above.

## Already in openGym

Reported as gaps by a first pass, found built on a check of the code:

- A weekly summary against the weeks before (LiftTrace): `lib/recap.js`, `lib/report.js` `prev`.
- An RPE trend per week (LiftTrace roadmap): `lib/effort.js` `effortWeeks`, on Stats.
- A deload suggested from the numbers (LiftTrace roadmap): `lib/deload-cycle.js`'s automatic
  trigger (falling estimated 1RMs and daily form). Effort at the same load is not read, and stays a
  candidate.
- Rest by set type (Ryot): `S.warmupRestSec` and per-set rest, `lib/supersetFlow.js`.
- Notifications to ntfy, Discord or Home Assistant (Ryot): the signed webhook,
  `api/integrations/providers/webhook.js`.
- A pinned note per exercise (common in Hevy-like apps): the note from last time,
  `views/Workout.jsx` `pinnedNote`, `lib/history.js`.
- A session length estimate (common): `api/coach/core/session-minutes.js`, used by `lib/planner.js`.
- U.S. Navy body fat (Endurain, Lyftr-like apps): `lib/calculators.js` `navyBodyFat`.
- Generic CSV for weigh-ins from any scale app, openScale included (FastNFitness): `lib/health-csv.js`.
- Calendar heatmap, plate calculator, progress-photo compare, warm-up generator, OIDC, MCP, offline
  merge, trainers, imports from Strong, Hevy, FitNotes, Jefit and Garmin (LiftTrace, Lyftr).
- A records section on Stats (LiftTrace): `views/Stats.jsx` "Records & history".
- Touch reordering, timer pause, relabelling imported exercises (backlog): see Part 1.

## For the owner

- Two candidates touch earlier choices: an upload address for activity files would be the first
  route that takes a file to read later (N23 reads files on the device), and new "common
  mistakes" text needs a named reviewer under ADR 0012. Both are new decisions in the ranking
  (D18, D19).
- Food, step and sleep targets read close to health guidance. The ranking proposes the same line
  as D10 and the hydration goal: the person's own number, nothing filled in (D20).
