# Feature inventory — 2026-12-11 (revised after independent review)

An honest map of what IronVane can do, what is merged, what is deployed, and what has actually been
accepted. Written against `main`, with the deployed `ironvane-preview` build and the open pull
requests.

**The three states are not the same, and this document keeps them apart:**

- **Merged** — the code is in `main`.
- **Deployed** — the code is in the `ironvane-preview` Worker a person can open.
- **Accepted** — someone ran it against a real environment and signed it off.

Nothing here claims hosted or production acceptance. None has been granted.

## 1. Baseline (re-anchored 2026-12-11, after the merges)

| Item | Value | Evidence |
|---|---|---|
| `main` | `8a66068c` — the merge of PR #250 (2026-12-11 19:49 UTC) | `gh api .../commits/main` |
| Merged today | #247 → `f5bc2df9` (17:19 UTC); #248 → `ee115371` (17:47 UTC); #250 → `8a66068c` (19:49 UTC) | `gh pr view` for each |
| Open pull requests | #249 (this document) and #251 (the Phase B implementation plans, draft) | `gh pr list` |
| CI on `main` @ `ee115371` | `Tests` success, `Windows web acceptance` success, `tests-ok` pass | `gh run list --branch main` |
| Deploy workflows on that merge | `Deploy demo to GitHub Pages`, `Publish Docker images`, `Mirror to GitLab` — all **skipped** | same |
| Service versions | api `gym-api` 1.4.5, mcp `opengym-mcp` 0.4.0, frontend `opengym-frontend` 1.4.5 | `package.json` in each |
| Deployed preview | `https://ironvane-preview.sorensadr.workers.dev/` live; `/api/health` → `{"ok":true,"writable":true}` | fetched |
| Deployed revision | **Unknown and not attributable to a commit.** The served build falls in the bracket **2026-12-08 18:02 UTC → 2026-12-09 03:52 UTC**, dated by its locale content | see §3 |
| Automated review service | **Absent.** `Devin Review` reports success but its own message reads "Full review skipped: trial expired and no credits remaining" | check rollup |

## 2. Classification

| Class | Meaning |
|---|---|
| **Implemented and verified** | Merged, covered by tests that pass on the current head, and exercised in a real browser where it is a screen |
| **Implemented but not deployed** | Merged and not in the `ironvane-preview` build |
| **Implemented but not accepted** | Merged and tested, but never run against a hosted environment, real identity provider, real device or real export file |
| **Partially implemented** | The code does less than the documentation or the UI implies |
| **Broken** | Demonstrated wrong behaviour |
| **Disabled intentionally** | Off by default by design |
| **Missing** | Described somewhere, not present in the code |
| **Owner-blocked** | Waiting on an owner decision, a credential or an environment |

## 3. What is deployed versus merged

The deployed build carries none of the markers merged since 2026-12-09. This was checked against
**all 191 served assets** — 116 application chunks, the 73 lazily-loaded locale chunks the i18n chunk
imports, and `index.html` — not only the two entry bundles:

- absent: `data-log-decisions`, "Review the import", "Log all workouts", "Left out of statistics" (0 occurrences each)
- present: "Rep records" (27 files)
- positive controls that would have survived minification had they existed: 45 `data-*` attributes,
  plus "Warm-up", "Superset" and "Workout complete", all survive in the deployed sheets chunk.

Two of those four markers are locale strings, so they live in the lazy locale chunks rather than in
the entry bundles; the search covered both.

Dating the build by its locale content puts it between **2026-12-08 18:02 UTC** (it has "Rep
records", added `584a6be7`) and **2026-12-09 03:52 UTC** (it lacks "Left out of statistics", added
`00120448`). No commit can be named.

Everything merged after that bracket is **implemented but not deployed**:

| Merged in | What it added | Deployed? |
|---|---|---|
| #242 (2026-12-09) | Log from text; programme weeks by sessions; leave an exercise out of statistics (R10) | No |
| #243 (2026-12-09) | IronVane adaptive navigation, dashboard and accessible discovery | No |
| #244 (2026-12-09) | Round 3 phase 15: laps, gear, upload address, gap fixes, capability map | No |
| #245 (2026-12-10) | Coach progression rules, log-from-text dates/holds/bands/sessions, the explicit-decision reconciliation | No |
| #246 (2026-12-09) | Legal wording review drafts | No |
| #247 (2026-12-11) | A cancelled same-day answer belongs to its submission; the permanent reconciliation browser suite | No |
| #248 (2026-12-11) | B11 KEEP-LOCAL and B07 KEEP-DIVERGENT through one exclusion policy | No |
| #250 (2026-12-11) | The exclusion contract (`docs/EXCLUSION-CONTRACT.md`) and copy that states it accurately, in all 25 packs | No |

## 4. Capability areas

The areas follow `docs/CAPABILITIES.md` §2. "Tests" means suites that exist and pass on the current
head; it is not a claim of acceptance.

| Area | Class | Notes |
|---|---|---|
| 2.1 Accounts and sign-in | Implemented, **not accepted** | Sign-up, sign-in, sessions and guest adoption exist and are covered by `cloud/account.e2e.mjs` and the `server-*` suites against fixture identity. Real email and OIDC delivery have never run. |
| 2.2 Workouts and logging | Implemented and verified | Core log, finish, backfill, log-from-text with multi-session import and explicit reconciliation. `log-text-reconcile.e2e.mjs` (12 scenarios) passed in Chromium and WebKit on #247's head, now merged. |
| 2.3 Routines, plans and programmes | Implemented, **partly accepted** | Plans, programmes and weekly sets are covered; B09 (shared variants) and B10 (programme weeks by sessions) are owner-blocked decisions. |
| 2.4 Exercises and catalogue | Implemented and verified | 5,632 exercises in the generated data, in sync. The `catalogue` CI job is path-filtered and has not run green in the last 40 runs, so this rests on the committed data rather than on CI. |
| 2.5 Statistics and records | Implemented and verified | The exclusion is applied on every statistics and record surface. History, the exercise's own sheet, progression and recovery are unchanged **by design** — that contract is now written down in `docs/EXCLUSION-CONTRACT.md` (#250). |
| 2.6 Body | Implemented, not accepted | Weigh-ins, measurements, progress photos; no real device. |
| 2.7 Nutrition | Implemented, **disabled intentionally** | The only `optIn` module; off by default. |
| 2.8 Recovery and readiness | Implemented, not accepted | |
| 2.9 Health and activities | Implemented, not accepted | Importers have only synthetic fixtures; Health Connect column names are still inferred. |
| 2.10 Import, export, backups | Implemented, partly accepted | Backup export/import round trip is browser-covered; real third-party export files have never been run. |
| 2.11 Sync and offline | Implemented, **not accepted** | Cross-device sync, conflict merge and offline reconnection have never run against a hosted environment with two real accounts. |
| 2.12 AI Coach | Implemented, **not accepted** | The `coach` module is **on by default** — only `nutrition` sets `optIn`. What is unavailable without a credential is the Coach *provider* (status returns 503 `off`). One synthetic local provider call is the only live evidence. |
| 2.13 MCP server | Implemented, not accepted | 23 tools (15 read, 8 write); `mcp/src/tools.js` holds 12, the rest are in `plan-tools.js`, `assistant-tools.js`, `write-tools.js`, `routine-tools.js`. The container is off by default. |
| 2.14 Tokens, integrations, calendar, webhook, WebDAV | Implemented, not accepted | |
| 2.15 Notifications | Implemented, not accepted | |
| 2.16 Internationalisation | Implemented and verified | 25 locale packs, 6,174 keys in sync; 4,913 source strings present. The source-string step is labelled "report only" in CI, so it would not fail a build. |
| 2.17 Accessibility | Implemented, partly accepted | axe checks run inside the e2e suite; no assistive-technology session has ever been run. |
| 2.18 Learning and beginner help | Implemented and verified | Tour, starter cards, glossary and help have direct browser coverage. |
| 2.19 Self-hosting and deployment | **Owner-blocked** | The deployed preview is behind `main`, no deploy ran from the merges, and no one currently holds the credentials to deploy it: `cloudflare/wrangler.jsonc` names only the `opengym` failover Worker, and `MIMO-HANDOFF.md` records that the `ironvane-preview` configuration and Cloudflare credentials are missing. |
| 2.20 Security and privacy controls | Implemented, not accepted | |
| 2.21 Quality gates | Implemented and verified | Full suite, bundle syntax, locales, source strings, generated assets, audits. |

## 5. Routes (from `frontend/src/App.jsx`)

33 route declarations. Module-gated ones are shown with their gate.

| Route | Gate |
|---|---|
| `/home`, `/plan`, `/plan/r/:id`, `/plan/programmes`, `/plan/prog/:id`, `/workout`, `/stats`, `/history`, `/library`, `/muscles`, `/structural-balance`, `/tools`, `/start`, `/learn`, `/journal`, `/addons`, `/connect/:id`, `/assistants`, `/settings`, `/app-help`, `/settings/:page` | none |
| `/checkin` | module `checkin` |
| `/community` | module `community` |
| `/progress-photos`, `/measurements` | module `body` |
| `/nutrition` | module `nutrition` (opt-in, off by default) |
| `/coach`, `/coach/intake`, `/coach/proposal` | module `coach` (on by default) |
| `/admin` | signed-in admin only |
| `/trainer`, `/trainer/m/:id` | signed in |
| `*` | redirects to `/home` |

## 6. Modules

**14** in `frontend/src/lib/modules.js`: `effort`, `plates`, `strength`, `videos`, `checkin`,
`bodyfocus`, `body`, `nutrition` (the only opt-in), `health`, `motivation`, `coach`, `integrations`,
`community`, `seasonal`. Off hides surfaces and pauses what they would send; it never deletes data.

## 7. Documentation drift

| Document | Drift |
|---|---|
| `docs/acceptance/RELEASE_BLOCKERS.md` | Dated 2026-12-05; still describes that day's publication candidates. Its verdict ("hosted and production acceptance not granted") is still correct. |
| `docs/acceptance/FEATURE_TEST_MATRIX.md` | Its hash-route list contains **one** route, `/coach/setup`, that `App.jsx` no longer declares. It is otherwise current. |
| `docs/acceptance/API_COVERAGE.md` | It states "175 HTTP operations across 162 paths" and that the generated reference reports 182 entries. The generated `website/api.html` reports 178 endpoints and 46 schemas. It also calls `docs/api/endpoints.json` the canonical inventory — that file holds **171 endpoints over 158 paths** (`generated_from: a4d830df7`) and is **not** covered by the CI check, which validates only `website/api.html`. Four counts, one of them stale and unpoliced. |
| `docs/acceptance/API_COVERAGE.md` | "Final regression — PENDING (orchestrator)" is still open. |
| `docs/next/FINALIZATION-LEDGER.md`, `MIMO-HANDOFF.md` | They record the deployment gap — the missing `ironvane-preview` configuration and the absence of Cloudflare credentials — but not the build-age drift in §3. |

## 8. Drift that CI will not catch

- `docs/api/endpoints.json` — stale, called canonical by `API_COVERAGE.md`, and outside every check.
- The `catalogue` job — path-filtered, and it has not run green in the last 40 runs.
- The source-string check — labelled "report only", so it cannot fail a build.

## 9. A CI flake worth recording

On #248's head the first two attempts at `e2e (4)` were **cancelled at the job's 20-minute
`timeout-minutes`** (`.github/workflows/test.yml:297`). The step that hung was
`npx playwright install --with-deps chromium webkit`: 16m44s on the first attempt (the log stuck at
`Downloading WebKit 27.2`) and 19m48s on the second, against 34–44 seconds on the other shards. No
test failed — on the first attempt every test that ran had passed, including all five
`stats-excluded.e2e.mjs` scenarios — and on the second the test step was skipped because the
install consumed the budget. The third attempt installed normally and the shard passed in 7m35s.
The workflow was not modified.

## 10. What is not accepted, and why

- **Hosted acceptance has never run**: no disposable accounts on an isolated host, no real email or
  OIDC, no two-device sync, no real export files, no MCP tools against a hosted API.
- **No physical device** has been used: no real iPhone, no real Android, no assistive technology.
- **No production promotion**: `RELEASE_BLOCKERS.md`'s verdict stands.
- **The deployed preview cannot be used as evidence of the current code**, because it predates all
  the work in §3.

## 11. Next actions, in order

| # | Action | Owner | Blocked on |
|---|---|---|---|
| 1 | Redeploy `ironvane-preview` from a known SHA | owner | the Worker configuration and Cloudflare credentials |
| 2 | Decide the four product-policy questions in the replacement-lineage design | owner | — |
| 3 | Stand up hosted acceptance with disposable accounts | owner | an environment decision |
| 4 | Reconcile the four API counts and either regenerate or drop `docs/api/endpoints.json` | agent | — |
| 5 | Remove `/coach/setup` from `FEATURE_TEST_MATRIX.md` or restore the route | agent | — |
| 6 | Make the `catalogue` job run, or record that catalogue drift is unpoliced | owner | — |