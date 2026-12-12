# MIMO handoff ledger: openGym engineering continuation

Repository: https://github.com/sorensadrgit-art/openGym
Owner: Soren
Branch: `mimo/final-release-gate`, cut from `main` at `68bbdd14` (PR #245 is **merged**)
Head at the time of writing: the commit that adds section 6d; see
[FINALIZATION-LEDGER.md](FINALIZATION-LEDGER.md) for the verified SHAs and gate results

This ledger is the resume point for the next agent. Read it before touching code.

## 1. Where things stand

- **PR #245 is merged.** `main` is at `68bbdd14b87471f025e230d9e33389e1287dd4ae`, which is the
  merge of #245 with thirteen commits on top of `cc5fb92d`. Nothing from this new branch is merged;
  only the owner merges.
- The owner has been active on this branch: PR #244 was merged into `main` (`ea66281c`), the legal
  drafts PR #246 was merged into this branch (`d2aa280a`), and PR #243 was merged into `main` and
  then into this branch. This branch was integrated with those, never force-pushed.
- Every recorded review conversation on #245 is resolved (23 at the time of the merge).
- Multi-session log-from-text saving and its reconciliation review are **implemented and shipped**,
  and are now covered by a permanent browser suite (`frontend/e2e/log-text-reconcile.e2e.mjs`).
- `main` is protected: required check `tests-ok`, `enforce_admins`, no force-push, conversation
  resolution required.

## 2. Local checkout shape

Blobless, sparse, depth-1 clone:

    git clone --depth 1 --branch <branch> --single-branch --filter=blob:none --no-checkout <url> openGym

with `.git/info/sparse-checkout` set to `/*` and `!/catalogue/media/`. `catalogue/media` (190 MB,
13,109 files) is excluded because it cannot be fetched within this environment's per-command time
limit. Because the clone is depth-1 there is no local `merge-base`; use `gh api .../compare/...`.

Three settings are required and must not be "fixed" in the repo:

- `core.autocrlf=false`, or generated-asset byte comparisons fail spuriously.
- Git Bash on `PATH` (`C:\Program Files\Git\bin`); `frontend/src/lib/api-base.test.js` spawns `sh`.
- A repo-local commit identity: `sorensadrgit-art` with the GitHub noreply address.

## 3. What this session changed

| Commit | What |
|---|---|
| `02dfe8b3` | Three review findings in the text reader: a note ending in the seconds syntax stays a note; an explicitly named unfamiliar-band exercise ends the exercise above it and starts its session; a skipped timed side keeps an unchecked placeholder so two logged sets stay two |
| `04ffd6c9` | `lib/log-text-sessions.js`: build one reviewed session, finish one the way a past session is finished, and save many in order with per-session reports, ids assigned before any write, and no duplicates on retry |
| `b6203160` | The Log all path in `sheets.jsx` and `LogFromText.jsx`: one submission saves every reviewed session, with a day check and same-day question per session, an in-flight guard, a summary, and the whole returned state applied (a rotation refill was being dropped) |
| `4ee764fe` | A set-only line with an unfamiliar band no longer closes the exercise it belongs to |
| `fec553ff` | A session already saved keeps its identity when the retained text is edited, so a retry cannot write it twice |
| `5552018e` | Docs: `CAPABILITIES.md` records the work as built, `DATA_IMPORTS.md` describes several sessions, and `docs/next/PHASE-B-C-PREPARATION.md` is new |
| `1a30f812` | The three Minor findings from the independent review |
| `213af6d2` | A corrected day follows its session when other sessions are removed from the text |
| `0581bce4` | A date choice survives edits to that session's sets, and a repaired failure is still saved after an orphan question |

## 4. Verification: exact commands and results

Run on Windows 10.0.26300, Node 24.23.0, with `C:\Program Files\Git\bin` prepended to `PATH`.

| Check | Command | Result |
|---|---|---|
| Frontend suite | `node node_modules/vitest/vitest.mjs run --maxWorkers=8` from `frontend/` | 978 files, **11,219 tests, 0 failed** |
| API suite | `npm test` in `api/` | 1,563 tests: 1,547 pass, **16 fail** |
| MCP suite | `npm test` in `mcp/` | 203 tests: 202 pass, **1 fail** |
| Production build | `npm run build` in `frontend/` | built, exit 0 |
| Safari 15.5 syntax | `node node_modules/vitest/vitest.mjs run scripts/check-bundle-syntax.test.mjs` | 8 passed |
| Locales | `node scripts/check-locales.mjs` | 25 locales, 6,159 keys each, in sync |
| Source strings | `node scripts/check-source-strings.mjs --strict` | 4,899 strings, all present |
| Coach assets | `node scripts/build-coach-assets.mjs --check` | in sync |
| API docs | `node scripts/build-api-docs.mjs --check` | in sync, 178 endpoints |
| Catalogue | `node scripts/catalogue/build.mjs --check` | 5,632 exercises, up to date |
| Dependency audits | `npm audit` in the root, `frontend/`, `api/`, `mcp/` | 0 vulnerabilities in each |
| Browser acceptance | Playwright against the built app, Chromium **and** WebKit | "Saved 2 of 2"; two separate workouts on the two days the text named |

The 16 API and 1 MCP failures are **environment-inherent on Windows**: POSIX file modes
(`0o600`/`0o700` reported as `0o666`), `SIGTERM`, unix domain sockets and POSIX path separators,
plus one test that reads `catalogue/media/NOTICE.md`, which this sparse checkout lacks. They are
green in CI on ubuntu. No test was weakened to hide them.

## 5. Reviews

- Five Codex P2 findings on this pull request (three on the reader, two on the multi-session save)
  were each fixed with a test that failed first. All their conversations are resolved.
- An independent review of the five commits found **no Critical or Important findings** and three
  Minor ones, all fixed in `1a30f812`: an edited already-saved session could be written twice, the
  pure save's rotation, target and day-plan effects had no regression pin, and failure reasons were
  shown in raw English.
- Three further Codex P2 findings arrived on the later commits and were fixed the same way, each
  with a failing test first: a set-only unfamiliar band line closing its exercise, a saved session
  losing its identity when the text is edited, and a corrected day being lost when other sessions
  are removed. All twelve review conversations on #245 are resolved.

## 6. Unresolved and known limits

- **A permanent e2e spec now covers the multi-session flow** (`frontend/e2e/log-text-reconcile.e2e.mjs`:
  twelve scenarios, Chromium and WebKit, persisted state asserted). `npm run test:e2e` still cannot
  run here because it stages `catalogue/media`; the suite is driven with
  `E2E_BASE_URL=http://localhost:4173 npx playwright test` against a local API and `vite preview`.
- **One start time and duration apply to every session** in a submission: they are the sheet's
  fields, not per-session fields.
- **An edited already-saved session is skipped, not updated.** The question says the saved workout
  stays as it is and the changed text is not saved again. Updating it in place would be a future
  improvement.
- Docker is not installed here, so C22 remains blocked.
- The Phase B decisions are unanswered and Phase C needs files, devices and a Coach provider.

## 6a. The reconciliation redesign (2026-12-09)

Two review findings showed that inferring session identity across edits is wrong in both directions:
a session could inherit another session's date correction, and a genuinely new session could be
silently skipped. The owner chose to stop inferring and ask.

- `826629de` — `frontend/src/lib/log-text-reconcile.js`: a registry of seen sessions with stable
  ids. A parsed session is matched automatically only when its whole content is identical to
  exactly one unclaimed registry entry; everything else is unmatched or ambiguous, carrying the
  candidate saved workouts. Decisions (new, replace a specific workout, skip), outcomes and a
  double-write check.
- `555d5dcb` — the UI: `LogPastWorkout` owns the registry; every unmatched or ambiguous session
  is reviewed before anything is written, with the existing and the edited workout side by side
  and what replacement does stated plainly; submission stays disabled until every decision is
  made; cancelling writes nothing; the summary reports new, replaced, unchanged, skipped and
  failed. Same-day questions and single-session importing are unchanged.
- `21ad4ea0` — a merge that keeps this redesign over the parallel fix `1f6d22c3`, while keeping
  that commit's guard in `log-text-sessions.js` that refuses a replacement whose target workout
  no longer exists.

Verified on the merged tree: 980 files, 11,273 tests, 0 failed; 25 locales, 6,173 keys in sync;
source strings clean; Chromium and WebKit both save a two-session first import with no unnecessary
prompts.

Known limits:

- The reconciliation review was not reached in a browser. On resubmission the same-day question
  comes first; the review is covered by 20 unit tests rather than by browser evidence.
- Date choices reconcile on the session's parsed days so that a correction survives edits to sets,
  load, note, name and picks, while submission identity is whole-content. This is a deliberate
  trade-off and is the one place where matching still looks at dates.
- All fourteen review conversations on #245 are resolved.

## 6b. The two open findings and the red required check (2026-12-10)

`c3c2f9a` failed the required check `Tests / frontend` with one unhandled error while all 11,273
tests passed, and Codex left two conversations open on the reconciliation redesign. `cc5fb92d3`
then passed every check without touching `Modals.jsx`: the error is a race, and it did not fire
on that run. `2157ec067` fixes all three on top of `cc5fb92d3`, each with a test that failed
first.

- `components/Modals.jsx`: the scroll-restore timer and frame are cancelled when Modals unmounts.
  Unmounting with a sheet open left the 350 ms timer armed; it then fired after the test
  environment was torn down (`window is not defined`) and failed the run. The file is unchanged
  from `main`: this was a latent race the longer suite hit, not a regression of this branch.
- `lib/log-text-reconcile.js` (Codex P1): a registry's ids carry a scope unique to it. The ids are
  workout ids and every import mounts its own registry, so a later import of the same text met
  the earlier one's `log-1` as already saved and wrote nothing while reporting it as saved.
- `sheets.jsx` (Codex P2): `cc5fb92d3` already validates the combined explicit and same-day
  targets at the commit and writes nothing on a conflict. On top of that, an explicit decision
  claims its workout first, a same-day pick that is gone or already claimed is dropped and asked
  again instead of being refused on every resubmission, a later same-day question no longer offers
  a workout another session is replacing, and a carried replace decision whose workout is gone is
  asked again.

Verified on `2157ec067` with `core.autocrlf=false` and Git Bash on `PATH`: 981 files, 11,286
tests, 0 failed; `npm run build` exit 0; 25 locales, 6,174 keys in sync; 4,913 source strings
present. The unhandled error did not reproduce in a local full run: the pull request's own
`frontend` check is the authority for it.

## 6c. The Codex findings that followed cc5fb92d3 (2026-12-10)

Codex reviewed `cc5fb92d3` and then each fix. Seven findings, each fixed with a test that failed
first, each conversation answered and resolved.

| Commit | Finding | Fix |
|---|---|---|
| `8a6d43cee` | A session saved with a corrected day lost its identity on the next submission | Identity is always the session as the text reads it; the correction always rides along as `heldIso` |
| `9a2ce4370` | An edited saved session was registered as seen before it was reconciled, so the review was bypassed | The sheet no longer writes to the workflow's registry; a submission reconciles against the identities the last one established, and asks when a saved session has left the text |
| `d865d21aa` | Correcting a saved session's day after a partial save was silently ignored | A saved row whose resolved day changed is asked about (replace, import as another, or leave), and counts as settled again only once saved on the day it resolves to |
| `182459312` | Cancelling the review still established the edited session's identity | The registry a submission would establish is held back until it commits; a cancelled review or same-day question leaves it as it was |
| `b3e147aec` | The review's comparison showed the text's day, not the corrected one | The workflow passes the resolved days into the review, which shows them in the heading and the comparison |
| `e36724d44` | A saved outcome outlived the workout it named, so a restored session was silently skipped | A row whose saved outcome names a workout that no longer exists is asked about, like a revised one |
| `ebec72d92` | A cancelled submission anchored the day it resolved to a replacement, overriding a later text-date change | Only a correction is anchored to the workout it replaces, and anchors are held back until the submission commits |

`9a2ce4370` changes behaviour the earlier tests pinned: when a saved session is no longer in the
text (removed or edited), every session that is not identical to a seen one goes through the
review. New sessions and repaired failures still import without asking when no saved session has
left the text. The owner chose that rule over asking on every resubmission.

Verified on `ebec72d92` with `core.autocrlf=false` and Git Bash on `PATH`: 981 files, 11,296
tests, 0 failed; `npm run build` exit 0; 25 locales, 6,174 keys in sync; 4,913 source strings
present. One local full run on this tree also showed a timing failure in an unrelated file
(`views/Trainer.test.jsx`, once with an unhandled rejection); it passes alone and did not recur.

## 6d. The release gate on `main` (2026-12-11)

Started from `main` at `68bbdd14`, not from the old branch: #245 is merged and carries thirteen
commits beyond `cc5fb92d`.

**Permanent browser acceptance.** `frontend/e2e/log-text-reconcile.e2e.mjs` drives the real UI and
asserts `localStorage['gym_state_v1'].workouts`, never a success message alone: initial multi-session
import, repeated submission, cancellation, skip, New through the review, explicit Replace selection,
mixed decisions, two sessions sharing a date, two sessions sharing an exercise, date-correction
isolation, a replacement target deleted while the review is open, and validation plus same-day
cancellation. 12 tests pass in Chromium and in WebKit.

**Independent review of `68bbdd14`** (identity integrity, sequencing, duplicate prevention,
cancellation, replacement ownership, date corrections) found three reproduced defects, each fixed
with a test that failed first (`src/sheets.backfill-cancel-trace.test.jsx`):

| Finding | What was wrong | Fix |
|---|---|---|
| Blocker | A cancelled same-day question left its `Replace` pick behind; the next submission applied it in silence and rewrote a saved workout nobody was asked about in the submission that did it | Same-day answers are held in `pendingSameDay`/`pendingSameDayFor` and only become the submission's own at the commit, like the registry and the corrections |
| Major | A cancelled same-day question left its day anchor in the committed corrections map, so a later replacement of that workout was written on a day the review never showed | The anchor is written to `pendingCorrections`, which a cancelled submission discards |
| Major | A corrected day was lost after an edit to the sets: the anchor was keyed by the replaced workout, which the commit deletes | At the commit the anchor moves onto the record the commit wrote, so a later replacement of that record still lands on the corrected day |

Verified on this branch with `core.autocrlf=false` and Git Bash on `PATH`: 982 files, 11,299 tests,
0 failed; `npm run build` exit 0; 25 locales, 6,174 keys in sync; 4,913 source strings present;
bundle-syntax 8 passed; coach assets and API docs in sync; 24 Playwright tests (12 Chromium,
12 WebKit) green.

**Open blockers, not code**: the `ironvane-preview` Cloudflare Worker is not in this repository and
no Cloudflare credentials or wrangler exist on this host, and the Phase B answer table in
[OWNER-DECISION-PACKET.md](OWNER-DECISION-PACKET.md) is still empty.

## 6e. Phase B: B11 and B07 (2026-12-11)

The owner answered two Phase B questions and authorized both, B11 first, through one shared
exclusion policy. Branch `mimo/phase-b11-b07`, stacked on the release-gate branch.

- **B11 KEEP-LOCAL** — `lib/stats-exclude.js` gains `excludedTotals`, the one read of what the
  statistics left out. The exercise's own history keeps its rep records and its hold, carry and
  cardio records, each block now labelled `Left out of statistics`; the policy is pinned end to end
  (`stats-exclude.policy.test.js`, `sheets.excluded-records.test.jsx`), including that no global
  record, ranking, Coach insight, trainer projection or statistical summary sees it.
- **B07 KEEP-DIVERGENT** — History is untouched; Stats shows only statistically eligible data and
  says what it left out: `Left out of statistics · N sets · volume` under the lifetime totals, and
  the same line beside any Recent workouts row that lost sets or volume to the exclusion.

An independent review of this branch returned **FAIL** with one Major and four Minor findings, all
fixed with tests that failed first:

| Finding | Fix |
|---|---|
| Major — the explanation line was gated on dropped sets, so an excluded exercise with warm-up-only rows (with "Count warm-ups in volume" on) dropped 300 kg and said nothing | The line now shows whenever sets **or** volume were left out, and prints only the parts that apply |
| Minor — a log the statistics emptied entirely showed no lifetime tile and no explanation | The tile renders when the counted total or the excluded sets or volume is non-zero |
| Minor — a row that kept some sets but lost others said nothing | The per-row note reads `excludedTotals(raw, [workout])` and appears whenever that workout lost sets or volume |
| Minor — the memo could go stale when only the warm-up or body-weight settings changed | The read is no longer memoised; it depends on those settings too |
| Minor — the helper claimed to be the whole History-to-Stats gap | The comment and the test now say "the difference this exclusion makes", since entries kept out of progression are dropped by the counted log without being one of these |

No new locale keys (existing translated strings only), no stored value changed. Browser acceptance
`frontend/e2e/stats-excluded.e2e.mjs`: 5 scenarios, green in Chromium and WebKit. All other Phase B
questions and Phase C stay on hold.

## 7. Next executable task

Nothing is executable without the owner. In order:

1. Confirm the required check `tests-ok` is green on the final head and that no conversation has
   been reopened. If a bot posts a new finding, fix it test-first as before.
2. Merge the release-gate pull request (owner only) and record its SHA in
   [FINALIZATION-LEDGER.md](FINALIZATION-LEDGER.md).
3. Deploy `main` to the `ironvane-preview` Worker once the owner supplies the Worker configuration
   and credentials; the validation list is in the ledger.
4. When the owner answers a question in [OWNER-DECISION-PACKET.md](OWNER-DECISION-PACKET.md),
   follow the sequence in [PHASE-B-C-PREPARATION.md](PHASE-B-C-PREPARATION.md). The suggested order
   starts with B11 and B07, which share the exclusion policy and are the smallest.
5. Phase C needs what that document lists: a complete Linux checkout, Docker, real devices, real
   export files, two disposable accounts and an authorized Coach provider.
