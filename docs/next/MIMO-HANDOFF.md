# MIMO handoff ledger: openGym engineering continuation

Repository: https://github.com/sorensadrgit-art/openGym
Owner: Soren
Continuation branch: `mimo/opengym-engineering-continuation`
Base: `claude/kind-ptolemy-8f24cy` at `9445c4a15e52fc0c77a8179ad8afb2485d837a3f`
Parent pull request: #244 (open, not draft, mergeable). **Not merged. The owner has not authorized merging.**

This ledger is the resume point for the next agent. Read it before touching code.

## 1. State recovered from the previous agent (verified 2026-12-09)

Every line below was checked against GitHub, not taken from the handoff note.

- PR #244 is still `OPEN`, not draft, `MERGEABLE`, `mergeStateStatus: CLEAN`, head `9445c4a15e52fc0c77a8179ad8afb2485d837a3f`.
  That SHA matches the recorded handoff head, so the handoff was accurate and the PR has not moved.
- The `Tests` and `Windows web acceptance` workflows are green on that SHA.
- The Codex review of `9445c4a` completed with **no findings**.
- The `CLA` workflow fails at startup (`startup_failure`, `pull_request_target`) on every run of this branch. It is
  not a code failure and does not gate the PR.
- `main` is protected: required status check `tests-ok`, `enforce_admins: true`, force-push disabled, deletions
  disabled, conversation resolution required. Nothing in this work may target `main` directly.
- No merge, no force-push and no write to `main` or to Claude's branch has been performed.

## 2. Local checkout shape (important, it is not a normal clone)

The working copy is a **blobless, sparse** clone:

    git clone --depth 1 --branch claude/kind-ptolemy-8f24cy --single-branch \
      --filter=blob:none --no-checkout <url> openGym

with `.git/info/sparse-checkout` set to:

    /*
    !/catalogue/media/

`catalogue/media` (190 MB, 13,109 files) is excluded because it cannot be fetched within this environment's
per-command time limit. Everything else, including `catalogue/exercises`, `catalogue/i18n`, `catalogue/photos` and
`catalogue/demos`, is present.

Two settings are required for a green baseline and must not be "fixed" in the repo:

- `core.autocrlf=false`. With CRLF checkout, generated-asset byte comparisons fail spuriously.
- Git Bash on `PATH` (`C:\Program Files\Git\bin`). `frontend/src/lib/api-base.test.js` spawns `sh`.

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

MCP, 1 failure: `EPERM` on `fs.watch` in `test/log-workout.e2e.test.js`.

Docker is not installed on this machine, so C22 is `BLOCKED_ENVIRONMENT`.

## 4. Task ledger

Statuses: `PENDING`, `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `READY_FOR_REVIEW`, `BLOCKED_OWNER`,
`BLOCKED_FIXTURE`, `BLOCKED_ENVIRONMENT`, `BLOCKED_REVIEWER`.

| ID | Task | Priority | Status | Notes |
|---|---|---|---|---|
| A01 | AI Coach progression rules (`ladder`, `distance`) in `api/coach/prompts/common.md` | S | PENDING | Confirmed gap: `api/coach/core/validate.js:49` lists `ladder` and `distance` in `POLICIES`, and `common.md` mentions neither. |
| A02 | Frontend integration contract reference drift | S | PENDING | Confirmed drift: the doc cites `api/server.js:2371-2378` for the 16 KiB body cap (line 83) but `readForm` is at `api/server.js:2389`. The doc is derived from `a4d830df7` (PR #172) and cites `file:line` throughout, so neighbouring references need checking. |
| A03 | Log from text: date handling | L | PENDING | `log-text.js` already parses localized and ISO dates (`dateOf`) and treats a date-only heading as the date. Still to verify: whether an explicit text date becomes the proposed workout date in `LogFromText.jsx`. |
| A04 | Log from text: timed holds and resistance bands | L | PENDING | Partly built. `log-text.js` reads `per side`/`each side`/`L … · R …` and bands **by the user's own band names**. It deliberately does not read a band that is not theirs, nor a timed hold per side. Those two are the open work. |
| A05 | Log from text: multiple sessions | L | PENDING | Partly built. A second dated heading is detected and shown as one `later` item instead of being merged. Reviewing and saving several sessions is the open work. |
| A06 | Development dependency advisories (`tar`, `glob`, `minimatch`) | M | PENDING | Not yet revalidated against current advisory data. |
| A07 | Legal wording drafts | M | PENDING | Review drafts only. Never publish or merge without owner approval. |
| A08 | Capabilities documentation, racket and ball sports CSV fix | M | PENDING | Confirmed gap: `docs/CAPABILITIES.md` does not mention the racket/ball fix, which is commit `9445c4a` itself. |
| B07-B15 | Product decisions | L | BLOCKED_OWNER | Investigate and prepare an approval packet; change no default behaviour. |
| C16-C23 | Real fixtures, devices, Docker, real Coach provider | L | BLOCKED_FIXTURE / BLOCKED_ENVIRONMENT | C22 is blocked: no Docker on this machine. |
| D24-D31 | Release and deployment preparation | L | BLOCKED_OWNER | `BACKEND_AND_FUNCTIONAL_WEB_BLOCKED` stands. No deployment, no DNS, no `vercel promote`, no tag. |
| E32-E38 | Human review and acceptance | L | BLOCKED_REVIEWER | No AI agent may declare these complete. |

## 5. Hard rules for whoever resumes

- Draft PRs on the fork only, always `--repo sorensadrgit-art/openGym`. Never merge; the owner merges.
- Never overwrite Claude's branch, force-push a shared branch, or write to `main`.
- Local-first, no telemetry, no third-party runtime calls (ADR 0008 exception for the Cloud edition only).
- iOS target is Safari 15.5; never weaken `check-bundle-syntax`.
- Training-logic changes need a unit test beside the code.
- A new `t()` string goes into every locale pack; pt-BR goes in `PT_BR_OVERRIDES`.
- Keep this ledger free of secrets, personal health data and infrastructure credentials.

## 6. Exact next task

Start with **A01**: read `api/coach/core/validate.js` and the progression implementation, then document the
exact accepted `ladder` and `distance` rule structures in `api/coach/prompts/common.md`, regenerate
`api/coach/core/prompts.js` with `node scripts/build-coach-assets.mjs`, and add a test that pins the prompt's
described rules to the validator's supported set.
