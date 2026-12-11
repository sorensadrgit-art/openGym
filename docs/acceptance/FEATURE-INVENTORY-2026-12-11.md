# Feature inventory — 2026-12-11

An honest map of what IronVane can do, what is merged, what is deployed, and what has actually been
accepted. Written against `main` at `68bbdd14` with the two open pull requests and the live
`ironvane-preview` deployment.

**The three states are not the same, and this document keeps them apart:**

- **Merged** — the code is in `main`.
- **Deployed** — the code is in the `ironvane-preview` Worker a person can open.
- **Accepted** — someone ran it against a real environment and signed it off.

Nothing in this document claims hosted or production acceptance. None has been granted.

## 1. Baseline

| Item | Value | Evidence |
|---|---|---|
| `main` | `68bbdd14` (merge of PR #245, 2026-12-10) | `git log`, `gh pr list` |
| Open pull requests | #247 (draft, base `main`, head `80e2db14`) and #248 (draft, base `mimo/final-release-gate`, head `447b4c01`) | `gh pr view` |
| CI on `main` @ `68bbdd14` | `Tests` success, `Windows web acceptance` success | `gh run list --branch main` |
| Deploy workflows on that merge | `Deploy demo to GitHub Pages`, `Publish Docker images`, `Mirror to GitLab` — all **skipped** | same |
| Service versions | api `gym-api` 1.4.5, mcp `opengym-mcp` 0.4.0, frontend `opengym-frontend` 1.4.5 | `package.json` in each |
| Deployed preview | `https://ironvane-preview.sorensadr.workers.dev/` live; `/api/health` → `{"ok":true,"writable":true}` | fetched |
| Deployed revision | **Unknown, and older than 2026-12-09.** The served bundle has no `data-log-decisions`, no "Review the import", no "Log all workouts", no "Left out of statistics", while it still has older strings such as "Rep records" | bundle `index-BEAib7ZS.js`, `sheets-nH-JtzQC.js` |
| Automated review service | **Absent.** `Devin Review` reports success on both PRs but its own message reads "Full review skipped: trial expired and no credits remaining" | check rollup |
| CI on #247 @ `80e2db14` | Green: `tests-ok`, `frontend`, `ui-layout`, `report`, `changes`, `guest-sign-in`, `e2e (1)–(4)`. `api`, `mcp`, `catalogue`, `routines`, `images`, `nodered` and Supabase Preview skipped by path filter | `gh pr checks 247` |
| CI on #248 @ `447b4c01` | Green: `tests-ok`, `frontend`, `api`, `mcp`, `ui-layout`, `report`, `changes`, `guest-sign-in`, `e2e (1)–(4)`. `catalogue`, `images`, `nodered`, `routines` and Supabase Preview skipped | `gh pr checks 248` |

## 2. Classification

| Class | Meaning |
|---|---|
| **Implemented and verified** | Merged, covered by tests that pass on the current head, and exercised in a real browser where it is a screen |
| **Implemented but not deployed** | Merged (or in an open PR) and not in the `ironvane-preview` build |
| **Implemented but not accepted** | Merged and tested, but never run against a hosted environment, real identity provider, real device or real export file |
| **Partially implemented** | The code does less than the documentation or the UI implies |
| **Broken** | Demonstrated wrong behaviour |
| **Disabled intentionally** | Off by default by design |
| **Missing** | Described somewhere, not present in the code |
| **Owner-blocked** | Waiting on an owner decision, a credential or an environment |

## 3. What is deployed versus merged

Everything merged after the deployed build is **implemented but not deployed**. The deployed preview
predates at least:

| Merged in | What it added | Deployed? |
|---|---|---|
| #242 (2026-12-09) | Log from text; programme weeks by sessions; leave an exercise out of statistics (R10) | **No** — no "Left out of statistics" in the served bundle |
| #243 (2026-12-09) | IronVane adaptive navigation, dashboard and accessible discovery | **No** |
| #244 (2026-12-09) | Round 3 phase 15: laps, gear, upload address, gap fixes, capability map | **No** |
| #245 (2026-12-10) | Coach progression rules, log-from-text dates/holds/bands/sessions, the explicit-decision reconciliation, docs | **No** — no `data-log-decisions`, no "Review the import" |
| #246 (2026-12-09) | Legal wording review drafts | **No** |
| #247 (open) | Cancelled same-day answers belong to their submission; permanent reconciliation browser suite | **No** — not merged |
| #248 (open) | B11 KEEP-LOCAL and B07 KEEP-DIVERGENT through one exclusion policy | **No** — not merged |

## 4. Capability areas

The areas follow `docs/CAPABILITIES.md` §2. "Tests" means suites that exist and pass on the
current head; it is not a claim of acceptance.

| Area | Class | Notes |
|---|---|---|
| 2.1 Accounts and sign-in | Implemented, **not accepted** | Sign-up, sign-in, sessions, guest adoption exist and are covered by `cloud/account.e2e.mjs` and `server-*` suites against fixture identity. Real email and OIDC delivery have never run. |
| 2.2 Workouts and logging | Implemented and verified | Core log, finish, backfill, log-from-text with multi-session import and explicit reconciliation. Browser suite `log-text-reconcile.e2e.mjs` (12 scenarios) passes in Chromium and WebKit on #247's head. |
| 2.3 Routines, plans and programmes | Implemented, **partly accepted** | Plans, programmes and weekly sets covered; B09 (shared variants) and B10 (programme weeks by sessions) are owner-blocked decisions. |
| 2.4 Exercises and catalogue | Implemented and verified | 5,632 exercises, generated catalogue in sync. |
| 2.5 Statistics and records | Implemented, **changing** | On `main`: exclusion already filtered from every global surface. B11/B07 (PR #248) add the labels and the Stats explanation. #248's required checks are green on `447b4c01`. |
| 2.6 Body | Implemented, not accepted | Weigh-ins, measurements, progress photos; no real device. |
| 2.7 Nutrition | Implemented, **disabled intentionally** | `optIn` module, off by default. |
| 2.8 Recovery and readiness | Implemented, not accepted | |
| 2.9 Health and activities | Implemented, not accepted | Importers have only synthetic fixtures; Health Connect column names are still inferred. |
| 2.10 Import, export, backups | Implemented, partly accepted | Backup export/import round trip is browser-covered; real third-party export files have never been run. |
| 2.11 Sync and offline | Implemented, **not accepted** | Cross-device sync, conflict merge and offline reconnection have never run against a hosted environment with two real accounts. |
| 2.12 AI Coach | Implemented, **disabled intentionally** | Module off by default; one synthetic local provider call is the only live evidence. |
| 2.13 MCP server | Implemented, not accepted | 23 tools (15 read, 8 write) per `CAPABILITIES.md`; `mcp/src/tools.js` holds 12 of them, the rest in `plan-tools.js`, `assistant-tools.js`, `write-tools.js`, `routine-tools.js`. The container is off by default. |
| 2.14 Tokens, integrations, calendar, webhook, WebDAV | Implemented, not accepted | |
| 2.15 Notifications | Implemented, not accepted | |
| 2.16 Internationalisation | Implemented and verified | 25 locale packs, 6,174 keys in sync; 4,913 source strings present. |
| 2.17 Accessibility | Implemented, partly accepted | axe checks run inside the e2e suite; no assistive-technology session has ever been run. |
| 2.18 Learning and beginner help | Implemented and verified | Tour, starter cards, glossary, help have direct browser coverage. |
| 2.19 Self-hosting and deployment | Implemented, **not deployed** | The deployed preview is behind `main`; no deploy ran from the #245 merge. |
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
| `/coach`, `/coach/intake`, `/coach/proposal` | module `coach` |
| `/admin` | signed-in admin only |
| `/trainer`, `/trainer/m/:id` | signed in |
| `*` | redirects to `/home` |

## 6. Modules

15 in `frontend/src/lib/modules.js`: `effort`, `plates`, `strength`, `videos`, `checkin`,
`bodyfocus`, `body`, `nutrition` (opt-in), `health`, `motivation`, `coach`, `integrations`,
`community`, `seasonal`. Off hides surfaces and pauses what they would send; it never deletes
data.

## 7. Documentation drift found in this pass

| Document | Drift |
|---|---|
| `docs/acceptance/RELEASE_BLOCKERS.md` | Dated 2026-12-05; still describes that day's publication candidates. Its gates no longer describe `main`. Its verdict ("hosted and production acceptance not granted") is still correct. |
| `docs/acceptance/FEATURE_TEST_MATRIX.md` | Its hash-route list predates `/coach/intake`, `/trainer`, `/admin`, `/assistants`, `/connect/:id`, `/app-help`, `/settings/:page`. |
| `docs/acceptance/API_COVERAGE.md` | States "175 HTTP operations across 162 paths" and that the generated reference reports 182 entries; the generated `website/api.html` on this head reports 178 endpoints and 46 schemas. The three counts measure different things and need one reconciled statement. |
| `docs/acceptance/API_COVERAGE.md` | "Final regression — PENDING (orchestrator)" is still open. |
| `docs/next/FINALIZATION-LEDGER.md`, `MIMO-HANDOFF.md` | Current for #247/#248; they record no infrastructure audit and none of the deployment drift in §3. |

## 8. A CI flake worth recording

On #248's head the first two attempts at `e2e (4)` were **cancelled at the job's 20-minute
`timeout-minutes`** (`.github/workflows/test.yml:297`). The step that hung was
`npx playwright install --with-deps chromium webkit`: 17 minutes on the first attempt and 19m48s
on the second, against about 40 seconds on the other three shards. No test failed — on the first
attempt every test that ran had passed, including all five `stats-excluded.e2e.mjs` scenarios — and
on the second the test step was skipped because the install consumed the whole budget. The third
attempt installed normally and the shard passed in 7m35s. The workflow was not modified.

## 9. What is not accepted, and why

- **Hosted acceptance has never run**: no disposable accounts on an isolated host, no real email or
  OIDC, no two-device sync, no real export files, no MCP tools against a hosted API.
- **No physical device** has been used: no real iPhone, no real Android, no assistive technology.
- **No production promotion**: `RELEASE_BLOCKERS.md`'s verdict stands.
- **The deployed preview cannot be used as evidence of the current code**, because it predates the
  work in §3.
