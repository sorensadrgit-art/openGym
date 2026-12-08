# N23 Step 1: Garmin-specific code audit and adapter proposal

Date: 2026-12-08. Read-only audit; no code was changed for it. Approved by the owner as N23
("a universal health-watch connection"); building waits for the owner's go.

## 1. What is Garmin-specific today

The main finding: **there is no Garmin cloud API in this repository.** `api/` has no Garmin
code, `.env.example` has no Garmin variable, and `api/integrations/providers/` holds only
`strava.js`, `nutritrace.js` and `webhook.js`. Git history has no Garmin Connect or Garmin
Health API client either. The Garmin pieces that once existed (the Connect IQ watch app,
`GarminLink.java`, `docs/GARMIN.md`, the phone's Health Connect and Apple Health sync) were all
removed on 2026-12-05 with the native shells (ADR 0016, commit `adcedc6b0`, then `4804febbb`).
So there is no "Garmin-only setup" to keep running and no existing Garmin API user to migrate.
What remains is file-based:

| Piece | File | What it does | What depends on it |
|---|---|---|---|
| Garmin strength sets (O9) | `frontend/src/lib/import-fit.js` | Reads the `set` messages of a `.fit` strength activity into `S.workouts`, source `'Garmin'`, through `fit-file-parser` (MIT, direct dependency since D7) | The Data & backup import sheet (`sheets.jsx` ImportSheet); `import-csv.js` has three `source === 'Garmin'` cases (a timed set, cardio detection) |
| FIT exercise names | `frontend/src/lib/fit-exercise-names.js` | Garmin's exercise category and name numbers to catalogue ids | `import-fit.js` |
| FIT export (#447) | `frontend/src/lib/fit-export.js` | A finished workout written as a `.fit` for Garmin Connect's Import Data | The workout detail sheet's share menu (`sheets.jsx`) |
| GPX, TCX and FIT activities | `frontend/src/lib/addon-activity.js`, `views/Addons.jsx` | A run or ride file becomes one `S.activities` entry (sport, minutes, km, start), deduplicated by a file fingerprint, through `@sports-alliance/sports-lib` | The Addons page (`/addons`); the e2e test `secondary-features.e2e.mjs` uploads a TCX |
| Apple Health export.xml | `frontend/src/lib/import-csv.js` parseBodyweight, `lib/activities.js` activitiesFromHealthExport | Weigh-ins (BodyMass records) and sport workouts from the export, scanned without a DOM | The body-weight import |
| Vitals model | `frontend/src/lib/vitals.js` | Sleep, resting HR, HRV and steps by day, with plausibility bounds and sleep merged as a union of time | `DailyFormCard.jsx`, `form-insights.js`, the check-in's sleep (`sheets.jsx`). **Nothing fills it any more:** its only source, `health-sync.js`, was removed, and `DailyFormCard`'s `setH` is never called, so on the web this code path is dead |
| Per-set heart rate | `frontend/src/lib/heart-rate.js` | Splits a session's HR samples into per-set avg/max | Also orphaned: its sample source was the removed `health-sync.js` |
| Leftovers | `views/Settings.jsx` (`garmin`, `watch`, `wear`, `zepp` summary keys), `views/settings-pages.js` (search keywords), comments naming `health-sync.js` | None: pages that no longer exist | Nothing |
| Docs | `docs/DATA_IMPORTS.md` (Garmin section), `docs/INTEGRATIONS.md` ("Watches and scales ... have no line to openGym"), `docs/FAQ.md`, `website/docs.html` | User guidance | |

What already syncs, so N23 can reuse it rather than add a parallel store:
`S.activities` (stamped map, `sync-merge.js` STAMPED_MAPS, removals stay removed), `S.bodyweight`
and `S.measurements` (body fat is the `bodyFat` field), and `S.workouts`. The recovery model reads
`activities` (`lib/recovery.js`). Vitals do **not** sync: `vitals.js` says they were kept on the
phone on purpose ("never reach a server").

## 2. Licences of what is used now

| Library | Licence | Installed size | Note |
|---|---|---|---|
| `fit-file-parser` 6.2.7 | MIT | 1.7 MB | Direct dependency (D7). Loaded lazily |
| `@sports-alliance/sports-lib` 23.12.0 | **AGPL-3.0** | 8.7 MB | Compatible with openGym's AGPL as a dependency, but it is the largest import dependency, and the brief prefers hand-written parsers. Loaded lazily by `addon-activity.js` |

## 3. Proposal: one model, every source an adapter

### 3.1 The common model (`frontend/src/lib/health-records.js`, pure, tested)

An adapter returns plain records; one merge step writes them into the stores that already exist.
No new parallel store for anything the app already keeps.

| Record | Fields | Lands in | Exists? |
|---|---|---|---|
| `session` | sport, start, duration, distance?, hr { avg, max }?, kcal?, source, id | `S.activities` (cardio) or `S.workouts` (strength sets, as O9 does) | Yes; `hr` and `kcal` are new optional fields |
| `hrSamples` | t, bpm list for one session | Summarised into the session's `hr`, and per set through `heart-rate.js` when it is a gym workout | Summary new; raw samples not stored (size) |
| `restingHr`, `hrv` (+ kind rmssd/sdnn), `sleep`, `steps` | per day | A new synced stamped map `S.vitals` (`'YYYY-MM-DD': { rhr, hrv, hrvKind, sleepMin, steps, src, _ts }`), read by `vitals.js` consumers, which come back to life | Model exists; storage and sync new |
| `weight` | day, time, kg | `S.bodyweight` through `weigh-ins.js` addWeighIn | Yes |
| `bodyFat` | day, percent | `S.measurements[].bodyFat` | Yes |

Every record carries `source` (`fit`, `gpx`, `tcx`, `apple`, `healthconnect`, `gadgetbridge`,
`csv`, `garmin-api`) and an `id` derived from the file's own identity (FIT `file_id` serial and
time created; GPX/TCX first point time and duration; Apple record type, start, end and source
name; the CSV row), hashed with the existing `hashId`. The same file imported twice makes no
duplicates, and a removed record stays removed (the stamp stays), as `activities.js` already does.

Sync: `vitals` joins `STAMPED_MAPS` in `lib/sync-merge.js` and `api/sync-stamps.js` together,
with the parity test extended. MCP's `state.js` gains a read of vitals later, read-only.

### 3.2 Adapters, in the order asked

Each is a pure function `(bytes | text, opts) -> { records, skipped, source }`, picked by a
`sniff()` on the file's first bytes, each with its own test file and fixtures.

1. **FIT.** Hand-write a decoder from the published FIT protocol description (definition and data
   messages, compressed timestamps, developer fields skipped): `file_id`, `session`, `lap`,
   `record` (HR, distance), `set`, `hrv`, `monitoring` (steps, resting HR), `sleep_level`.
   About 400 lines. It replaces both `fit-file-parser` and, with adapter 2, `sports-lib`; both
   stay until the new decoder reads the existing O9 fixtures the same way (a parity test), then
   are removed. Removing a dependency also needs your yes. Gadgetbridge's auto FIT export (which
   synthesises FIT for Xiaomi, Amazfit, Huawei and others) is read by this same adapter.
2. **GPX and TCX.** Hand-written with the browser's `DOMParser` (no dependency): track points,
   time, distance, HR from the Garmin TrackPointExtension and TCX `HeartRateBpm`.
3. **Apple Health export.xml.** Extend the existing streaming scan to `Workout`, `HeartRate`,
   `RestingHeartRate`, `HeartRateVariabilitySDNN`, `SleepAnalysis`, `StepCount`,
   `BodyFatPercentage`. Files reach hundreds of MB, so it stays a regex scan, never a DOM.
4. **Health Connect and Gadgetbridge.** Both export **SQLite**: Health Connect a zip holding an
   undocumented `health_connect_export.db`, Gadgetbridge a database file named `Gadgetbridge`.
   Reading them needs (a) unzip and (b) a SQLite reader. See decisions D13 and D14. Gadgetbridge
   users are covered sooner by adapter 1 and 2 through its FIT and GPX auto-export.
5. **CSV with column mapping.** The generic CSV reader in `import-csv.js` already finds a date and
   a weight; add a mapping step (pick which column is date, sport, minutes, HR, weight...) and
   remember the mapping per header signature.
6. **Garmin API, opt-in.** There is none to keep (section 1). See D15.

### 3.3 UI

One "Connect a watch or app" screen (Settings → Integrations opens it; the Data & backup import
and the Addons activity card link to it): pick the source, each with a one-line "how to export"
from the docs, then upload or drag a file, preview (counts per record kind, the date range, what
is new and what is already there), confirm. Imported sessions show in History and Stats like
today's activities; weight goes to body measurements; recovery and the Daily form card read
resting HR, HRV and sleep from `S.vitals`. All strings in the 25 packs, no em dashes.

### 3.4 Backward compatibility

- No migration. Existing `S.workouts` with source `'Garmin'`, `S.activities` from the Addons
  importer and Apple Health weigh-ins stay as they are; new fields are optional.
- Re-importing a file that was imported before N23 must not duplicate it: the FIT and GPX/TCX
  adapters derive the same ids the current importers use (`addon-activity.js` fingerprint,
  `import-fit.js` workout keys), pinned by a test.
- The Garmin `.fit` export (#447) is unchanged.
- Dead code (Settings summary keys, `health-sync.js` comments) is cleaned up in the commit that
  touches each file, not in a separate sweep.

## 4. Decisions for the owner

| # | Decision | Default if unanswered |
|---|---|---|
| D13 | Vitals were kept off the server on purpose. N23 asks them to sync. Sync daily aggregates only (rest HR, HRV, sleep minutes, steps; no raw samples) into `DATA_DIR`, with a "Keep vitals on this device only" switch? | Sync daily aggregates; the switch exists and is off |
| D14 | Health Connect and Gadgetbridge databases need unzip and SQLite. Options: hand-write a read-only SQLite reader from the public file format (no dependency, about 500 lines), or add `sql.js` (MIT, about 1 MB wasm). Unzip uses the browser's `DecompressionStream`, which Safari only has from 16.4: on Safari 15.5 the user unzips first | Hand-written reader; adapter 4 last; Safari 15.5 asks for the unzipped file |
| D15 | A Garmin cloud adapter needs Garmin's Connect Developer Program, which approves businesses, not individual self-hosters; unofficial login scraping breaks Garmin's terms and handles a password. Build it, or leave Garmin to its `.fit` files (USB copy, Export Original, or the account data export)? | Not built; Garmin users import `.fit` files. The `api/integrations/providers/` slot stays open if you obtain keys |
| D16 | Replace `sports-lib` (AGPL, 8.7 MB) and `fit-file-parser` with the hand-written FIT, GPX and TCX readers once they match on the same fixtures | Yes, after the parity test passes |
| D17 | Sample files to commit as fixtures: a Garmin strength `.fit` (still open as D5), a running `.fit`, a GPX and TCX with heart rate, an Apple Health `export.xml` excerpt, a Gadgetbridge database. Synthetic files are made from the specs meanwhile | Synthetic fixtures; acceptance waits for real files, as for O8 and O9 |

## 5. Plan once you say go

One commit per adapter, each test-first with the full verification (suite, build, Safari 15.5,
bundle budget, locales, api and mcp tests): (1) the model and `S.vitals` sync with parity,
(2) FIT, (3) GPX and TCX, (4) Apple Health, (5) CSV mapping, (6) the screen, (7) Health Connect
and Gadgetbridge per D14. Garmin API only if D15 says build.

## 6. As built (2026-12-08)

The owner said go; D13 to D17 were not answered, so each default holds: daily aggregates sync with
the device-only switch off by default (D13), a hand-written SQLite reader and the browser's own
decompression (D14), no Garmin cloud adapter (D15), sports-lib and fit-file-parser out of the app
(D16), synthetic fixtures until real files come (D17).

| Step | Commit subject | What it adds |
|---|---|---|
| 1 | Add the health-records model and a synced S.vitals map | `health-records.js`; `S.vitals` a stamped map on both sync sides (parity test) |
| 2 | Read FIT files with a hand-written decoder | `fit-decode.js`, `fit-health.js`; `import-fit.js` on the new decoder |
| 3 | GPX and TCX reader, sports-lib and fit-file-parser out of the app | `track-files.js`; both packages now dev dependencies for parity tests only |
| 4 | Apple Health export.xml reader | `apple-health.js`, streamed, workouts and vitals and weight |
| 5 | CSV through a column mapping | `health-csv.js`; the mapping is remembered per header |
| 6 | Connect a watch or health app screen | `health-import.js`, `HealthImportSheet.jsx`, the card, the Daily form card's vitals |
| 7a | Read-only SQLite reader and unzip | `sqlite-read.js` (table and index b-trees, overflow, WITHOUT ROWID), `unzip.js` (ZIP64, DecompressionStream) |
| 7b | Health Connect export adapter | `health-connect.js`; ids match the removed phone sync's, so nothing comes in twice |
| 7c | Gadgetbridge database adapter | `gadgetbridge.js`; activities, steps, resting HR, HRV, Garmin sleep stages, scales |
| 7d | Health Connect and Gadgetbridge in the import | zip and database files on the screen; a database of neither says so |
| 7e | One session when two sources hand over the same one | starts within two minutes and about the same length are one session |

Not confirmed against real files, and noted in the code where it matters: the shape of
Gadgetbridge's `SUMMARY_DATA` (read leniently), the file name of its export, the wording of the
Health Connect export menu across Android versions, and whether a Health Connect export can be
encrypted (an encrypted one reads as unreadable). An activity removed by the user has no start time
left, so the same activity from another source can come back as new.

