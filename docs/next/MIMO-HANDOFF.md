# MIMO handoff ledger: openGym engineering continuation

Repository: https://github.com/sorensadrgit-art/openGym
Owner: Soren
Continuation branch: `mimo/opengym-engineering-continuation`
Base: `claude/kind-ptolemy-8f24cy` at `9445c4a15e52fc0c77a8179ad8afb2485d837a3f`
Parent pull request: #244. **The owner merged it into `main` during this session** (merge commit `ea66281c`,
2026-12-09 16:23 UTC), so `main` now contains `9445c4a` and this branch's work is based on `main`.
This session's own work is **not** merged: it is in draft PR #245.

This ledger is the resume point for the next agent. Read it before touching code.

## 1. State recovered from the previous agent (verified 2026-12-09)

Every line below was checked against GitHub, not taken from the handoff note.

- PR #244 was `OPEN`, not draft, `MERGEABLE`, `mergeStateStatus: CLEAN`, head `9445c4a15e52fc0c77a8179ad8afb2485d837a3f`,
  matching the recorded handoff head. The owner merged it into `main` at 2026-12-09 16:23 UTC (merge commit
  `ea66281c`) while this session was running. `9445c4a` is now an ancestor of `main`.
- The `Tests` and `Windows web acceptance` workflows are green on that SHA.
- The Codex review of `9445c4a` completed with **no findings**.
- The `CLA` workflow fails at startup (`startup_failure`, `pull_request_target`) on every run of this branch. It is
  not a code failure and does not gate the PR.
- `main` is protected: required status check `tests-ok`, `enforce_admins: true`, force-push disabled, deletions
  disabled, conversation resolution required. Nothing in this work targets `main` directly.
- No merge, no force-push and no write to `main` or to Claude's branch has been performed.

## 2. Local checkout shape (important, it is not a normal clone)

The working copy is a **blobless, sparse, depth-1** clone:

    git clone --depth 1 --branch claude/kind-ptolemy-8f24cy --single-branch \
      --filter=blob:none --no-checkout <url> openGym

with `.git/info/sparse-checkout` set to:

    /*
    !/catalogue/media/

`catalogue/media` (190 MB, 13,109 files) is excluded because it cannot be fetched within this environment's
per-command time limit. Everything else, including `catalogue/exercises`, `catalogue/i18n`, `catalogue/photos` and
`catalogue/demos`, is present. Because the clone is depth-1 there is no local `merge-base`; use
`gh api repos/sorensadrgit-art/openGym/compare/...` to diff against `main`.

Three settings are required for a green baseline and must not be "fixed" in the repo:

- `core.autocrlf=false`. With a CRLF checkout, generated-asset byte comparisons fail spuriously.
- Git Bash on `PATH` (`C:\Program Files\Git\bin`). `frontend/src/lib/api-base.test.js` spawns `sh`.
- Local commit identity was set in this repo only: `sorensadrgit-art` with the GitHub noreply address.

## 3. Baseline at `9445c4a` (Windows 10.0.26300, Node 24.23.0, npm 12.2.3)

| Suite | Command | Result |
|---|---|---|
| Frontend | `node node_modules/vitest/vitest.mjs run --maxWorkers=8` from `frontend/` | 972 files, 11,057 tests, **0 failed** |
| API | `npm test` in `api/` | 1,562 tests: **1,546 pass, 16 fail** |
| MCP | `npm test` in `mcp/` | 203 tests: **202 pass, 1 fail** |

CI runs on ubuntu with Node 22 and a full checkout, where these suites are green. The local failures below are
**environment-inherent on Windows**. Do not weaken, skip or rewrite a test to hide them.

API, 16 failures, all explained:

- POSIX file modes: 6 tests assert `0o600`/`0o700` and Windows reports `0o666` (438 vs 384).
  `credential.test.js`, `durable.test.js`, `integrations.test.js`, `server-db-unreadable.test.js`,
  the folders-0700/files-0600 test, `trainers-core.test.js`.
- chmod-based unwritable data directory: 2 tests.
- `SIGTERM` and socket-drain ops drills: 3 tests.
- Unix domain sockets (`recover.js`, the admin socket): 2 tests.
- POSIX path separators in the Dockerfile COPY check: 2 tests (`dockerfile-copy.test.js`).
- `proxy-secret-deployment.test.js`: 1 test reads every tracked text file, including
  `catalogue/media/NOTICE.md`, which this sparse checkout does not have.

MCP, 1 failure: a POSIX permission test plus `EPERM` on `fs.watch`. No `mcp/` file was changed by this session.

Docker is not installed on this machine, so C22 is `BLOCKED_ENVIRONMENT`.

## 4. What this session changed

All work is on `mimo/opengym-engineering-continuation`, built on `9445c4a`. Nothing from this session has been
merged: it is in draft PR #245, based on `main`. The legal drafts are in the separate draft PR #246.

| Task | Status | Commit | Evidence |
|---|---|---|---|
| A01 Coach `ladder` and `distance` rules | TESTED | `441e259` (merged `9214ab3`) | `api/test/prompts.test.js` 4/4 pass; `build-coach-assets --check` in sync; the new assertions were shown to fail against the pre-change prompt |
| A02 `readForm` pointer | TESTED | `ec31a05` (merged `3b5301f`) | `readForm` verified at `api/server.js:2389`, cap at 2390; every neighbouring pointer inventoried and still true |
| A03 date written in the text | TESTED | `651b402` (merged `3f449f8`) | two new wiring tests in `sheets.backfill.test.jsx`; the confirmed day reaches `beginBackfill` and the same-day question is asked about that day |
| A04 holds per side and unfamiliar bands | TESTED | `651b402` | 7 hold tests and 6 band tests; unknown bands stay kind `unknown` with `bandNames`, nothing created silently |
| A05 several sessions | IMPLEMENTED, partly open | `651b402` | sessions split, reviewed on tabs, each corrected and continued on its own. **Not done: one submission that saves every session** (see section 7) |
| A06 dependency advisories | TESTED | `52deb4e` | `npm audit` reports 0 in root, `frontend/`, `api/`, `mcp/`; `tar`, `glob`, `minimatch` are in none of the four lockfiles. No dependency or lockfile changed |
| A07 legal wording | READY_FOR_REVIEW | `a28b0f2` on `mimo/a07-legal-drafts` | 657-line review draft, bannered not in force. **Deliberately not merged and not published** |
| A08 capabilities ledger | TESTED | `ec31a05` | racket and ball CSV fix documented from `lib/health-csv.js` and its regression test |
| Phase B decision packet | READY_FOR_REVIEW | `8f9c0fb` | `docs/next/OWNER-DECISION-PACKET.md`, B07 to B15 with file:line citations |

Verification on the merged branch (`3f449f8`):

- Frontend: 972 files, **11,099 tests, 0 failed** (baseline 11,057 plus 42 new).
- API: 1,563 tests, 1,547 pass, **16 fail** (the same environment-inherent set; one test added, none lost).
- MCP: 203 tests, 202 pass, 1 fail (unchanged from baseline, no `mcp/` file touched).
- `check-locales.mjs`: 25 locales, 6,154 keys each, in sync. `check-source-strings.mjs --strict`: 4,894 strings, all present.
- `npm run build`, the Safari 15.5 bundle-syntax test, `build-coach-assets --check`, `build-api-docs --check` and
  `catalogue/build.mjs --check` all pass.

## 5. Task ledger

Statuses: `PENDING`, `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `READY_FOR_REVIEW`, `BLOCKED_OWNER`,
`BLOCKED_FIXTURE`, `BLOCKED_ENVIRONMENT`, `BLOCKED_REVIEWER`.

| ID | Task | Priority | Status | Notes |
|---|---|---|---|---|
| A01 | AI Coach progression rules | S | TESTED | done |
| A02 | Frontend integration contract | S | TESTED | done |
| A03 | Log from text: date handling | L | TESTED | done |
| A04 | Log from text: holds and bands | L | TESTED | done |
| A05 | Log from text: several sessions | L | IMPLEMENTED | review and per-session logging done; one submission that saves all sessions is open |
| A06 | Dependency advisories | M | TESTED | no change needed |
| A07 | Legal wording drafts | M | READY_FOR_REVIEW | owner approval required before anything is published |
| A08 | Capabilities documentation | M | TESTED | done |
| B07-B15 | Product decisions | L | BLOCKED_OWNER | packet prepared; no default behaviour changed |
| C16-C23 | Real fixtures, devices, Docker, real Coach provider | L | BLOCKED_FIXTURE / BLOCKED_ENVIRONMENT | C22 blocked: no Docker on this machine |
| D24-D31 | Release and deployment preparation | L | BLOCKED_OWNER | `BACKEND_AND_FUNCTIONAL_WEB_BLOCKED` stands. No deployment, no DNS, no `vercel promote`, no tag |
| E32-E38 | Human review and acceptance | L | BLOCKED_REVIEWER | no AI agent may declare these complete |

## 6. Hard rules for whoever resumes

- Draft PRs on the fork only, always `--repo sorensadrgit-art/openGym`. Never merge; the owner merges.
- Never overwrite Claude's branch, force-push a shared branch, or write to `main`.
- Local-first, no telemetry, no third-party runtime calls (ADR 0008 exception for the Cloud edition only).
- iOS target is Safari 15.5; never weaken `check-bundle-syntax`.
- Training-logic changes need a unit test beside the code.
- A new `t()` string goes into every locale pack; pt-BR goes in `PT_BR_OVERRIDES`.
- Keep this ledger free of secrets, personal health data and infrastructure credentials.

## 7. Exact next task

**Finish A05's save path.** Sessions are parsed and reviewed on tabs, and each one continues through the existing
single-session flow, so each still needs its own Continue and Finish. What is missing is one submission that saves
every session: `sheets.jsx` `LogPastWorkout` has to iterate the payload's `sessions`, asking the same-day question
per session, saving each through the existing `completeBackfill`/`stampWorkout` path, and reporting a session that
failed without losing it or duplicating one already saved. Only one `active` session exists at a time, so this is a
flow change, not a loop.

After that, the owner decisions in `docs/next/OWNER-DECISION-PACKET.md` are the next gate.
