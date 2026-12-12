# Engineering ledger

The canonical record of the Phase B programme and the cross-tab data-integrity workstream: what is
implemented, what is tested, what is merged, what is deployed, and what is still open. Written on
2026-12-12 from `main` at `e00607a7`.

States are distinct and never inferred from one another:

- **implemented** the code exists on a branch
- **tested** automated tests exist and were run, with the numbers recorded here
- **merged** the change is on `main`
- **deployed** a deployment carrying the change is live
- **production-verified** the deployed artefact was checked in the running system

Nothing in this ledger is marked complete because its code was written.

## 1. Merged on main

| Item | Priority | PR | Merge commit | State | Evidence |
|---|---|---|---|---|---|
| Release gate (log-from-text reconciliation fixes) | P0 | #247 | `f5bc2df9` | merged | 12 e2e scenarios green on Chromium and WebKit (docs/next/FINALIZATION-LEDGER.md) |
| B07 + B11 exclusion policy | P1 | #248 | `ee115371` | merged | contract in docs/EXCLUSION-CONTRACT.md; 25 packs updated |
| B11 exclusion contract and copy | P1 | #250 | `8a66068c` | merged | independently reviewed: no runtime behaviour change |
| Phase B implementation plans | P2 | #251 | `a94a656f` | merged | docs/next/PHASE-B-IMPLEMENTATION-PLANS.md |
| Feature inventory | P2 | #249 | `e00607a7` | merged | two Codex threads answered and resolved before the merge |
| B13 uploaded activity titles | P2 | #253 | `7c8e70d9` | merged by the owner | frontend 988 files / 11,338 tests, 0 failed before the merge |

## 2. Open pull requests (all drafts; none merged without owner authorization)

| Item | Priority | Branch | PR | Head | State | Test evidence |
|---|---|---|---|---|---|---|
| B09 routine variants in plan files | P0 | mimo/b09-variant-preservation | #252 | `0983ede3` (the fix `3b0a13d0` plus a merge of `main`) | implemented, tested, marked ready by the owner; merge authorized and waiting on CI | local 984 files / 11,331 tests, 0 failed; the P1 review thread answered and resolved; CI running on the current head |
| B08 gear lifespan in hours | P3 | mimo/b08-gear-hours | #254 | `436402b5` | implemented, tested | frontend 987 files / 11,336 tests, 0 failed; mcp 206 tests, 1 environment failure |
| B12 all-activity goal scope | P4 | mimo/b12-all-activity-goal | #255 | `1a79eff3` | implemented, tested | frontend 987 files / 11,337 tests, 0 failed |
| B10 each scheduled routine | P1 | mimo/b10-each-scheduled-routine | #256 | `096384af` | implemented, tested | frontend 986 files / 11,335 tests, 0 failed; api 1,582 tests with the 16 known environment failures |
| Cross-tab replacement lineage (documentation) | P1 | mimo/cross-tab-replacement-lineage | #257 | `a26019a7` | documentation only | no code change; validation of the decision packet |
| B14b unused animation-pack code | P6 | mimo/b14b-animation-pack-cleanup | #265 | `e946c5779` | implemented, tested | frontend 986 files / 11,336 tests, 0 failed; check-locales 25 packs in sync; check-source-strings --strict clean; npm run build green; the kept release script writes the same manifests as before |

### Dependencies

- B09 has no dependency on the others.
- B10 depends on nothing in B08, B12 or B13; it touches progression, which is shared state, so it
  was implemented serially by the parent session.
- B08, B12 and B13 are independent of each other and of B10; they were implemented in parallel in
  separate worktrees.
- The cross-tab workstream depends on four product-policy answers before any implementation.

## 3. Items that are not open pull requests

| Item | Priority | State | Why |
|---|---|---|---|
| B14a `finishWorkoutNow` test-only export | P6 | in progress | branch mimo/b14a-finish-workout-export; the four test files must drive the sheet |
| B14c "Ended by itself" label | P6 | closed by decision | the label stays: removing it would hide history facts on legacy records |
| B14d test-only exports | P6 | not started | evaluated per export, no bulk removal; none has been removed |
| B14e legacy watch files | P7 | blocked | deletion of user data; needs a verified backup and a PURGE or LEAVE answer |
| B14f legacy bearer sessions | P7 | blocked | signs old paired phones out; needs an announced end date |
| B15 | P9 | closed | no agent-executable work |

## 4. Cross-tab replacement lineage (A-1, A-2)

- Defect record, design and decision packet are on `mimo/cross-tab-replacement-lineage`.
- `docs/next/VALIDATION-REPLACEMENT-LINEAGE.md` (PR #257) checks every claim of the packet against
  the repository and records the corrections. Its two most important findings:
  - A-2 cannot be closed by any stamp rule: `applyDeletions` keeps a record edited after the
    removal (`frontend/src/lib/sync-merge.js:806`) and the server's `keepHeld` keeps a live removal
    stamp against a record the document still holds (`api/sync-stamps.js:730-743`). A lineage-aware
    rule in `mergeStates` is required.
  - The only Replace path in the app is the text import (`frontend/src/sheets.jsx:5470`,
    `frontend/src/lib/log-text-sessions.js:65`), and a record with no id cannot be replaced at all
    (`frontend/src/sheets.jsx:5373`, `frontend/src/lib/backfill.js:75`), so a legacy original is
    duplicated on one device with no synchronization involved.
- Recommended resolutions, all still **awaiting the owner's decision**: Q1 keep the packet's default
  scoped to logged content; Q2 keep the default on condition that the conflict record holds the
  whole losing workout; Q3 keep the default with the cap stated over the whole map; Q4 resolve the
  chain transitively over the single `replaces` marker rather than adding a second array.
- No schema change has been made and none may be made before the four answers.

## 5. Outstanding decisions and risks

| Question | Owner | Blocks |
|---|---|---|
| Merge #252 (B09) | authorized; waiting on CI | nothing else |
| The four cross-tab policy questions | open | any A-1/A-2 implementation |
| Hosted acceptance environment | open | production verification of anything |
| Whether store packs are gone (B14b) | open | B14b |
| PURGE or LEAVE for legacy watch files (B14e) | open | B14e |
| End date for legacy bearer sessions (B14f) | open | B14f |

Known technical debt carried, not introduced by this round:

- The api cannot import the frontend, so several rules are duplicated and pinned by parity tests
  (`api/coach/core/payload.js`, `api/coach/core/validate.js`). B10 removed one of those
  duplications by moving the week maths into `api/coach/core/programme-progress.js`.
- Machine translations were added to all 25 packs for B08, B10 and B12; each PR flags them for
  native review.
- The 16 api and 1 mcp test failures on this Windows host are environment-inherent and green in
  CI on ubuntu.

Rollback considerations:

- B08, B10, B12 and B13 are additive or opt-in; each can be reverted by dropping its fields or
  flag without touching stored data.
- B09 changes writers and readers only; stored routines were never modified, and nothing restores
  or reconstructs historical data.
- The cross-tab workstream has made no code change, so it has nothing to roll back.

## 6. Deployment state

Nothing in this programme has been deployed or production-verified. The repository's deploy
workflows (GitHub Pages demo, Docker images, GitLab mirror) are skipped on merges, so a merge does
not publish anything. The live Cloudflare preview Worker is described in
`docs/next/INFRASTRUCTURE-AUDIT-2026-12-12.md`.
