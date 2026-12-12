# Phase B and Phase C preparation

Written at the end of the Phase A work on `mimo/opengym-engineering-continuation`. Nothing here
approves anything: every Phase B item starts only after the owner answers its question in
[OWNER-DECISION-PACKET.md](OWNER-DECISION-PACKET.md). Phase C lists what must exist before its
acceptance can run.

## Status (2026-12-11)

- PR #245 is **merged**; `main` is at `68bbdd14`. Log-from-text multi-session saving and its
  explicit-decision reconciliation are shipped, and are covered by the permanent browser suite
  `frontend/e2e/log-text-reconcile.e2e.mjs` (12 scenarios, Chromium and WebKit, persisted state).
- The release-gate round that followed (branch `mimo/final-release-gate`) fixed three reproduced
  findings from an independent review of `main`; see [FINALIZATION-LEDGER.md](FINALIZATION-LEDGER.md).
- **No Phase B item is approved**: the answer table in the packet is still empty. Nothing below has
  been started, and no approved feature work is mixed into the release stabilization.
- Phase C still needs everything the table at the end of this document lists.

## A lesson from Phase A that shapes Phase B

The log-from-text reconciliation was rewritten to stop inferring identity and ask instead, because
two rounds of inference produced four review findings. Any Phase B item that would have to guess
what a person meant (B09 variants in a shared link, B10 sessions completing a week, B11 records of
excluded exercises) should prefer an explicit choice or a deterministic rule over a heuristic. If a
heuristic seems unavoidable, that is the signal to ask the owner which rule they want.

## Phase B: implementation sequence once a decision is approved

Each entry is the order to work in, the files it touches and what must not change. Read the
packet's section for the decision first: it carries the verified current behaviour and the exact
question.

### B07 Stats versus History

1. Add the recorded-versus-counted distinction where Stats aggregates a workout, not in the view.
2. Surface an exclusion line where a workout contributes nothing to a counted total.
3. Tests beside each aggregation helper; a workout with a left-out exercise is the fixture.
Must not change: what History records, or any stored value.

### B08 Gear lifespan in hours

1. Extend the gear record with an optional duration expectation, stamped like the rest of the map.
2. Teach `lib/gear.js` and `lib/gear-totals.js` to sum time as well as distance, without changing
   existing totals or stored values.
3. Pickers and the gear sheet, then import/export and the MCP schema, then both sync sides.
4. Parity test for anything that exists twice on purpose.

### B09 Shared routine variants A to D

1. Version the shared format; readers must accept the old shape unchanged.
2. Carry every variant through plan files, share links and the print template.
3. Measure link size before choosing what a link may carry.
Must not change: a reader that silently drops variants B to D.

### B10 Programme weeks counted by sessions

1. Keep the current rule as the default for every existing programme.
2. Add the session-based rule behind an explicit setting or a migration the owner approves.
3. Cover repeated, skipped, substituted and rescheduled sessions, and legacy programmes.

### B11 Records for excluded exercises

1. Write the policy once, in one helper, and route every surface through it.
2. Then the share card, workout card, print, Coach insights, trainer projections and exports.
3. A historical record may stay visible as a fact; it must not reach a global PR or a ranking.

### B12 Imported runs and monthly workout goals

1. Classify imported and manual activities where goals are counted.
2. Keep strength goals separate from an all-activity target unless the user chooses otherwise.
3. Prove no double credit for one activity.

### B13 Uploaded activity titles

1. Read a valid GPX or TCX activity name as a proposed title; fall back to the localized label.
2. Treat the name as untrusted display text.
3. Respect a title the user edited and the existing deduplication.

### B14 Dead code and legacy data

Each candidate is its own change with its own rollback: `finishWorkoutNow`, `lib/anim-quality.js`,
the "Ended by itself" label (note: the packet found it still renders on legacy records), the
test-only exports, legacy `watch-<uid>.json`, legacy bearer sessions. Nothing is deleted until the
owner says so for that item.

### B15 Decisions that stay closed

D19 and the reviewer for common-mistakes text (R11 stays blocked), media licensing and delivery for
a paid build, Supabase project, Stripe, pricing, and any rehabilitation functionality. Do not
invent a reviewer, a price or a consent.

### Suggested order

B11 and B07 first (they share the exclusion policy and are the smallest), then B13, B12, B10, B08,
B09, and only then B14 items one at a time.

## Phase C: what the environment must provide

| Need | Why | What exists today |
|---|---|---|
| A complete Linux checkout, including `catalogue/media` | Docker, the full e2e suite and anything that reads the media tree | CI on ubuntu runs the suites and the e2e shards on every push; this Windows host has a sparse checkout without `catalogue/media` |
| Chromium and WebKit | Browser acceptance, including the accessibility baseline | Both are installed here through Playwright and were run against the built app in this session |
| Docker | C22, the real containers | Not installed on this host; not attempted |
| A real iPhone and a real Android phone | C19, physical Safari and Chrome | Not available |
| Real export files: Flex `graphs.csv`, Garmin strength `.fit`, Health Connect export, Gadgetbridge database, a running `.fit`, GPX or TCX with heart rate, an Apple Health excerpt | C16 and C17, importer acceptance | Synthetic fixtures only; Health Connect lap table and column names are still inferred |
| Two disposable accounts on an isolated host | C20 and D25, sync and hosted QA | Not run |
| An authorized Coach provider and credentials | C23 | Not run; the harness exists |

## What this host could not do

- The 16 API and 1 MCP failures here are environment-inherent (POSIX file modes, SIGTERM, unix
  domain sockets). They are green in CI on ubuntu. No test was weakened to hide them.
- `npm run test:e2e` was not run locally: it stages `catalogue/media`, which this checkout omits.
  The equivalent Linux evidence is the CI e2e shards.
- Docker was not available, so C22 remains blocked.
