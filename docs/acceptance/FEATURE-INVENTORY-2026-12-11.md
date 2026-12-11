# Feature inventory — 2026-12-11 (revised after independent review)

An honest map of what IronVane can do, what is merged, what is deployed, and what has actually been
accepted. Written against `main`, with the deployed `ironvane-preview` build and the open pull
requests.

**The three states are not the same, and this document keeps them apart:**

- **Merged** — the code is in `main`.
- **Deployed** — the code is in the `ironvane-preview` Worker a person can open.
- **Accepted** — someone ran it against a real environment and signed it off.

Nothing here claims hosted or production acceptance. None has been granted.

## 1. Baseline (2026-12-11 audit snapshot)

The table preserves the audit snapshot at `ee115371`; it is not a live PR or CI status list.

| Item | Value | Evidence |
|---|---|---|
| `main` | `ee115371` — the merge of PR #248 (2026-12-11 17:47 UTC) | `gh api .../commits/main` |
| Merged today | #247 → `f5bc2df9` (17:19 UTC); #248 → `ee115371` (17:47 UTC) | `gh pr view 247`, `gh pr view 248` |
| Open pull requests | #249 (this document, draft) and #250 (the exclusion contract and its copy, draft, head `af32e5f0`) | `gh pr list` |
| CI on `main` @ `ee115371` | `Tests` success, `Windows web acceptance` success, `tests-ok` pass | `gh run list --branch main` |
| Deploy workflows on that merge | `Deploy demo to GitHub Pages`, `Publish Docker images`, `Mirror to GitLab` — all **skipped** | same |
| Service versions | api `gym-api` 1.4.5, mcp `opengym-mcp` 0.4.0, frontend `opengym-frontend` 1.4.5 | `package.json` in each |
| Deployed preview | `https://ironvane-preview.sorensadr.workers.dev/` live; `/api/health` → `{"ok":true,"writable":true}` | fetched |
| Deployed revision | **Unknown and not attributable to a commit.** The sampled assets lack markers introduced by 2026-12-09 03:52 UTC; no supported lower bound | see §3 |
| Automated review service | **Absent.** `Devin Review` reports success but its own message reads "Full review skipped: trial expired and no credits remaining" | check rollup |

## 2. Classification

| Class | Meaning |
|---|---|
| **Implemented and verified** | Merged, covered by tests that pass on the current head, and exercised in a real browser where it is a screen |
| **Implemented but not deployed** | Merged and not in the `ironvane-preview` build |
| **Implemented but not accepted** | Merged and tested, but current-revision acceptance against the relevant hosted environment, identity provider, device or export file is outstanding |
| **Partially implemented** | The code does less than the documentation or the UI implies |
| **Broken** | Demonstrated wrong behaviour |
| **Disabled intentionally** | Off by default by design |
| **Missing** | Described somewhere, not present in the code |
| **Owner-blocked** | Waiting on an owner decision, a credential or an environment |

## 3. What is deployed versus merged

The sampled deployed build lacks the four selected feature markers merged since 2026-12-09. This was checked against
**all 191 served assets** — 116 application chunks, the 73 lazily-loaded locale chunks the i18n chunk
imports, and `index.html` — not only the two entry bundles:

- absent: `data-log-decisions`, "Review the import", "Log all workouts", "Left out of statistics" (0 occurrences each)
- present: "Rep records" (27 files)
- positive controls that would have survived minification had they existed: 45 `data-*` attributes,
  plus "Warm-up", "Superset" and "Workout complete", all survive in the deployed sheets chunk.

Two of those four markers are locale strings, so they live in the lazy locale chunks rather than in
the entry bundles; the search covered both.

The positive control "Rep records" already exists in `d01a286a` (the parent of `584a6be7`,
`frontend/src/locales/fr.js:4905`); `584a6be7` instead adds "Best e1RM ever". The positive
control therefore cannot establish a December 8 lower bound. Absence of "Left out of statistics"
(introduced in `00120448`, 2026-12-09 03:52 UTC) is evidence that the sampled build lacks that
marker, not proof of an exact deployment date or commit. The lower bound remains unknown.

The audit identifies the following merged changes as not evidenced in the sampled deployment.
Missing markers directly support the corresponding feature gaps; other entries require exact-revision
provenance or feature-specific hosted verification rather than inference from a date bracket:

| Merged in | What it added | Deployment evidence |
|---|---|---|
| #242 (2026-12-09) | Log from text; programme weeks by sessions; leave an exercise out of statistics (R10) | Exclusion marker absent; other features unverified |
| #243 (2026-12-09) | IronVane adaptive navigation, dashboard and accessible discovery | Unverified |
| #244 (2026-12-09) | Round 3 phase 15: laps, gear, upload address, gap fixes, capability map | Unverified |
| #245 (2026-12-10) | Coach progression rules, log-from-text dates/holds/bands/sessions, the explicit-decision reconciliation | Reconciliation markers absent; other features unverified |
| #246 (2026-12-09) | Legal wording review drafts | Unverified |
| #247 (2026-12-11) | A cancelled same-day answer belongs to its submission; the permanent reconciliation browser suite | Unverified |
| #248 (2026-12-11) | B11 KEEP-LOCAL and B07 KEEP-DIVERGENT through one exclusion policy | Unverified |

## 4. Capability areas

The areas follow `docs/CAPABILITIES.md` §2. "Tests" means suites that exist and pass on the current
head; it is not a claim of acceptance.

| Area | Class | Notes |
|---|---|---|
| 2.1 Accounts and sign-in | Implemented, **not accepted** | Sign-up, sign-in, sessions and guest adoption exist and are covered by `cloud/account.e2e.mjs` and the `server-*` suites against fixture identity. Historical hosted disposable-account and two-tab sign-in checks were recorded on November 26; current-SHA real email/OIDC delivery and acceptance remain unverified (see §10). |
| 2.2 Workouts and logging | Implemented and verified | Core log, finish, backfill, log-from-text with multi-session import and explicit reconciliation. `log-text-reconcile.e2e.mjs` (12 scenarios) passed in Chromium and WebKit on #247's head, now merged. |
| 2.3 Routines, plans and programmes | Implemented, **partly accepted** | Plans, programmes and weekly sets are covered; B09 (shared variants) and B10 (programme weeks by sessions) are owner-blocked decisions. |
| 2.4 Exercises and catalogue | Implemented and verified | 5,632 exercises in the generated data, in sync. The `catalogue` CI job is path-filtered and has not run green in the last 40 runs, so this rests on the committed data rather than on CI. |
| 2.5 Statistics and records | Implemented, **changing** | The exclusion is applied on every statistics and record surface. History, the exercise's own sheet, progression and recovery are unchanged **by design**. #248's labels and Stats explanation are merged; #250 documents the contract. |
| 2.6 Body | Implemented, not accepted | Weigh-ins, measurements, progress photos; no real device. |
| 2.7 Nutrition | Implemented, **disabled intentionally** | The only `optIn` module; off by default. |
| 2.8 Recovery and readiness | Implemented, not accepted | |
| 2.9 Health and activities | Implemented, not accepted | Importers have only synthetic fixtures; Health Connect column names are still inferred. |
| 2.10 Import, export, backups | Implemented, partly accepted | Backup export/import round trip is browser-covered; real third-party export files have never been run. |
| 2.11 Sync and offline | Implemented, **not accepted** | Historical same-account two-tab sign-in was verified on November 26. Current-SHA two-device workout sync, conflict merge and offline reconnection remain unverified. |
| 2.12 AI Coach | Implemented, **not accepted** | The `coach` module is **on by default** — only `nutrition` sets `optIn`. What is unavailable without a credential is the Coach *provider* (status returns 503 `off`). Historical hosted chat and full-plan generation succeeded on November 25; that evidence does not establish acceptance of the current SHA (see §10). |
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
| `docs/next/FINALIZATION-LEDGER.md`, `MIMO-HANDOFF.md` | They record the deployment gap — the missing `ironvane-preview` configuration and the absence of Cloudflare credentials — but not the missing-feature-marker evidence in §3. |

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

- **Historical hosted checks exist**, but do not establish acceptance of the current revision. See
  [CLOUD-SERVER.md, account checks](../next/CLOUD-SERVER.md#before-real-users) (November 26:
  disposable linked account, non-admin access denial, sign-out, authenticated same-account two-tab
  sign-in; browser HTTP status codes were not captured) and [Coach](../next/CLOUD-SERVER.md#the-coach)
  (November 25: hosted chat reply and a full-plan retry succeeded; the first plan attempt failed at
  the smaller output limit). Exact-SHA hosted acceptance, real email/OIDC delivery verification,
  two-device workout sync, real export files and hosted MCP coverage remain outstanding.
- **No physical device** has been used: no real iPhone, no real Android, no assistive technology.
- **No production promotion**: `RELEASE_BLOCKERS.md`'s verdict stands.
- **The deployed preview cannot be used as acceptance evidence for the current code**: the sampled
  assets lack the markers in §3 and the deployed commit is unknown.

## 11. Next actions, in order

| # | Action | Owner | Blocked on |
|---|---|---|---|
| 1 | Redeploy `ironvane-preview` from a known SHA | owner | the Worker configuration and Cloudflare credentials |
| 2 | Decide the four product-policy questions in the replacement-lineage design | owner | — |
| 3 | Stand up hosted acceptance with disposable accounts | owner | an environment decision |
| 4 | Reconcile the four API counts and either regenerate or drop `docs/api/endpoints.json` | agent | — |
| 5 | Remove `/coach/setup` from `FEATURE_TEST_MATRIX.md` or restore the route | agent | — |
| 6 | Make the `catalogue` job run, or record that catalogue drift is unpoliced | owner | — |