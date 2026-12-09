# Round 3 browser acceptance (phases 12 to 15), 2026-12-09

Report only: no application code was changed. Until now these features were covered by happy-dom
component tests only; this is a real-browser pass through the UI, as a person would use it.

## What was checked

| | |
|---|---|
| Date | 2026-12-09 (the app's "today"; December, so the Christmas seasonal layer was on) |
| Commit | `6f9895d3c` (docs: round 3 phase 15 (R12, R13, R14) as built, D18 answered, R11 held for D19) |
| Browser | Playwright 1.63.0, headless Chromium 158.0.8127.88, `deviceScaleFactor: 1`, service workers blocked |
| Viewports | 1280 x 900 for every check; 390 x 844 for the phone pass (seven screens, below) |
| Node | 22.23.5 |

### How the stack was started

- API: `node api/server.js` from this checkout with `PORT=3917`, a throwaway `DATA_DIR` in scratch
  space (not the repo's `data/`), `ORIGIN=http://localhost:5917`, `RP_ID=localhost`,
  `PASSWORD_LOGIN=1`, `API_TOKENS=on`, `ACTIVITY_UPLOADS=on`. For the switch-off check it was
  restarted on the same data without `ACTIVITY_UPLOADS`, then once more with it on.
- Web: Vite dev server (`npx vite --port 5917 --strictPort --host 127.0.0.1`) with
  `API_TARGET=http://127.0.0.1:3917`, `API_ORIGIN=http://localhost:5917` and
  `MEDIA_TARGET=http://127.0.0.1:9` (so the dev server's own catalogue-media middleware is off and
  media requests go to a dead port). The page was opened at `http://localhost:5917`.
- Sign-in: a real account, not a guest (tokens and the upload address need one): **Create new
  profile → Password** ("Tester"), through the sign-in screen. Mode "Everything", tour skipped. The
  Nutrition diary module was switched on later in Settings → Modules for R8.
- Licence rule: a browser-context route aborted every request whose path is under
  `/exercise-media/`, `/exercise-photos/`, `/exercise-demos/` or `/gif/`, or ends in `.gif`,
  `.mp4` or `.webm`, before any page loaded. The workout and exercise screens tried 1 to 6 such
  requests per visit and every one was aborted; no
  exercise still or animation was fetched, opened or shown, and screenshots were kept in scratch
  space only (not in the repo). The upload address was blurred in every screenshot.
- Every process started for this check was stopped at the end.

## Results

| # | Check | Result | What was seen |
|---|---|---|---|
| 1 | R5 Log from text: History → Log a past workout → date 5 Dec → Log from text | **Pass, with findings** | Pasted 9 lines. Per-line preview: "Push day" used as the name; "Bench press 100x5" → Barbell Bench Press, 100×5 kg; "Overhead press 40x8, 40x7" → Barbell **Seated** Overhead Press, 40×8, 40×7 kg; "Flibbertigibbet 50x5" → "No exercise matched … Choose one or it's left out" with Choose exercise; "Barbell curl 30x" → "Not understood. Left out."; closing line → Note. **"Squat 3x8 @ 60kg" → "Not understood. Left out."** (finding 3). The `* rest was short` line under the unmatched exercise is not shown in the preview at all (finding 4). Continue opened the workout screen "Push day · Sat 5 Dec · 3/3 sets", every set ticked, session note filled. Finish saved it straight away ("Workout complete", 2 PRs). History: "Push day · Sat 5 Dec · 1h 0m · 3 sets · 1,100 kg"; stored `d: 2026-12-05`, start 18:00, the note kept. Four more workouts were logged the same way later (1 to 4 Dec, times 07:30 to 19:00, "Squat 100x5x3", "Deadlift 140x5", "Pull-up 10, 8, 7"): all saved on the chosen date. |
| 2 | R7 programme by sessions done | **Pass** (one design question) | Programmes → starter "Strength block, 4 weeks" → Count weeks by: Sessions ("Sessions a week: 3. A week ends once they are done, on any days …") → Start programme → confirm. "Week 1 Of 4 · Sessions done: 0 of 3". Finished live workouts (all sets ticked, Finish): 5×5 A → 1 of 3; 5×5 A again → **2 of 3** (see question Q1); 5×5 B → "Week 2 Of 4 · Sessions done: 0 of 3", targets RPE 8. "Repeat week 1" was offered (week 2 not trained yet, so the previous week, as the ruling says); tapping it toasted "Week 1 runs once more." and the card went back to "Week 1 Of 4 · 0 of 3". The badge reads "Week 2 **Of** 4" (finding 5). |
| 3 | R10 Leave out of statistics | **Pass, with findings** | The switch is on the exercise page (History → workout → exercise picture → Details), but only inside the folded "Setup for this exercise" section, whose subtitle ("Weight unit, plates and bar, other names, your media") does not mention it (finding 7). Turned on for Barbell Bench Press (`exStatsOff: { "0025": { off: true } }`). Stats before → after: exercise progress picker moved off Bench Press to Overhead Press; "Lifted in total" 5,350 kg / 48 sets → 600 kg / 37 sets; Chest left the muscle-set list; effort and time-per-exercise lost Bench. History list kept every row unchanged ("5×5 A · 15 sets · 2,125 kg"); "Push day" went from "2 PR" to "1 PR"; the workout detail shows Bench with "Left out of statistics" under it; the exercise's own history shows the marker and still its chart, rep records and a PR badge on 5 Dec (Q2). Stats "Recent workouts" shows the same session as "10 sets · 0 kg" while History shows "15 sets · 2,125 kg" (finding 6). |
| 4 | R12 TCX laps | **Pass, with findings** | Hand-written TCX, Running, 3 laps (1000 m in 300 s, 1000 m in 330 s, 800 m in 240 s, HR 140/152/158). Settings → Integrations → Watch or health app → Other watch or bike computer → Choose a file: preview "Activities 1 new of 1" → Import. Toast "Imported **1 new entries**." (finding 8). History: "run-laps · Tue 8 Dec · 15 min · 2.8 km". Activity sheet: Laps table "1 5:00 1 km 5:00 /km 140 bpm / 2 5:30 1 km 5:30 /km 152 bpm / 3 4:00 0.8 km 5:00 /km 158 bpm". With Speed unit mph: "0.62 mi 8:03 /mi …" correctly, but the History row of the same activity still said "2.8 km" (finding 2). |
| 5 | R13 Shoes and gear | **Pass** | Settings → Equipment → Shoes and gear → Add gear: "Pegasus 40", Shoes, 100 km already on it, expected life 700 km, in use since 1 Dec, default for Run → list "100 of 700 km". Linked the existing 8 Dec run from its activity sheet (Gear: No gear / Pegasus 40) → "102.8 of 700 km · 15 min". A new TCX dated 9 Dec got the shoe by default → "105.6 of 700 km · 30 min"; History rows show "· Pegasus 40". Retired → "Retired · 105.6 of 700 km · 30 min"; a linked activity still shows it; another new TCX import after retiring got no gear; the workout detail offered no gear picker. |
| 6 | R14 Upload address | **Pass** | Settings → Integrations → Upload address → Connect → Make my upload address: "Connected", the address, Copy address, Copy token, "No file received yet". `curl -X POST --data-binary @run.gpx <address>` → `201 {"ok":true,"kind":"gpx","size":706}`; the file sat in `DATA_DIR/inbox/<uid>/<hash>.gpx`; the sheet showed "Waiting on your server · GPX · now · Comes in the next time this device looks." Check now → "Nothing is waiting.", the activity appeared in History ("Run · Mon 7 Dec · 10 min · 2 km"), it reached the server's state file, and the server file was gone. A text file → `415 {"code":"not-activity"}`; a wrong token → `404`. Audit log: `token.write` "Activity upload address: gpx, 1 KB" and `inbox.refused` "not-activity". Extra: a GPX with no track points → "This device could not read it. · Discard", a toast pointed to it, Discard asked to confirm and removed the server file. Restarted without `ACTIVITY_UPLOADS`: upload by path, upload with bearer and `GET /api/inbox` all `404`; the Upload address card was gone from Integrations; no failing requests in the console. Restarted with it on: the old address still worked (201); re-sending the same GPX was collected without a duplicate and the server file was deleted. Not tried against a real FitoTrack. |
| 7a | R2 Stats "When you train" | **Pass** | Appeared once 5 workouts with a start had a length of at least a minute: 24 hour bars, "Morning 1, Evening 4", "Most often in the evening." The three live test workouts that lasted under a minute were left out, as the ruling says. |
| 7b | R3 Month and year goals | **Pass** | Stats → Month and year goals → Add a goal: monthly Workouts 12, monthly Run distance 20 km → card "Workouts 8 of 12", "Run · Distance 10.4 of 20 km" (2.8 × 3 + 2 km, correct). Runs do not count as "Workouts" (Q3). |
| 7c | R8 Food targets | **Pass** (one unreproduced flicker) | Nutrition → Daily targets 2,200 kcal, 150 g, 250 g, 70 g → Save targets → "0 / 2,200" etc.; after one food entry "1,640 / 2,200", "60 / 150", "200 / 250", "40 / 70"; Home card "Energy (kcal) 1,640 / 2,200, Protein (g) 60 / 150". Once, right after a fresh load, the four target fields read empty although the targets were saved and shown beside the totals; 3 × 14 later samples over 6 s never showed it again (close to the known gap "a sync arriving while a target is being typed resets the form"). |
| 7d | R9 Steps and sleep targets | **Pass** | Turned on Daily form, imported a 3-day CSV (Date, Steps, Sleep in hours; columns guessed right). Card: "Sleep 6 h 40 min", "Steps today 8,200". Your targets: 10,000 steps, 7 h 30 min → "6 h 40 min / 7 h 30 min" and "8,200 / 10,000"; stored `stepsGoal: 10000`, `sleepGoalMin: 450`. |
| 7e | R1, R4, R6 | Not checked | Not in this round's list (no plateau data, no timed or distance sets logged). |
| 8 | Browser console | **One React warning** | See below. |
| 9 | Phone viewport 390 x 844 | **Pass** | Log from text preview, activity Laps table, running programme, Shoes and gear, Upload address sheet, Stats goals and "When you train", Nutrition: no horizontal overflow (`scrollWidth` 390, no element past the right edge), nothing clipped. Long exercise names wrap ("Barbell Seated Overhead / Press"). |

### Console

- `Encountered two children with the same key, "1"` (React dev warning), 42 times in 14 different
  scripted flows across Stats, Nutrition, History, Integrations and Settings. Async stack via CDP:
  `Layer @ seasonal/christmas.jsx` ← `SeasonalLayer @ Seasonal.jsx`, on a `<div>`. That is bug 1.
- `Failed to load resource: net::ERR_FAILED`: only the exercise-media requests this check aborted
  on purpose (no other request failed; no API response of 400 or above on any screen).
- `Blocked call to navigator.vibrate because user hasn't tapped …`: Chrome's own notice, because
  the test clicks are synthetic. Not an app bug.
- Two WebGL "GPU stall due to ReadPixels" performance notices from headless Chromium.
- No uncaught page errors.

## Bugs

1. **Christmas layer: snow and Santa's flight share React keys.** `Layer` in
   `frontend/src/seasonal/christmas.jsx` (around lines 281 to 284) renders `<SetSparkle key={spark.n}>`,
   `<Snow key={snow}>` and the flight `<div key={flight}>` as siblings of one fragment, each key a
   counter that starts at 1. Repro: in December with the seasonal theme on, open the app fresh
   (the first snowfall has key 1) and stay on any screen until Santa's first pass (`flight` 1) while
   the snow is still falling: the console shows "two children with the same key, `1`", and React
   may drop or duplicate one of the two. Suspect: the bare counter keys; prefixing them
   (`'snow' + snow`, `'flight' + flight`, `'spark' + spark.n`) would separate them. Cosmetic.
2. **An activity's distance follows the weight unit in History but the speed unit in its laps.**
   Repro: Settings → Units & language → Speed unit **mph** (weight stays kg) → History: the
   imported run reads "2.8 km"; open it: the Laps table reads "0.62 mi … 8:03 /mi". Gear totals
   (`components/Gear.jsx`) and laps use `lib/distance.js` `distUnitOf` (speed unit), while
   `distText` in `frontend/src/components/ActivitySheet.jsx` line 29 still checks `S.unit === 'lb'`.
   The same screen ends up in two units.
3. **"3x8 @ 60kg" is not read by Log from text.** Repro: History → Log a past workout → Log from
   text → type `Squat 3x8 @ 60kg`: "Not understood. Left out." `lib/set-shorthand.js`
   `parseShorthand` returns null for `3x8 @ 60kg`, `3x8@60kg`, `3x8 @60`, `60kg 3x8` and
   `3x8 60kg`; only weight-first forms (`60x8x3`, `60kg x 8 x 3`) work. "sets x reps @ weight" is a
   common way to write a workout, and the line is then dropped. In `@` notation the number after
   `@` is read as RPE, so the fix needs a rule for a unit after `@`. Suspect `lib/set-shorthand.js`
   and `lib/log-text.js` (a gap, not a crash).
4. **A note line under an exercise that matched nothing disappears from the preview.** Repro: Log
   from text with `Flibbertigibbet 50x5` then `* rest was short` on the next line: the preview
   lists the unmatched exercise but not the note line, and nothing says it is left out. The note
   attaches to the unmatched item (`cur.notes`), and the `nomatch` and `several` cards in
   `frontend/src/components/LogFromText.jsx` do not show `it.note`. The same applies to a plain
   text line under it. Suspect `LogFromText.jsx` body(), cases `nomatch` and `several`.
5. **"Week 2 Of 4".** The programme chip is capitalised by the `.tag` and `.chip` rule
   (`text-transform: capitalize`, `frontend/src/index.css` around line 904). Seen on Programmes
   (`views/Programmes.jsx` line 99, `tag acc`) and Home (`views/Home.jsx` line 212, `chip ichip
   prog-chip`); `views/Plan.jsx` line 216 uses the same `tag acc`. The `nocap` class is the
   existing opt-out. Repro: start any programme and open Plan → Programmes, or Today.
6. **Stats "Recent workouts" counts a left-out exercise out of the workout itself.** Repro: leave
   Barbell Bench Press out of statistics → Progress → More → Recent workouts: "5×5 A · Wed 9 Dec ·
   10 sets · 0 kg"; History shows the same workout as "15 sets · 2,125 kg". The ruling keeps
   History and the workout log whole. A list of workouts reads like the log, so the two lists
   disagree about one session. Suspect the recent-workouts list in `frontend/src/views/Stats.jsx`,
   which reads the stats-filtered workouts. Possibly intended; the owner should rule.
7. **The "Leave out of statistics" switch is hard to find.** It sits inside the folded "Setup for
   this exercise" on the exercise page, whose subtitle lists "Weight unit, plates and bar, other
   names, your media" and not statistics. Found by reading the code. Suspect `sheets.jsx`
   ExerciseDetail (the `ex-setup-s` subtitle). UX, not a defect.
8. **"Imported 1 new entries."** The watch or health import toast uses `t()` and not `tn()`.
   Repro: import a file with one new activity. `frontend/src/components/HealthImportSheet.jsx`
   line 79.

## Questions for the owner (not bugs)

- **Q1 (R7):** By sessions, any programme routine fills the week. 5×5 A twice and 5×5 B moved the
  week on with 5×5 C never done. This matches the code comment in `lib/programmes.js` ("a finished
  workout counts once for each of the programme's routines in it"). The card's copy ("A week ends
  once they are done … a missed one waits for you") reads as if each session were needed. Keep
  it, or count distinct routines?
- **Q2 (R10):** The left-out exercise's own history still shows its rep records and a PR badge,
  while History's workout row and the workout detail drop its PR. The code says the exercise's
  own history shows everything on purpose. Confirm.
- **Q3 (R3):** A monthly "Workouts" goal for "All training" counts the 8 gym workouts and none of
  the 4 imported runs. Intended?
- **Q4 (R14):** An activity collected from the upload address has no title (History shows the
  sport, "Run"), although the GPX had `<name>Morning run</name>`. Files from the app's own import
  take the file name. Intended?
- R5 matched "Overhead press" to Barbell **Seated** Overhead Press. Worth checking which overhead
  press is the expected default.

## Not checked

- R1, R4 and R6 (phase 12), beyond the screens already open.
- Pausing a sessions programme ("nothing counts while paused"), and a backfilled workout counting
  for a programme.
- FIT files (TCX only for laps, GPX only for the upload address); a real FitoTrack.
- WebKit, Firefox and real devices: Chromium only.
- A guest profile: every check ran on a password account.
