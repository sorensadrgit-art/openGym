# B14d / B14e / B14f - inventory, impact analysis, blockers

**Base:** `origin/main` = `7c8e70d9` ("Merge pull request #253 from sorensadrgit-art/mimo/b13-activity-titles").
**Branch:** `mimo/b14-def-ef-analysis`. **Worktree:** `wt-b14def` (sparse: `/*` minus `/catalogue/media/`).

This is an analysis pass. No production code, test, assertion, fixture, data file or
stored record was changed, moved or deleted. The only repository change is this
document. Every claim below was re-checked against the files in this worktree at
`7c8e70d9`; `path:line` cites that tree. Where a plan is stale or wrong, the
correction and its evidence are given. Anything not verifiable from the repository is
marked **unverified**.

---

## 0. What the plans say, and where they live

The Phase B material for these three items is in three files on `main`, plus one file
that is **not** on `main`:

| Source | Status on `main` | B14 material |
|---|---|---|
| `docs/next/PHASE-B-IMPLEMENTATION-PLANS.md:229-266` | merged | plan + acceptance + rollback per item |
| `docs/next/OWNER-DECISION-PACKET.md:614-673` | merged | the question put to the owner |
| `docs/next/NEXT-STEPS.md:134-143` | merged | the state the ledger was carried from |
| `docs/next/ENGINEERING-LEDGER.md` | **not on `main`** | row per item |

`docs/next/ENGINEERING-LEDGER.md` exists only on the unmerged branch
`mimo/engineering-ledger` (commit `563b646fa`, "docs(next): consolidated engineering
ledger and read-only infrastructure audit"). It was read read-only from that branch; the
working tree of that branch was not touched. The ledger's B14 rows say:

- **B14d** - "test-only exports | not started | evaluated per export, no bulk removal;
  no hash been removed" (i.e. nothing has been removed).
- **B14e** - "legacy watch files | blocked | deletion of user data; needs a verified
  backup and a PURGE or LEAVE answer".
- **B14f** - "legacy bearer sessions | blocked | the old paired phones signed out
  without notice; needs an announced end date".

That ledger is also the provenance of the "119 across 80 files" figure, so the figure is
**not** anchored in any merged document.

### 0.1 The three claims, quoted

**B14d** - `docs/next/PHASE-B-IMPLEMENTATION-PLANS.md:229-238`:

> ### B14d - Test-only exports
>
> - **Evidence** - the pattern is verified; the "119 across 80 files" count is ledger-carried and was
>   not re-run. They exist to reduce merge friction with upstream.
> - **Affected files** - per file, per export.
> - **Data contract** - none. **Migration** - none.
> - **Dependencies** - a per-export reference check; some may be imported by downstream tooling.
> - **Edge cases** - removing one that a downstream tool imports.
> - **Regression tests** - the suites that used the export must pass without it.
> - **Acceptance** - no bulk removal without a per-file rule. **Rollback** - per file.

`docs/next/OWNER-DECISION-PACKET.md:614-626`:

> ### B14d. ~119 test-only exports
>
> - References: pattern confirmed by example (B14a; reset hooks across store
>   and lib modules). The exact "119 across 80 files" count could not be
>   re-run here (no shell in this pass) - treat the number as ledger-carried,
>   the pattern as verified.
> - Runtime usage: none by definition; risk is merge friction with upstream,
>   which is why they were kept (NEXT-STEPS 0a).
> - Public interface: internal module exports; some may be imported by
>   downstream tooling - each removal needs its own reference check.
> - Compatibility/rollback: per-export removal; rollback per file.
> - Proposal: do not bulk-remove; approve a per-file rule (e.g. "remove on
>   touch") or leave frozen. Size **S** per batch.

`docs/next/NEXT-STEPS.md:143-144`:

> - About 119 exports are used only by tests (many are reset hooks), across 80 files that are mostly upstream's.
>   They were left alone on purpose, to keep merges from upstream easy.

The same sentence is repeated at `docs/CAPABILITIES.md:541`.

**B14e** - `docs/next/PHASE-B-IMPLEMENTATION-PLANS.md:240-251`:

> ### B14e - Legacy `watch-<uid>.json` files and `db.watchLinks`
>
> - **Evidence** - `watchFile` at `api/server.js:270`; deleted with the account (`:1568`);
>   `db.watchLinks` filtered only on account delete (`:1563`); counted by
>   `api/scripts/data-manifest.mjs:52`; nothing reads them.
> - **Affected files** - a one-shot cleanup script and its manifest diff.
> - **Data contract** - these are user data on servers. **Migration** - a backup before any purge.
> - **Dependencies** - a server backup and a manifest diff; the owner's PURGE or LEAVE answer.
> - **Edge cases** - deleting a file a later restore expects.
> - **Regression tests** - `api/test/data-manifest.test.js` updated for the post-purge manifest.
> - **Acceptance** - nothing reads the files afterwards, and the backup is verified restorable.
> - **Rollback** - restore from backup; deletion is otherwise irreversible.

`docs/next/OWNER-DECISION-PACKET.md:628-640`:

> ### B14e. Legacy `watch-<uid>.json` files and `db.watchLinks`
>
> - References: `watchFile` defined `api/server.js:270`; deleted with the
>   account (`:1568`); `db.watchLinks` filtered only on account delete
>   (`:1563`). Counted by `api/scripts/data-manifest.mjs:52`; fixture in
>   `api/test/data-manifest.test.js:21`. Nothing reads them - ledger
>   confirmed.
> - Runtime usage: none. Data retention: they are user data on servers;
>   deletion is irreversible without a backup.
> - Compatibility/rollback: a cleanup that deletes files needs a server backup
>   first and a manifest diff; rollback is restore-from-backup.
> - Proposal: leave on disk (delete-with-account already handles it), or run
>   a one-shot backed-up purge. Size **S**.

**B14f** - `docs/next/PHASE-B-IMPLEMENTATION-PLANS.md:253-266`:

> ### B14f - Legacy bearer sessions
>
> - **Evidence** - still accepted and renewed (`api/server.js:797-799`, `:2635`, `:1733`), paired-phone
>   checks (`:2851`), CSRF shortcut (`:899-916`); documented in `api/openapi.yaml:20,56-71,562-579`;
>   no route issues new ones.
> - **Affected files** - `api/server.js`, `api/openapi.yaml`.
> - **Data contract** - sessions are stateless HMAC; no stored data changes.
> - **Migration** - none; removing support signs old paired phones out.
> - **Dependencies** - an announced end date or an immediate removal with notice.
> - **Edge cases** - a device that cannot re-pair.
> - **Regression tests** - `server-token-refresh.test.js`, `server-csrf-bearer.test.js` updated to the
>   chosen behaviour.
> - **Acceptance** - no new bearer session can be created; the documented end state matches the code.
> - **Rollback** - restore the bearer branches; no data migration either way.

`docs/next/OWNER-DECISION-PACKET.md:642-657`:

> ### B14f. Legacy bearer sessions
>
> - References: still accepted and renewed - `sessionOf`
>   (`api/server.js:797-799`), renewal past half lifetime (`:2635`, `:1733`), paired-phone
>   checks (`:2851`, CSRF shortcut `:899-916`); documented in
>   `api/openapi.yaml:20,56-71,562-579`. No route issues new ones (pairing
>   routes removed). Tests: `server-token-refresh.test.js`,
>   `server-csrf-bearer.test.js`. Ledger confirmed.
> - Runtime usage: old paired phones stay signed in until expiry or global
>   sign-out.
> - Compatibility: removing support signs those devices out - a breaking
>   change, announced or versioned.
> - Rollback: restore the bearer branches (sessions are stateless HMAC; no
>   data migration either way).
> - Proposal: keep accepting until a stated end date, or remove now with a
>   notice. Size **S**.

---

## 1. B14d - test-only exports

> **Review correction (B14d):** The historical static-only scan below omits dynamic
> import property accesses and destructuring. Its counts and tiers are provisional
> and must not be used to remove exports or update the ledger. Examples requiring
> reclassification include the backup functions loaded in Settings, the QR scanner
> loaded in Plan, and the Cloud account watcher loaded in App. Regenerate the full
> inventory with dynamic-import resolution before making any B14d removal decision.
> B14d remains blocked; the old appendix is preserved only as an audit trail.

### 1.1 Inventory

#### 1.1.1 Method

The candidate set was rebuilt from scratch rather than taken from the ledger. A static
ESM import-graph scan was run over every JavaScript file in the repository
(`frontend/`, `api/`, `mcp/`, `scripts/`, `routines/`, `web/`): **2,063 files**,
excluding `node_modules/`, build output, `docs/`, `website/`, `catalogue/`,
`contrib/`, `assets/`, `.github/`, `.gitlab/`, `helm/`, `kubernetes/`,
`supabase/` and `cloudflare/`. **4,994** named exports were parsed.

For every export the scan resolved: the defining file and line; every module that
re-exports it (transitively, e.g. `api/coach/core/validate.js:142` re-exports
`ROUTINE_GLYPHS` from `api/coach/core/glyphs.js:13`); every importer (named, default
and namespace forms); and whether the symbol is still used inside its own file.

The scan was **validated against hand greps** on 15 sampled candidates across
`api/` and `frontend/` (`barcodeProblem`, `makeLinkCode`, `GROUP_IDS`,
`formTrend`, `restoreRest`, `TimeOfDayCard`, `weightDecimals`,
`recentEstimatedMax`, `normalizeOpenFoodFacts`, `RETRY_AFTER_MS`,
`ROUTINE_GLYPHS`, `LEGACY_ROUTINE_GLYPHS`, `OPENROUTER_KEYS`, `REVIEW_SCHEMA`,
`CREATE_SCHEMA`). All 15 matched the grep evidence exactly.

#### 1.1.2 The count does not reproduce

| Definition | Exports | Files |
|---|---|---|
| **A. only test importers (any number)** - the candidate set | **942** | **344** |
| B. A, with exactly one test importer | 771 | - |
| C. A, and the symbol is not used inside its own module (T1) | 159 | 101 |
| D. C, and the defining file is byte-identical to upstream | 56 | 29 |
| E. A, and the defining file is byte-identical to upstream | 272 | 105 |
| F. name looks like a reset hook (`reset` / `__`) | 19 | 16 |

**No definition tried reproduces "119 across 80 files".** The closest in file count is
definition D (56 exports / 29 files); the closest in export count is F (19) - neither is
119/80. The ledger figure therefore cannot be used as the denominator of any bulk
operation, and the packet's own hedge ("treat the number as ledger-carried",
`OWNER-DECISION-PACKET.md:617-618`) is correct and should now be replaced by a number
with a stated method.

A second correction: **"across 80 files that are mostly upstream's"**
(`NEXT-STEPS.md:143`) is not true of the candidate set as it stands. Compared with
upstream `DuarteSantos8/openGym` `main` @ `97f0c919`, only **105 of the 344**
candidate files (272 of the 942 exports) are byte-identical to upstream; the other 239
files were changed by this fork. The merge-friction argument that justified keeping them
(`NEXT-STEPS.md:143-144`) applies to roughly a third of them, not to most.

#### 1.1.3 The candidate set, per tier

The plans treat "test-only export" as one thing. It is three, and the difference decides
what removal can even mean.

| Tier | Meaning | Exports | Files | In upstream-identical files | Re-exported by another module | Test importer in another directory |
|---|---|---|---|---|---|---|
| **T1 dead** | exported, imported only by tests, **not used inside its own module** | 159 | 101 | 56 | 6 | 28 |
| **T2 helper** | used inside its own module by app code; only the *export* is test-only | 757 | 297 | 210 | 65 | 180 |
| **T3 component** | same, but the symbol is rendered as a component in app code | 26 | 19 | 6 | 0 | 1 |
| | **total** | **942** | **344** | 272 | 71 | 209 |

The per-export inventory (all 942, with defining file, line, test-importer count,
app-importer count, in-module flag, JSX flag, re-export count, upstream identity and
tier) is **Appendix A1**; the per-file roll-up is **Appendix A2**.

#### 1.1.4 Per-export attributes the owner asked for

For every one of the 942 candidates, the requested attributes resolve as follows.

| Attribute | Value | How it was established |
|---|---|---|
| **What it exports** | a named export of a module (function, const, class) | Appendix A1 rows 1-942 |
| **Where it is reachable in the UI / API** | **nowhere.** No candidate has a single non-test importer, so no UI route, API route, MCP tool, Coach path, sync path or background job imports any of them | import graph over 2,063 files |
| **How many places call it** | 0 app call sites; 771 have exactly one test importer, 171 have two or more | Appendix A1, "Tests" / "App imp." |
| **Whether tests cover it** | yes - every candidate has at least one test importer, otherwise it would not be a candidate | Appendix A1, "Tests" >= 1 |
| **Whether persisted data depends on it** | **no.** The persisted sync keys are `STAMPED_MAPS` (`frontend/src/lib/sync-merge.js:101`), `OPTIONAL_COLLECTIONS` (`frontend/src/lib/sync-merge.js:826`) and the key union at `frontend/src/lib/sync-merge.js:992`; none of the 942 candidate names appears in any of them. The server's own state document is the user's `state-<uid>.json`, served by `GET /api/data` (`api/server.js:3042`), which is app code and therefore cannot import a test-only export | name intersection, zero hits |
| **Whether an external consumer depends on it** | **no npm consumer exists.** `api/package.json:4`, `mcp/package.json:4` and `frontend/package.json:3` are all `"private": true`; the repository publishes no package. The packet's "some may be imported by downstream tooling" (`OWNER-DECISION-PACKET.md:623`) has no npm surface to point at. The real coupling is internal: **71** candidates are re-exported by another module in this repository, so removing the export breaks that module at parse time | re-export graph; package.json |

Two structural facts the plans do not record and that decide the removal mechanics:

1. **"Test-only export" is not "dead code".** 783 of the 942 (T2 + T3) symbols are still
   used inside their own module by app code. For those, deleting the *symbol* changes app
   behaviour; only the `export` keyword can go. Only the 159 T1 symbols are candidates
   for deletion outright.
2. **71 candidates are re-exported elsewhere** (e.g. `ROUTINE_GLYPHS`,
   `api/coach/core/glyphs.js:13`, re-exported at `api/coach/core/validate.js:142`).
   Removing the export in the defining file breaks the re-exporting module at parse
   time. These must be handled as a pair, not per file.

#### 1.1.5 The ledger's own worked example has drifted

The packet cites `finishWorkoutNow` as the verified instance of the pattern
(`OWNER-DECISION-PACKET.md:616`, and B14a at `:565-580`). At `origin/main` it is
defined at `frontend/src/sheets.jsx:6029` and imported by **six** test files, not four:

- `frontend/src/sheets.backfill-decisions.test.jsx:11`
- `frontend/src/sheets.backfill-multi.test.jsx:9`
- `frontend/src/sheets.backfill.test.jsx:9`
- `frontend/src/sheets.finish-keep-routine.test.jsx:9`
- `frontend/src/sheets.finish-share.test.jsx:9`
- `frontend/src/sheets.runwalk-level.test.jsx:11`

The two files the packet names as "mocks" (`frontend/src/views/Workout.freestyle-empty.test.jsx:15`,
`frontend/src/views/Workout.start-rows.test.jsx:15`) only stub the name with `vi.fn()`;
they do not import it, so they are not importers. `NEXT-STEPS.md:139` still says "three
test files". The pattern claim holds; the instance, and the counts attached to it, have
moved - which is itself the argument for the per-export re-check B14d asks for.

### 1.2 Impact analysis

**If a candidate export is removed (the `export` keyword only):**

- App behaviour: unchanged. The symbol keeps existing and keeps its internal uses.
- Build/parse: breaks only if another module re-exports it - 71 candidates - or if the
  module is imported by namespace and the property is read (none of the 942 are read as
  a namespace property by app code).
- Tests: the importing test file fails to resolve the name. The test must be rewritten
  to reach the behaviour another way, or the export kept. This is the whole cost of the
  item, and it is paid per test file.
- Sync, MCP, Coach, backup/import formats: unaffected. No candidate name is a persisted
  key and no candidate is imported by app code.
- User data: no risk. Nothing is written, read or removed.

**If a candidate symbol is deleted outright:**

- Safe only for the 159 T1 symbols, and even there only after confirming no dynamic
  reference exists. For the 783 T2/T3 symbols this would remove live app behaviour.
- Irreversible in the sense that the behaviour must be restored by re-writing it; but
  it is a code change, so a revert restores it. No user data is at risk.

**Reversibility:** per file, a git revert (the repository merges with merge commits so
each change is one revert point, `docs/next/NEXT-STEPS.md:3` section 2). The plan's
"Rollback - per file" (`PHASE-B-IMPLEMENTATION-PLANS.md:238`) is correct.

**Cost:** the plans call it "Size S per batch" (`OWNER-DECISION-PACKET.md:626`). For
771 of the 942 candidates the entire cost is rewriting one colocated test file. That is
mechanical, but it is 771 files, not 119, and each rewrite has to preserve what the test
was actually asserting. A bulk run risks turning a mechanical change into a semantic
one, which is why the "no bulk removal" acceptance criterion
(`PHASE-B-IMPLEMENTATION-PLANS.md:238`) is right.

### 1.3 Exact blockers and prerequisites

| Blocker | Missing input | Evidence that would satisfy it | Who supplies it |
|---|---|---|---|
| **The candidate count is wrong and unanchored** | a number with a stated method | the table in 1.1.2, or a re-run of the same scan | agent (this document) |
| **"Test-only" is not "removable"** | a per-export decision that separates "drop the export" from "delete the symbol" | Appendix A1's tier and in-module columns | owner rule, applied per file |
| **No per-file rule exists** | ON-TOUCH or FROZEN | the owner's answer to the packet question | owner |
| **"Downstream tooling" is undefined** | proof that a consumer outside this repository imports one of the 942 | there is none: all three packages are `"private": true`. If the owner knows of a consumer the repository does not contain, that must be named | owner |
| **Merge-friction rationale is stale for two thirds of the set** | a re-decision on the 239 fork-changed files | the upstream comparison in 1.1.2 | agent (done) |

### 1.4 Smallest viable resolution

**Do this now (no owner decision needed, no production change):**

1. Correct the ledger: "119 across 80 files" -> "942 across 344 files" with the method in
   1.1.1, and correct "mostly upstream's" to "105 of 344 files are byte-identical to
   upstream".
2. Adopt the tier vocabulary (T1/T2/T3) so that a later removal cannot silently turn a
   "drop the export" into a "delete live code".
3. Run the rule on **one** file as a pilot - a T1 candidate in a file this fork already
   touches, so the diff is reviewable - and record the real cost per file.

**Must NOT be done yet:**

- No bulk removal. No script that edits more than one file.
- No deletion of a T2/T3 symbol (that removes live app behaviour).
- No removal of an export that another module re-exports (71 candidates), unless the
  re-export is removed in the same change.
- No removal of an export in a file this fork has not touched, until the owner has
  answered, because that is exactly the merge-friction case.

### 1.5 Recommendation

**Needs owner decision** - one question, unchanged in shape but with a corrected number:
*"B14d: ON-TOUCH (remove a test-only export only in a file this fork already touches,
one file per change, export keyword only, never the symbol) or FROZEN?"* Default until
answered: **FROZEN** (which is today's de facto state - nothing has been removed, per
the ledger).

---

## 2. B14e - legacy `watch-<uid>.json` files and `db.watchLinks`

### 2.1 Inventory

| Artefact | Where | State at `origin/main` |
|---|---|---|
| The file path builder | `api/server.js:270` - `const watchFile = uid => path.join(DATA, 'watch-' + uid.replace(/[^a-zA-Z0-9_-]/g, '') + '.json');` | **defined, never used to write** |
| The writer | - | **gone.** The watch relay that wrote the mailbox was removed in `d9278f245` ("feat!: remove the endpoints only the native apps used"). Before that commit the server had `readBox`/`writeBox` around the same path |
| The reader | - | **none.** No current code reads the file |
| The deleter | `api/server.js:1568` - `try { fs.unlinkSync(watchFile(u.id)); } catch { /* never had a watch */ }` | present, inside `removeAccount(u)` (`api/server.js:1558`), which serves both the admin delete and the account's own delete (comment at `:1555-1557`) |
| The `db.watchLinks` array | `api/server.js:1563` - `if (db.watchLinks) db.watchLinks = db.watchLinks.filter(l => !(l && l.userId === u.id));` | **filtered on account delete and never written or read anywhere else.** A repository-wide search finds exactly one code site for the identifier |
| The counter | `api/scripts/data-manifest.mjs:52` - `watchFiles: top.filter(f => /^watch-.+\.json$/.test(f.path)).length,` | present; counts the files in a `DATA_DIR` |
| The test fixture | `api/test/data-manifest.test.js:21` (`w('watch-u1.json', '{}')`), asserted at `:31` (`watchFiles: 1`) and used in the compare test at `:49-52` | present; the fixture is self-contained (it builds its own temp directory at `:15-26`) and never reads a live `DATA_DIR` |
| The data directory | `api/server.js:72` - `const DATA = process.env.DATA_DIR || '/data';` | the file lives at `DATA/watch-<uid>.json` |
| Deployment docs | `docs/deployment/DATA_MIGRATION.md:9`, `docs/deployment/BASELINE.md:53` | both list `watch-<uid>.json` as part of the API's data directory, i.e. it is inside the backup and migration scope |
| ADR context | `docs/next/adr/0016-universal-web-app.md:44-50` | the watch relay `/api/watch/*` (`api/watch-relay.js`) and the watch apps were removed on 2026-12-06 |

All four code citations in the plan and the packet verify exactly. The plans' summary
claim "nothing reads them" (`PHASE-B-IMPLEMENTATION-PLANS.md:244`,
`OWNER-DECISION-PACKET.md:634`) is confirmed, and is stronger than stated: **nothing
writes them either.**

#### 2.1.1 What the file actually contains

This is recoverable from the removed code, and it changes the risk picture:

- The file was the watch relay's **mailbox** for one profile. Its own comment said: *"The
  watch relay's mailbox of a profile (watch-relay.js): the page's last snapshot and what
  its Zepp OS watches sent. Small, rewritten whole like the state file."* It was written
  with `durableWrite(watchFile(uid), JSON.stringify(box), 0o600)`.
- `db.watchLinks` entries never held a usable secret. The removed relay's own comment:
  *"A watch link is a token of its own, never a session: it reaches the two mailbox routes
  and nothing else, **it is stored only as a SHA-256 (a copy of db.json holds no token that
  works)**"*. The stored shape was
  `{ id, userId, sv, h: sha('opengym-watch:', token), name, created, seen }` - the token
  itself (`ogw_` + 32 random bytes) was returned once and never stored.

So the two artefacts are not equally sensitive:

| Artefact | Contains | Working credential in it? | Unique user data? |
|---|---|---|---|
| `db.watchLinks` entries | SHA-256 hashes, ids, names, timestamps | **no** - hashes only | no |
| `watch-<uid>.json` | a stale copy of the page's health snapshot + messages a Zepp OS watch sent | no (it is a mailbox, not a credential store) | possibly - the watch messages are not known to live anywhere else |

### 2.2 Impact analysis

**If `db.watchLinks` is purged from `db.json`:**

- No app behaviour changes: nothing reads it.
- No credential is destroyed: only hashes are stored (2.1.1).
- The `db.json` write path is whole-file (`api/server.js:257`, `atomicWrite`), so the
  change is one rewrite of `db.json` plus `db.json.bak`.
- Reversible: restore `db.json` from the backup.
- Risk: low.

**If `watch-<uid>.json` files are deleted:**

- No app behaviour changes: no reader exists, and the watch relay that would have read
  them was removed on 2026-12-06 (`docs/next/adr/0016-universal-web-app.md:44-46`).
- The content is a stale snapshot copy plus watch messages. **The snapshot part very
  likely duplicates `state-<uid>.json`, but that is an inference, not a verified
  fact** - the two writers are gone and no current code compares them. The watch
  messages are the part that may be unique.
- Irreversible without a `DATA_DIR` archive. This is the only user-data risk in B14e.
- The manifest changes: `counts.watchFiles` goes to 0 and `files` drops. Any later
  restore from an older archive brings the files back - harmless, since nothing reads
  them.

**Who depends on it:** no user, no sync path, no MCP tool, no Coach path, no backup or
import format. The app's own export (`Export backup (JSON)`, `docs/WEBDAV_BACKUP.md:4`)
and the WebDAV backup are client-side exports of the user's own state; they do not
carry `watch-<uid>.json` or `db.watchLinks`. **A user cannot restore these files from
their own app backup - only from a server-side `DATA_DIR` archive.**

**Reversibility:** restore from a server-side archive. There is no other path.

### 2.3 Exact blockers and prerequisites

The packet asks for "a server backup and a manifest diff" and the owner's PURGE-or-LEAVE
answer (`OWNER-DECISION-PACKET.md:637-638`). The instrument for the backup already
exists and is documented:

| Prerequisite | What satisfies it | Who supplies it |
|---|---|---|
| **A verified backup of the live `DATA_DIR`** | the documented procedure `docs/deployment/DATA-MIGRATION.md:29-43`: manifest live (`node api/scripts/data-manifest.mjs /data`, or piped into the container with `node --input-type=module - /data`) -> archive -> manifest again -> extract to a scratch dir -> `--compare` must report `equal: true` -> restore test: start the API image on the extracted copy, `/api/health` must answer `{"ok":true,"writable":true}`, and `counts.users` must equal the live one | owner (host access to the server and the backup directory) |
| **The manifest diff after any purge** | the same tool: `--compare` on the pre- and post-purge manifests, exit 0 equal / 1 differ / 2 could not tell (`api/scripts/data-manifest.mjs:9`) | agent, once a purge is approved |
| **The PURGE-or-LEAVE decision** | the owner's answer | owner |
| **The count of files at stake** | `counts.watchFiles` in a fresh live manifest - **not currently known**; no live-server manifest is in this repository | owner |

Two corrections to the plan:

1. **"Regression tests - `api/test/data-manifest.test.js` updated for the post-purge
   manifest"** (`PHASE-B-IMPLEMENTATION-PLANS.md:248`) is not right. That test builds
   its own fixture in a temp directory (`api/test/data-manifest.test.js:15-26`) and never
   reads a live `DATA_DIR`; a purge on a server requires **no change to it**. It should
   only be edited if someone deliberately removes the watch fixture - which would hide
   watch files from the manifest and is the opposite of what this item wants.
2. **The packet's "Nothing reads them - ledger confirmed"** (`:634`) is correct but was
   never independently confirmed against the current tree. It is now confirmed here, and
   it is stronger: nothing writes them either, and `db.watchLinks` holds no usable
   secret.

### 2.4 Smallest viable resolution

**Do now, with no owner decision and no deletion:**

1. Produce a live manifest of the server's `DATA_DIR` and report only
   `counts.watchFiles`, `counts.files` and `counts.users` (the manifest's own warning:
   *"Quote only the counts and `equal` in a report"*, `api/scripts/data-manifest.mjs:5`).
   This is read-only and it turns an unknown into a number.
2. Confirm the documented backup procedure is still the operative one for the current
   host (`docs/deployment/DATA-MIGRATION.md:29-43` was written for the Render ->
   Railway move).

**Then, and only then, the owner's PURGE-or-LEAVE answer can be made on real numbers.**

**Must NOT be done yet:**

- No deletion of any `watch-*.json`, and no edit of `db.json`, before a verified
  archive and a successful restore test exist.
- No edit to `api/test/data-manifest.test.js` (see 2.3).
- No change to `api/server.js:270` or `:1563`: the delete-with-account path is the
  safety net that makes LEAVE cheap, and it must stay until the purge decision is made.

### 2.5 Recommendation

**Needs owner decision** - two questions, and the first is the real one:

1. *"B14e: PURGE or LEAVE the legacy watch files and `db.watchLinks`?"* (the packet's
   question, `OWNER-DECISION-PACKET.md:669-670)).
2. *"Who runs the backup-and-restore verification on the live server, and when?"* - until
   a manifest + verified restore exists, PURGE cannot be executed safely, and answering
   PURGE does not by itself unblock it.

Until then: **LEAVE** (the current state). Nothing expires, nothing breaks, and the
delete-with-account path (`api/server.js:1568`) already clears the files for any
account that is deleted.

---

## 3. B14f - legacy bearer sessions

### 3.1 Inventory

| Artefact | Where | State at `origin/main` |
|---|---|---|
| The session factory | `api/server.js:750-753` - `makeSession(user, kind = 'b', at = null)`; `kind` is `'c'` for a browser cookie and `'b'` for a paired phone's bearer | live |
| The session reader | `api/server.js:792-799` - `sessionOf(req)`; picks the cookie first, else `Bearer`, and sets `bearer: !cookie` | live |
| Lifetime | `api/server.js:158` - `const SESSION_DAYS = Math.max(1, +(process.env.SESSION_DAYS || 90) || 90);` | 90 days by default, configurable by env |
| Renewal at half life | `api/server.js:2631-2637` - `GET /api/me`; `const renew = s.bearer && s.kind !== 'c' && s.exp - Date.now() < SESSION_DAYS * 86400000 / 2;` | live |
| Renewal on password change | `api/server.js:1733` - `if (s.bearer) return json(res, 200, { ok: true, token: makeSession(user) });` | live |
| CSRF shortcut | `api/server.js:899-916` - `bearerAuthenticates(req)`; a request whose *only* credential is a valid Bearer skips the origin check | live |
| The 401 for a dead Bearer | `api/server.js:3659-3663` | live |
| Paired-phone exception | `api/server.js:2848-2851` - `const paired = s.bearer && s.kind !== 'c';` -> the bearer counts as `device` proof for account deletion | live |
| Revocation | `POST /api/logout/all` (`api/server.js:2804`) bumps the account's session version (`user.sv`, `:2807`); `sessionUser` refuses a token whose version no longer matches (`:815`). `POST /api/logout` (`:2782`) revokes only the credential that request carried, through `user.endedSessions` (`:816`) | live |
| The API contract | `api/openapi.yaml:20`, `:56-71`, `:562-579`, and the `bearerAuth` security scheme at `:6180-6192` | published contract |
| Pairing routes | removed 2026-12-06 | **gone** (`docs/next/adr/0016-universal-web-app.md:44-46`); a repository-wide search finds no `/api/pair/*` route - the only `pair/redeem` hits are the unrelated openNutrition sister-app integration (`frontend/src/lib/sister-nutrition.js:258`) |
| Tests | `api/test/server-token-refresh.test.js`, `api/test/server-csrf-bearer.test.js` | present and passing |

Every citation in the plan (`api/server.js:797-799`, `:2635`, `:1733`, `:2851`,
`:899-916`) and in the packet (`api/openapi.yaml:20,56-71,562-579`) verifies exactly.

**What the tests pin down.** `api/test/server-token-refresh.test.js` asserts that a
bearer past half its life gets a fresh token from `GET /api/me`, that a younger bearer
does not, that a cookie does not, and that "sign out everywhere" ends a renewed token.
`api/test/server-csrf-bearer.test.js` asserts that a Bearer header which authenticates
nothing does not switch the origin check off, that the paired app still gets through
from its own origin, and that a paired phone whose token is dead gets a 401 "not signed
in" rather than an origin error.

### 3.2 Impact analysis

**Who depends on it:** the paired phones that were issued a bearer before the pairing
routes were removed on 2026-12-06. Those installs **cannot pair again** (`docs/next/adr/0016-universal-web-app.md:46-48`), so a legacy bearer that stops verifying ends that device's access permanently - there is no re-pairing path.

**What breaks if support is removed:**

- Every legacy paired phone is signed out at the next request. Data loss: none - the
  user's training lives in `state-<uid>.json` and in the app, and the phone re-syncs
  after it signs in again.
- The account-deletion "device" proof (`api/server.js:2851`) and the password-change
  token return (`:1733`) would need a different path for those devices.
- The published API contract changes: `api/openapi.yaml:6180-6192` documents the
  `bearerAuth` scheme and says in so many words that it is *"a client paired before the
  pairing routes were removed"*. The plan lists `api/openapi.yaml` as an affected file
  but does not record that the legacy bearer is part of the *published* contract, not
  just an internal branch.
- **The tests would have to change**, not just be updated to match: `server-token-refresh.test.js`
  and `server-csrf-bearer.test.js` currently assert the legacy behaviour, so removing
  it deletes assertions. (This document changes no test.)

**A correction to the packet's impact sentence.** `OWNER-DECISION-PACKET.md:650-651`
says *"old paired phones stay signed in until expiry or global sign-out"*. Expiry
understates it: a bearer that calls `GET /api/me` past half its life is **renewed**
(`api/server.js:2635-2636`), so a phone that keeps starting renews itself indefinitely.
The real end conditions are: the session expires without a renewal, the profile signs out
everywhere, or the session version is revoked. The ledger's phrase "the old paired phones
signed out without notice" (`ENGINEERING-LEDGER.md`, B14f row) is the accurate one.

**Reversibility:** high. Sessions are stateless HMAC (`api/server.js:750-753`, comment
at `:743-749`); restoring the bearer branches restores the old behaviour with no data
migration either way. The plan's rollback line (`PHASE-B-IMPLEMENTATION-PLANS.md:266`)
is correct.

**There is already an account-wide kill switch.** `POST /api/logout/all`
(`api/server.js:2804`) bumps the account's session version (`user.sv`, `:2807`), and
`sessionUser` refuses any token whose version no longer matches (`:815`). Every session
for that account stops verifying, legacy bearers included, with no code change.
`POST /api/logout` (`:2782`) is narrower: it revokes only the credential that request
carried, by writing its digest into `user.endedSessions` (`:816`) - and it does that for
a session cookie only, so a bearer cannot revoke itself that way.

### 3.3 Exact blockers and prerequisites

| Blocker | Missing input | Evidence that would satisfy it | Who supplies it |
|---|---|---|---|
| **No announced end date** | a date and a channel | a release-note line naming the date and what happens on it, plus the ADR 0016 consequences restated (`docs/next/adr/0016-universal-web-app.md:46-48`) | owner |
| **No announcement channel exists** | a decision | the app has no native shells left (ADR 0016), so there is no store release note to publish in; the remaining channels are the web app itself, the release notes, and the owner's own notice to the people who still run the old paired app | owner |
| **"Old paired phones" are not enumerated** | a count | the server can count bearer sessions by kind, but no such counter exists today; without it the blast radius is unknown | agent, after an owner decision to add a read-only counter |
| **The published contract would change** | an owner decision to change a published API | the `bearerAuth` scheme at `api/openapi.yaml:6180-6192` | owner |
| **The legacy bearer must not be silently dropped** | the announced date | - | owner |

### 3.4 Smallest viable resolution

**Do now, with no owner decision:**

1. Nothing in the code. The legacy bearer is harmless while it is documented and while
   it is the only way those phones can authenticate.
2. Note in the release notes that legacy bearers are scheduled to end, with a date to be
   set by the owner. Writing the note costs nothing and is the thing the ledger says is
   missing.

**The smallest viable END-DATE change** (only after the owner selects and announces
a deadline) is a server-side wall-clock cut-off for legacy bearer acceptance and renewal.
At or after the configured UTC deadline, reject legacy bearer authentication and do not
issue a refreshed legacy bearer, irrespective of when it was issued or last refreshed.
Before the deadline, preserve existing authentication and renewal behavior. Do not infer
issuance time from expiry: renewal replaces expiry and historical session lifetimes may
differ. Verify the shared authentication and renewal paths, including the boundary instant,
a bearer refreshed before the deadline, and unaffected cookie sessions. Document the
announced deadline and behavior in the API contract before implementation. Removing the
legacy branches entirely remains a separate, explicitly approved follow-up.

**Must NOT be done yet:**

- No removal of the bearer branches before an announced date has passed.
- No change to `api/openapi.yaml:6180-6192` while the code still accepts bearers, and
  no change to the code while the document still promises them.
- No edit to `api/test/server-token-refresh.test.js` or
  `api/test/server-csrf-bearer.test.js` before the end-date decision - they are the
  specification of the current behaviour.
- No "sign out everywhere" sweep over the user base as a substitute for an announcement:
  it is indistinguishable from a bug to the affected phone.

### 3.5 Recommendation

**Needs owner decision** - the packet's question (`OWNER-DECISION-PACKET.md:671-672`),
plus the channel:

> *"B14f: END-NOW, KEEP, or END-DATE: <date> for legacy bearer sessions - and if
> END-DATE, where is the end date announced (the web app has no native shells left, so
> there is no store release note)?"*

Until then: **KEEP**. "Sign out everywhere" is available today if the owner wants one
account's sessions (legacy bearers included) ended at once, but it is an account-wide
action, not a per-device one.

---

## 4. Owner decisions still required

| # | Item | Exact question | Answer needed from | Blocks |
|---|---|---|---|---|
| 1 | **B14d** | ON-TOUCH (export keyword only, one fork-touched file per change, never the symbol) or FROZEN? | owner | any B14d work |
| 2 | **B14d** | After a dynamic-import-aware rescan, may the ledger be updated with the verified counts? | owner | the ledger's accuracy |
| 3 | **B14e** | PURGE or LEAVE the legacy watch files and `db.watchLinks`? | owner | any B14e work |
| 4 | **B14e** | Who runs the live `DATA_DIR` backup + restore verification, and by when? (until then PURGE cannot be executed safely) | owner | the purge itself |
| 5 | **B14f** | END-NOW, KEEP or END-DATE: <date>? | owner | any B14f work |
| 6 | **B14f** | If END-DATE, where is the end date announced? (no native shells remain - ADR 0016) | owner | the announcement |

The B14d inventory remains technically blocked pending a dynamic-import-aware rescan.
B14e and B14f code verification is recorded here; their owner decisions remain open.

---

## 5. What was verified, and what was not

**Verified against `origin/main` (`7c8e70d9`):**

- Every `path:line` cited for B14d, B14e and B14f, including all of the plan's and the
  packet's code citations (B14d's pattern, B14e's four sites, B14f's seven sites and
  the four `openapi.yaml` references).
- The B14d candidate set, rebuilt by import-graph analysis and validated against 15
  hand greps.
- That no B14d candidate has a persisted-key dependency, and that no package in the
  repository is published.
- That `db.watchLinks` holds only SHA-256 hashes, and what `watch-<uid>.json`
  contained, from the removed relay code (`d9278f245^`).
- That no route issues a new bearer, and that the pairing routes are gone.
- That the bearer session lifetime is 90 days by default and that a bearer renews
  itself.

**Not verified (marked as such above):**

- Whether the live production server has a current, verified `DATA_DIR` archive. No
  live manifest, backup receipt or restore-test record is in this repository.
- The number of `watch-*.json` files on any live server (`counts.watchFiles` is
  unknown until a manifest is taken).
- How many legacy bearer sessions are in the wild. No counter exists; the server does
  not record bearer sessions.
- Whether any consumer outside this repository imports one of the 942 candidates. All
  three packages are `"private": true` and nothing is published, so no npm consumer can
  - but a private fork or a script outside the repository would not show up here.
- Whether the watch snapshot inside `watch-<uid>.json` is a pure duplicate of
  `state-<uid>.json`. The writers are gone; no current code compares them.
- The `docs/next/ENGINEERING-LEDGER.md` rows were read from the unmerged branch
  `mimo/engineering-ledger`; they are not part of `main` and may change before that
  branch lands.

---

## Appendix A - the B14d inventory

### A1. Full per-export inventory (all 942 candidates)

One row per export. `Tests` is the number of test files importing it; `App imp.` is the number of non-test importers (0 on every row, by definition of this list). `In module` says whether the symbol is still used inside its own file: if yes, deleting the symbol would change app behaviour, so only the `export` keyword can go. `Re-exp.` counts other modules that re-export the name, which would break at parse time if the export were removed. `Upstr.` says whether the defining file is byte-identical to upstream `main` (`DuarteSantos8/openGym` @ `97f0c919`).

| # | Export | Defining file | Line | Tests | App imp. | In module | JSX | Re-exp. | Upstr. | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `CONSENT_KINDS` | `api/consent.js` | 29 | 1 | 0 | no | no | 0 | same | T1-dead |
| 2 | `verifySignature` | `api/integrations/crypto.js` | 59 | 1 | 0 | no | no | 1 | same | T1-dead |
| 3 | `_clearCimdCache` | `api/oauth.js` | 222 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 4 | `createSupabaseVerifier` | `api/supabase-jwt.js` | 48 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 5 | `_resetLibraryLinksForTests` | `frontend/src/components/LibraryLink.jsx` | 63 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 6 | `JOINT_NAMES` | `frontend/src/components/mannequin/poses.js` | 47 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 7 | `POSE_LIMITS` | `frontend/src/components/mannequin/poses.js` | 51 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 8 | `stillTextFor` | `frontend/src/components/mannequin/poses.js` | 157 | 3 | 0 | no | no | 0 | fork | T1-dead |
| 9 | `createMannequinScene` | `frontend/src/components/mannequin/scene.js` | 47 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 10 | `_resetNfcRunForTests` | `frontend/src/components/Nfc.jsx` | 198 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 11 | `_resetRoutineLinksForTests` | `frontend/src/components/RoutineShare.jsx` | 222 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 12 | `scanQrCode` | `frontend/src/components/ScanCode.jsx` | 31 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 13 | `openTerm` | `frontend/src/components/Term.jsx` | 4 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 14 | `_setAnchorWait` | `frontend/src/components/Tour.jsx` | 121 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 15 | `buildZip` | `frontend/src/lib/__fixtures__/build-zip.js` | 7 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 16 | `collectionCases` | `frontend/src/lib/__fixtures__/contracts/merge-cases.mjs` | 7 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 17 | `boundaryCases` | `frontend/src/lib/__fixtures__/contracts/merge-cases.mjs` | 74 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 18 | `reviewCases` | `frontend/src/lib/__fixtures__/contracts/merge-cases.mjs` | 99 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 19 | `activityLine` | `frontend/src/lib/activities.js` | 214 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 20 | `mergeHealthActivities` | `frontend/src/lib/activities.js` | 308 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 21 | `packQualities` | `frontend/src/lib/anim-quality.js` | 30 | 1 | 0 | no | no | 0 | same | T1-dead |
| 22 | `parsePackId` | `frontend/src/lib/anim-quality.js` | 34 | 1 | 0 | no | no | 0 | same | T1-dead |
| 23 | `clipSources` | `frontend/src/lib/anim-quality.js` | 80 | 3 | 0 | no | no | 0 | same | T1-dead |
| 24 | `wantedPack` | `frontend/src/lib/anim-quality.js` | 97 | 1 | 0 | no | no | 0 | same | T1-dead |
| 25 | `BIO` | `frontend/src/lib/api.js` | 8 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 26 | `isAppleExport` | `frontend/src/lib/apple-health.js` | 70 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 27 | `appleRecords` | `frontend/src/lib/apple-health.js` | 243 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 28 | `chainCues` | `frontend/src/lib/auto-holds.js` | 169 | 1 | 0 | no | no | 0 | same | T1-dead |
| 29 | `makeBackHandler` | `frontend/src/lib/back.js` | 16 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 30 | `exportBackupZip` | `frontend/src/lib/backup-media.js` | 86 | 7 | 0 | no | no | 0 | same | T1-dead |
| 31 | `backupImportError` | `frontend/src/lib/backup-media.js` | 110 | 1 | 0 | no | no | 0 | same | T1-dead |
| 32 | `readBackupFile` | `frontend/src/lib/backup-media.js` | 122 | 7 | 0 | no | no | 0 | same | T1-dead |
| 33 | `plateSplit` | `frontend/src/lib/bar.js` | 107 | 3 | 0 | no | no | 0 | same | T1-dead |
| 34 | `VIEW_AREAS` | `frontend/src/lib/body-focus.js` | 36 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 35 | `BODY_SPLIT` | `frontend/src/lib/body-geometry.js` | 27 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 36 | `e1rmFromRpe` | `frontend/src/lib/calculators.js` | 60 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 37 | `brandBadgeBox` | `frontend/src/lib/card-draw.js` | 152 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 38 | `CHALLENGE_IDS` | `frontend/src/lib/challenges.js` | 287 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 39 | `buildCheckinNotifications` | `frontend/src/lib/checkin-reminder.js` | 101 | 1 | 0 | no | no | 0 | same | T1-dead |
| 40 | `checkinNames` | `frontend/src/lib/checkin-reminder.js` | 145 | 1 | 0 | no | no | 0 | same | T1-dead |
| 41 | `lockCues` | `frontend/src/lib/circuit.js` | 599 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 42 | `watchAccount` | `frontend/src/lib/cloud/account-watch.js` | 15 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 43 | `hasFeature` | `frontend/src/lib/cloud/entitlement.js` | 65 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 44 | `loadEntitlement` | `frontend/src/lib/cloud/entitlement.js` | 83 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 45 | `watchLink` | `frontend/src/lib/cloud/link-watch.js` | 20 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 46 | `tellLinkFailure` | `frontend/src/lib/cloud/link-watch.js` | 51 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 47 | `hasAiConsent` | `frontend/src/lib/coach-consent.js` | 64 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 48 | `_resetAiConsent` | `frontend/src/lib/coach-consent.js` | 89 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 49 | `demoCohort` | `frontend/src/lib/coach-demo.js` | 160 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 50 | `demoStatus` | `frontend/src/lib/coach-demo.js` | 174 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 51 | `demoReview` | `frontend/src/lib/coach-demo.js` | 193 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 52 | `demoPlan` | `frontend/src/lib/coach-demo.js` | 200 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 53 | `demoRefine` | `frontend/src/lib/coach-demo.js` | 204 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 54 | `demoAsk` | `frontend/src/lib/coach-demo.js` | 213 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 55 | `demoResolve` | `frontend/src/lib/coach-demo.js` | 243 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 56 | `demoDisclosure` | `frontend/src/lib/coach-demo.js` | 244 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 57 | `CHANGE_TYPES` | `frontend/src/lib/coach.js` | 655 | 1 | 0 | no | no | 1 | fork | T1-dead |
| 58 | `buildDemoState` | `frontend/src/lib/demoSeed.js` | 63 | 5 | 0 | no | no | 0 | same | T1-dead |
| 59 | `_resetDisplay` | `frontend/src/lib/display-prefs.js` | 110 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 60 | `ownsDumbbells` | `frontend/src/lib/dumbbells.js` | 198 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 61 | `featureAvailable` | `frontend/src/lib/edition.js` | 27 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 62 | `guidedIds` | `frontend/src/lib/exercise-guide.js` | 12 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 63 | `guidedView` | `frontend/src/lib/exercise-guide.js` | 73 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 64 | `resetPictureIndex` | `frontend/src/lib/exercise-pictures.js` | 45 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 65 | `stepUpSuggestion` | `frontend/src/lib/experience.js` | 66 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 66 | `fitRecords` | `frontend/src/lib/fit-health.js` | 205 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 67 | `weightDecimals` | `frontend/src/lib/format.js` | 79 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 68 | `isGadgetbridgeDb` | `frontend/src/lib/gadgetbridge.js` | 46 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 69 | `gadgetbridgeRecords` | `frontend/src/lib/gadgetbridge.js` | 61 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 70 | `KNOWN_GLYPHS` | `frontend/src/lib/glyphs.js` | 46 | 1 | 0 | no | no | 0 | same | T1-dead |
| 71 | `isHealthConnectDb` | `frontend/src/lib/health-connect.js` | 64 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 72 | `healthConnectRecords` | `frontend/src/lib/health-connect.js` | 83 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 73 | `mappingFor` | `frontend/src/lib/health-csv.js` | 126 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 74 | `isTimed` | `frontend/src/lib/history.js` | 65 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 75 | `buildHevyExerciseMap` | `frontend/src/lib/import-hevy.js` | 133 | 1 | 0 | no | no | 0 | same | T1-dead |
| 76 | `prevRung` | `frontend/src/lib/ladders.js` | 72 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 77 | `legacyPreviewActivityFile` | `frontend/src/lib/legacy-activity-preview.js` | 45 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 78 | `cardioGoalOf` | `frontend/src/lib/lifetime.js` | 55 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 79 | `PRESET_IDS` | `frontend/src/lib/live-layout.js` | 171 | 1 | 0 | no | no | 0 | same | T1-dead |
| 80 | `layoutOf` | `frontend/src/lib/live-layout.js` | 206 | 1 | 0 | no | no | 0 | same | T1-dead |
| 81 | `shownOn` | `frontend/src/lib/live-layout.js` | 269 | 1 | 0 | no | no | 0 | same | T1-dead |
| 82 | `addTile` | `frontend/src/lib/live-layout.js` | 280 | 1 | 0 | no | no | 0 | same | T1-dead |
| 83 | `removeTile` | `frontend/src/lib/live-layout.js` | 281 | 1 | 0 | no | no | 0 | same | T1-dead |
| 84 | `resizeTile` | `frontend/src/lib/live-layout.js` | 282 | 1 | 0 | no | no | 0 | same | T1-dead |
| 85 | `addAction` | `frontend/src/lib/live-layout.js` | 283 | 1 | 0 | no | no | 0 | same | T1-dead |
| 86 | `removeAction` | `frontend/src/lib/live-layout.js` | 284 | 1 | 0 | no | no | 0 | same | T1-dead |
| 87 | `moveTile` | `frontend/src/lib/live-layout.js` | 292 | 1 | 0 | no | no | 0 | same | T1-dead |
| 88 | `moveAction` | `frontend/src/lib/live-layout.js` | 293 | 1 | 0 | no | no | 0 | same | T1-dead |
| 89 | `resetSurface` | `frontend/src/lib/live-layout.js` | 295 | 1 | 0 | no | no | 0 | same | T1-dead |
| 90 | `ingestMediaFile` | `frontend/src/lib/media-ingest.js` | 271 | 1 | 0 | no | no | 0 | same | T1-dead |
| 91 | `_resetMediaOwed` | `frontend/src/lib/media-owed.js` | 105 | 5 | 0 | no | no | 0 | same | T1-dead |
| 92 | `startMediaPrefetch` | `frontend/src/lib/media-prefetch.js` | 111 | 1 | 0 | no | no | 0 | same | T1-dead |
| 93 | `jpeg` | `frontend/src/lib/media-samples.test-util.js` | 23 | 12 | 0 | no | no | 1 | same | T1-dead |
| 94 | `png` | `frontend/src/lib/media-samples.test-util.js` | 29 | 10 | 0 | no | no | 1 | same | T1-dead |
| 95 | `webpVp8` | `frontend/src/lib/media-samples.test-util.js` | 30 | 2 | 0 | no | no | 0 | same | T1-dead |
| 96 | `webpVp8l` | `frontend/src/lib/media-samples.test-util.js` | 31 | 1 | 0 | no | no | 0 | same | T1-dead |
| 97 | `webpVp8x` | `frontend/src/lib/media-samples.test-util.js` | 35 | 1 | 0 | no | no | 0 | same | T1-dead |
| 98 | `comment` | `frontend/src/lib/media-samples.test-util.js` | 47 | 2 | 0 | no | no | 0 | same | T1-dead |
| 99 | `plainText` | `frontend/src/lib/media-samples.test-util.js` | 48 | 1 | 0 | no | no | 0 | same | T1-dead |
| 100 | `gif` | `frontend/src/lib/media-samples.test-util.js` | 50 | 4 | 0 | no | no | 1 | same | T1-dead |
| 101 | `webm` | `frontend/src/lib/media-samples.test-util.js` | 112 | 2 | 0 | no | no | 0 | same | T1-dead |
| 102 | `menuItemsOf` | `frontend/src/lib/menu-items.js` | 4 | 3 | 0 | no | no | 0 | same | T1-dead |
| 103 | `onCount` | `frontend/src/lib/modules.js` | 109 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 104 | `glbMeshNames` | `frontend/src/lib/muscle-3d.js` | 20 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 105 | `slugWeight` | `frontend/src/lib/muscles.js` | 56 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 106 | `matchesMuscleGroups` | `frontend/src/lib/muscles.js` | 215 | 2 | 0 | no | no | 0 | fork | T1-dead |
| 107 | `_resetNfcForTests` | `frontend/src/lib/nfc.js` | 87 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 108 | `nudgeMinute` | `frontend/src/lib/nudge.js` | 72 | 2 | 0 | no | no | 1 | same | T1-dead |
| 109 | `foodDays` | `frontend/src/lib/nutrition-diary.js` | 109 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 110 | `changeWater` | `frontend/src/lib/nutrition/hydration.js` | 44 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 111 | `readOntArchive` | `frontend/src/lib/nutrition/ont-import.js` | 113 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 112 | `mergeOntRows` | `frontend/src/lib/nutrition/ont-import.js` | 142 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 113 | `calculate1RMAccuracy` | `frontend/src/lib/onerm.js` | 217 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 114 | `isWebReturn` | `frontend/src/lib/openrouter-signin.js` | 20 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 115 | `finishWebSignIn` | `frontend/src/lib/openrouter-signin.js` | 26 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 116 | `everyAnswer` | `frontend/src/lib/planner.js` | 252 | 3 | 0 | no | no | 0 | fork | T1-dead |
| 117 | `recoveryCountsStreak` | `frontend/src/lib/recovery-sessions.js` | 55 | 1 | 0 | no | no | 0 | same | T1-dead |
| 118 | `recoveryTotals` | `frontend/src/lib/recovery-sessions.js` | 73 | 1 | 0 | no | no | 0 | same | T1-dead |
| 119 | `routineHits` | `frontend/src/lib/routine-library.js` | 52 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 120 | `importBundle` | `frontend/src/lib/routine-library.js` | 58 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 121 | `_resetLibrary` | `frontend/src/lib/routine-library.js` | 65 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 122 | `sharingOn` | `frontend/src/lib/sharing-api.js` | 10 | 1 | 0 | no | no | 0 | same | T1-dead |
| 123 | `ingestSoundFile` | `frontend/src/lib/sound-ingest.js` | 93 | 1 | 0 | no | no | 0 | same | T1-dead |
| 124 | `_setOwnSoundSource` | `frontend/src/lib/sound.js` | 148 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 125 | `setNativeBuzzer` | `frontend/src/lib/sound.js` | 230 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 126 | `openSqlite` | `frontend/src/lib/sqlite-read.js` | 21 | 3 | 0 | no | no | 0 | fork | T1-dead |
| 127 | `excuseLabel` | `frontend/src/lib/streak-explain.js` | 86 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 128 | `excuseLine` | `frontend/src/lib/streak-explain.js` | 89 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 129 | `tourBack` | `frontend/src/lib/tour.js` | 312 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 130 | `trackRecords` | `frontend/src/lib/track-files.js` | 131 | 3 | 0 | no | no | 0 | fork | T1-dead |
| 131 | `NOTICE_KINDS` | `frontend/src/lib/trainer-notices.js` | 15 | 1 | 0 | no | no | 0 | same | T1-dead |
| 132 | `isZip` | `frontend/src/lib/unzip.js` | 11 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 133 | `zipEntries` | `frontend/src/lib/unzip.js` | 21 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 134 | `entryBytes` | `frontend/src/lib/unzip.js` | 96 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 135 | `ensureSoundFiles` | `frontend/src/lib/user-sounds-files.js` | 10 | 1 | 0 | no | no | 0 | same | T1-dead |
| 136 | `isUserTone` | `frontend/src/lib/user-sounds.js` | 139 | 1 | 0 | no | no | 0 | same | T1-dead |
| 137 | `shouldShrink` | `frontend/src/lib/video-shrink.js` | 37 | 1 | 0 | no | no | 0 | same | T1-dead |
| 138 | `shrinkVideo` | `frontend/src/lib/video-shrink.js` | 72 | 1 | 0 | no | no | 0 | same | T1-dead |
| 139 | `WEB_VIEWPORT` | `frontend/src/lib/viewport-zoom.js` | 13 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 140 | `mergeVitals` | `frontend/src/lib/vitals.js` | 110 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 141 | `_resetPicks` | `frontend/src/lib/voice-styles.js` | 116 | 1 | 0 | no | no | 0 | same | T1-dead |
| 142 | `DAY_MS` | `frontend/src/lib/webdav.js` | 27 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 143 | `CARD_WIDTH` | `frontend/src/lib/workout-card.js` | 23 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 144 | `workoutOption` | `frontend/src/lib/workout-options.test-util.js` | 8 | 4 | 0 | no | no | 0 | same | T1-dead |
| 145 | `elapsedMs` | `frontend/src/lib/workout-pause.js` | 41 | 1 | 0 | no | no | 0 | same | T1-dead |
| 146 | `notificationPlan` | `frontend/src/lib/wrapped.js` | 118 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 147 | `DOOR_EXERCISES` | `frontend/src/seasonal/advent-doors.js` | 77 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 148 | `DOOR_STRINGS` | `frontend/src/seasonal/advent-doors.js` | 80 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 149 | `finishWorkoutNow` | `frontend/src/sheets.jsx` | 6029 | 6 | 0 | no | no | 0 | fork | T1-dead |
| 150 | `forgetLink` | `frontend/src/views/cloud/Account.jsx` | 36 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 151 | `todaysWorkout` | `frontend/src/views/ProgressPhotos.jsx` | 48 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 152 | `groupByDate` | `frontend/src/views/ProgressPhotos.jsx` | 75 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 153 | `pickerOptions` | `frontend/src/views/stats-pick.test-util.js` | 29 | 3 | 0 | no | no | 0 | same | T1-dead |
| 154 | `pickFrom` | `frontend/src/views/stats-pick.test-util.js` | 33 | 5 | 0 | no | no | 0 | same | T1-dead |
| 155 | `_resetHintQuiet` | `frontend/src/views/Workout.jsx` | 3018 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 156 | `_seedStateForTests` | `mcp/src/state.js` | 202 | 6 | 0 | no | no | 0 | fork | T1-dead |
| 157 | `_resetWriteWindow` | `mcp/src/write-tools.js` | 30 | 2 | 0 | no | no | 0 | same | T1-dead |
| 158 | `stagedExercises` | `scripts/de-name-rules.mjs` | 25 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 159 | `checkName` | `scripts/de-name-rules.mjs` | 181 | 1 | 0 | no | no | 0 | fork | T1-dead |
| 160 | `barcodeProblem` | `api/addons/food.js` | 9 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 161 | `normalizeOpenFoodFacts` | `api/addons/food.js` | 50 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 162 | `BUDGETS` | `api/budgets.js` | 7 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 163 | `lastLogged` | `api/checkin-reminder.js` | 35 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 164 | `itemDue` | `api/checkin-reminder.js` | 54 | 2 | 0 | yes | no | 1 | same | T2-helper |
| 165 | `geminiSchema` | `api/coach/core/adapters/gemini.js` | 60 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 166 | `geminiSpec` | `api/coach/core/adapters/gemini.js` | 65 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 167 | `strictSchema` | `api/coach/core/adapters/openai.js` | 155 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 168 | `placeDays` | `api/coach/core/coach-draft.js` | 76 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 169 | `MAX_RECORDS` | `api/coach/core/context.js` | 123 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 170 | `MAX_NUTRITION_DAYS` | `api/coach/core/context.js` | 230 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 171 | `cleanVitals` | `api/coach/core/context.js` | 274 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 172 | `RETRY_AFTER_MS` | `api/coach/core/due.js` | 98 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 173 | `ROUTINE_GLYPHS` | `api/coach/core/glyphs.js` | 13 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 174 | `LEGACY_ROUTINE_GLYPHS` | `api/coach/core/glyphs.js` | 20 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 175 | `benchNeedOf` | `api/coach/core/library.js` | 109 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 176 | `benchAllows` | `api/coach/core/library.js` | 126 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 177 | `focusOf` | `api/coach/core/library.js` | 207 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 178 | `OPENROUTER_KEYS` | `api/coach/core/openrouter-oauth.js` | 9 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 179 | `MIN_REVIEW_SESSIONS` | `api/coach/core/payload.js` | 29 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 180 | `cleanPlan` | `api/coach/core/payload.js` | 422 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 181 | `sinceDay` | `api/coach/core/payload.js` | 468 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 182 | `reviewWindow` | `api/coach/core/payload.js` | 474 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 183 | `FULL_DETAIL_SESSIONS` | `api/coach/core/payload.js` | 547 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 184 | `attemptOnce` | `api/coach/core/pipeline.js` | 28 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 185 | `preferredLines` | `api/coach/core/plan-generator.js` | 48 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 186 | `coverageOf` | `api/coach/core/plan-generator.js` | 161 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 187 | `taskOf` | `api/coach/core/prompt.js` | 6 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 188 | `FORMAT` | `api/coach/core/routine-library.js` | 12 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 189 | `MAX_ENTRIES` | `api/coach/core/routine-library.js` | 15 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 190 | `cleanEntry` | `api/coach/core/routine-library.js` | 36 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 191 | `REVIEW_SCHEMA` | `api/coach/core/schemas.js` | 14 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 192 | `CREATE_SCHEMA` | `api/coach/core/schemas.js` | 97 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 193 | `weekKeyOf` | `api/coach/core/streak.js` | 56 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 194 | `ruleTimeline` | `api/coach/core/streak.js` | 77 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 195 | `ruleAt` | `api/coach/core/streak.js` | 86 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 196 | `CHANGE_TYPES` | `api/coach/core/validate.js` | 35 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 197 | `TIMEOUT_MS` | `api/coach/jobs.js` | 44 | 1 | 0 | yes | no | 2 | fork | T2-helper |
| 198 | `CONSENT_TEXTS` | `api/consent.js` | 8 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 199 | `DEVICE_LINK_TTL_MS` | `api/device-link.js` | 24 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 200 | `makeLinkCode` | `api/device-link.js` | 30 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 201 | `hashLinkCode` | `api/device-link.js` | 37 | 3 | 0 | yes | no | 0 | same | T2-helper |
| 202 | `foodLookupDns` | `api/food-lookup.js` | 108 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 203 | `createFoodTransport` | `api/food-lookup.js` | 122 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 204 | `INBOX_LIMITS` | `api/inbox.js` | 22 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 205 | `INBOX_ID_RE` | `api/inbox.js` | 24 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 206 | `sniffActivity` | `api/inbox.js` | 44 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 207 | `icsText` | `api/integrations/calendar.js` | 41 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 208 | `dayRoutines` | `api/integrations/calendar.js` | 65 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 209 | `TIMEOUT_MS` | `api/integrations/providers/nutritrace.js` | 22 | 1 | 0 | yes | no | 2 | fork | T2-helper |
| 210 | `READ_MAX` | `api/integrations/providers/nutritrace.js` | 23 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 211 | `TIMEOUT_MS` | `api/integrations/providers/webhook.js` | 18 | 1 | 0 | yes | no | 2 | same | T2-helper |
| 212 | `READ_MAX` | `api/integrations/providers/webhook.js` | 19 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 213 | `judge` | `api/integrations/providers/webhook.js` | 68 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 214 | `LOG_MAX` | `api/integrations/store.js` | 22 | 2 | 0 | yes | no | 1 | same | T2-helper |
| 215 | `jpegClean` | `api/library/metadata.js` | 20 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 216 | `pngClean` | `api/library/metadata.js` | 33 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 217 | `webpClean` | `api/library/metadata.js` | 44 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 218 | `gifClean` | `api/library/metadata.js` | 55 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 219 | `wavInfo` | `api/library/metadata.js` | 85 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 220 | `mp4Clean` | `api/library/metadata.js` | 103 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 221 | `loadCatalogueHashes` | `api/library/store.js` | 29 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 222 | `MEDIA_TYPES` | `api/media.js` | 43 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 223 | `sniffMedia` | `api/media.js` | 176 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 224 | `mp4Info` | `api/media.js` | 233 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 225 | `referencedHashes` | `api/media.js` | 310 | 9 | 0 | yes | no | 1 | same | T2-helper |
| 226 | `nudgeMinute` | `api/nudge.js` | 22 | 2 | 0 | yes | no | 1 | same | T2-helper |
| 227 | `CLIENTS_MAX` | `api/oauth.js` | 35 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 228 | `REQUEST_TTL_MS` | `api/oauth.js` | 36 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 229 | `ACCESS_TTL_MS` | `api/oauth.js` | 39 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 230 | `REFRESH_GRACE_MS` | `api/oauth.js` | 41 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 231 | `assistantOf` | `api/oauth.js` | 111 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 232 | `negotiateAuthMethod` | `api/oauth.js` | 177 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 233 | `cimdClient` | `api/oauth.js` | 191 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 234 | `claimAt` | `api/oidc/accounts.js` | 12 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 235 | `decodeJwt` | `api/oidc/jwt.js` | 38 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 236 | `verifySignature` | `api/oidc/jwt.js` | 55 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 237 | `cleanOrigin` | `api/origin.js` | 16 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 238 | `passkeyName` | `api/passkeys-store.js` | 25 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 239 | `routineEmoji` | `api/push-messages.js` | 55 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 240 | `cleanNext` | `api/push-messages.js` | 69 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 241 | `dataManifest` | `api/scripts/data-manifest.mjs` | 35 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 242 | `compareManifests` | `api/scripts/data-manifest.mjs` | 60 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 243 | `nullSource` | `api/sources/nutrition.js` | 17 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 244 | `cleanDay` | `api/sources/nutrition.js` | 32 | 2 | 0 | yes | no | 1 | same | T2-helper |
| 245 | `openNutritionSource` | `api/sources/nutrition.js` | 45 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 246 | `SupabaseJwtError` | `api/supabase-jwt.js` | 27 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 247 | `issuerOf` | `api/supabase-jwt.js` | 35 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 248 | `OPTIONAL_COLLECTIONS` | `api/sync-stamps.js` | 69 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 249 | `mergeOptionalEntries` | `api/sync-stamps.js` | 132 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 250 | `mergeOptionalCollections` | `api/sync-stamps.js` | 162 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 251 | `stampOptionalCollections` | `api/sync-stamps.js` | 200 | 4 | 0 | yes | no | 1 | fork | T2-helper |
| 252 | `STAMPED_MAPS` | `api/sync-stamps.js` | 248 | 17 | 0 | yes | no | 1 | fork | T2-helper |
| 253 | `mergeDeletions` | `api/sync-stamps.js` | 258 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 254 | `mergeEdits` | `api/sync-stamps.js` | 271 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 255 | `COACH_CAPS` | `api/sync-stamps.js` | 568 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 256 | `mergeCoach` | `api/sync-stamps.js` | 591 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 257 | `orderMoved` | `api/sync-stamps.js` | 621 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 258 | `keepUnknown` | `api/sync-stamps.js` | 717 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 259 | `TOKENS_MAX` | `api/tokens.js` | 35 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 260 | `weekOf` | `api/trainers/projections.js` | 33 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 261 | `missedDays` | `api/trainers/projections.js` | 59 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 262 | `LEAD_MODES` | `api/trainers/scopes.js` | 44 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 263 | `WRAPPED_HOUR` | `api/wrapped.js` | 19 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 264 | `entryFiles` | `frontend/scripts/check-bundle-budget.mjs` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 265 | `measure` | `frontend/scripts/check-bundle-budget.mjs` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 266 | `problems` | `frontend/scripts/check-bundle-budget.mjs` | 50 | 2 | 0 | yes | no | 1 | fork | T2-helper |
| 267 | `readBudget` | `frontend/scripts/check-bundle-budget.mjs` | 67 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 268 | `regexFeatures` | `frontend/scripts/check-bundle-syntax.mjs` | 22 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 269 | `unsupportedSyntax` | `frontend/scripts/check-bundle-syntax.mjs` | 66 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 270 | `checkBundle` | `frontend/scripts/check-bundle-syntax.mjs` | 92 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 271 | `profileNames` | `frontend/scripts/fit-exercise-names.mjs` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 272 | `profileCategories` | `frontend/scripts/fit-exercise-names.mjs` | 32 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 273 | `render` | `frontend/scripts/fit-exercise-names.mjs` | 40 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 274 | `stripMediapipeTelemetry` | `frontend/scripts/vite-no-mediapipe-telemetry.mjs` | 11 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 275 | `STARTERS` | `frontend/src/components/AskCoach.jsx` | 10 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 276 | `__test` | `frontend/src/components/BodyFocus.jsx` | 29 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 277 | `MIN_HEIGHT` | `frontend/src/components/ChatInput.jsx` | 11 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 278 | `composerHeight` | `frontend/src/components/ChatInput.jsx` | 21 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 279 | `dateValue` | `frontend/src/components/DateField.test-util.js` | 12 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 280 | `pickDate` | `frontend/src/components/DateField.test-util.js` | 14 | 9 | 0 | yes | no | 0 | same | T2-helper |
| 281 | `deleteAccountError` | `frontend/src/components/DeleteAccount.jsx` | 25 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 282 | `WHEEL_ITEM` | `frontend/src/components/DurationWheel.jsx` | 27 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 283 | `SETTLE_MS` | `frontend/src/components/DurationWheel.jsx` | 30 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 284 | `gearLine` | `frontend/src/components/Gear.jsx` | 26 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 285 | `POSES` | `frontend/src/components/mannequin/poses.js` | 60 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 286 | `POSE_LOOPS` | `frontend/src/components/mannequin/poses.js` | 139 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 287 | `jointsAt` | `frontend/src/components/mannequin/poses.js` | 194 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 288 | `autoplayMuted` | `frontend/src/components/Media.jsx` | 105 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 289 | `autoplayClip` | `frontend/src/components/Media.jsx` | 127 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 290 | `oidcError` | `frontend/src/components/OidcAccount.jsx` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 291 | `looksLikeEmail` | `frontend/src/components/PasswordAuth.jsx` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 292 | `cameraError` | `frontend/src/components/PhotoCamera.jsx` | 27 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 293 | `applyRestLeft` | `frontend/src/components/RestTimer.jsx` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 294 | `incomingLink` | `frontend/src/components/RoutineShare.jsx` | 174 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 295 | `handleScannedText` | `frontend/src/components/ScanCode.jsx` | 21 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 296 | `readSharePref` | `frontend/src/components/ShareWorkout.jsx` | 38 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 297 | `hiddenOf` | `frontend/src/components/ShareWorkout.jsx` | 87 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 298 | `workoutPhotos` | `frontend/src/components/ShareWorkout.jsx` | 130 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 299 | `previewSheet` | `frontend/src/components/StartSheets.jsx` | 153 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 300 | `cardAxis` | `frontend/src/components/SwipeCards.jsx` | 26 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 301 | `cardCommits` | `frontend/src/components/SwipeCards.jsx` | 38 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 302 | `PENDING_GRACE_MS` | `frontend/src/components/SyncBanner.jsx` | 13 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 303 | `START_HOLD_MS` | `frontend/src/components/TabBar.jsx` | 29 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 304 | `numWidthCh` | `frontend/src/components/ui.jsx` | 29 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 305 | `SLIDER_GRAB_PX` | `frontend/src/components/ui.jsx` | 278 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 306 | `VALUE_BESIDE_MAX` | `frontend/src/components/ui.jsx` | 396 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 307 | `rateGoalSheet` | `frontend/src/components/WeightRate.jsx` | 93 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 308 | `openWorkoutMediaViewer` | `frontend/src/components/WorkoutMedia.jsx` | 131 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 309 | `DEFAULT_ACCENT` | `frontend/src/lib/accent.js` | 31 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 310 | `contrast` | `frontend/src/lib/accent.js` | 87 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 311 | `mix` | `frontend/src/lib/accent.js` | 93 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 312 | `GREY_TEXT` | `frontend/src/lib/accent.js` | 119 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 313 | `GREY_GAP` | `frontend/src/lib/accent.js` | 120 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 314 | `readableIn` | `frontend/src/lib/accent.js` | 148 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 315 | `inkOnBoth` | `frontend/src/lib/accent.js` | 186 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 316 | `customAccentVars` | `frontend/src/lib/accent.js` | 205 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 317 | `applyTintFallback` | `frontend/src/lib/accent.js` | 251 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 318 | `onCloudAccount` | `frontend/src/lib/account-badge.js` | 25 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 319 | `FALLBACK_KG` | `frontend/src/lib/active-energy.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 320 | `activityFromHealth` | `frontend/src/lib/activities.js` | 292 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 321 | `CHECK_GAP_MS` | `frontend/src/lib/activity-inbox.js` | 11 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 322 | `cleanAdvent` | `frontend/src/lib/advent.js` | 50 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 323 | `trainedOn` | `frontend/src/lib/advent.js` | 123 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 324 | `projectAngle` | `frontend/src/lib/advent.js` | 193 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 325 | `ANATOMY_MAX_PIXELS` | `frontend/src/lib/anatomy-runtime.js` | 3 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 326 | `BUILTIN_PX` | `frontend/src/lib/anim-quality.js` | 25 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 327 | `autoPx` | `frontend/src/lib/anim-quality.js` | 40 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 328 | `readChoice` | `frontend/src/lib/anim-quality.js` | 43 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 329 | `wantedQuality` | `frontend/src/lib/anim-quality.js` | 53 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 330 | `ANNIVERSARY_DAYS` | `frontend/src/lib/anniversaries.js` | 12 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 331 | `anniversaries` | `frontend/src/lib/anniversaries.js` | 23 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 332 | `appleScanner` | `frontend/src/lib/apple-health.js` | 76 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 333 | `auditLabel` | `frontend/src/lib/audit.js` | 114 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 334 | `auditReason` | `frontend/src/lib/audit.js` | 173 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 335 | `auditAct` | `frontend/src/lib/audit.js` | 187 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 336 | `holdPlanSec` | `frontend/src/lib/auto-holds.js` | 49 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 337 | `AVATAR_EDGE` | `frontend/src/lib/avatar.js` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 338 | `AVATAR_MAX_BYTES` | `frontend/src/lib/avatar.js` | 31 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 339 | `sourceRect` | `frontend/src/lib/avatar.js` | 104 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 340 | `hasImageMetadata` | `frontend/src/lib/avatar.js` | 130 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 341 | `EXIT_WINDOW` | `frontend/src/lib/back.js` | 5 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 342 | `decideBack` | `frontend/src/lib/back.js` | 8 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 343 | `BACKUP_JSON` | `frontend/src/lib/backup-media.js` | 34 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 344 | `sanitizeCustomMedia` | `frontend/src/lib/backup-media.js` | 54 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 345 | `storeBackupMedia` | `frontend/src/lib/backup-media.js` | 152 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 346 | `cleanBand` | `frontend/src/lib/bands.js` | 41 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 347 | `bandResistanceKg` | `frontend/src/lib/bands.js` | 128 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 348 | `bandRank` | `frontend/src/lib/bands.js` | 145 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 349 | `DEFAULT_BAR_KG` | `frontend/src/lib/bar.js` | 20 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 350 | `DEFAULT_BAR_LB` | `frontend/src/lib/bar.js` | 22 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 351 | `C128` | `frontend/src/lib/barcode.js` | 15 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 352 | `C39` | `frontend/src/lib/barcode.js` | 30 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 353 | `decodeBarsRow` | `frontend/src/lib/barcode.js` | 262 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 354 | `LRI` | `frontend/src/lib/bidi.js` | 12 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 355 | `FSI` | `frontend/src/lib/bidi.js` | 14 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 356 | `PDI` | `frontend/src/lib/bidi.js` | 15 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 357 | `rtlLang` | `frontend/src/lib/bidi.js` | 26 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 358 | `balanceIso` | `frontend/src/lib/bidi.js` | 32 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 359 | `bmrMifflin` | `frontend/src/lib/body-derived.js` | 39 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 360 | `bmrKatch` | `frontend/src/lib/body-derived.js` | 46 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 361 | `tdee` | `frontend/src/lib/body-derived.js` | 53 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 362 | `waistToHip` | `frontend/src/lib/body-derived.js` | 59 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 363 | `waistToHeight` | `frontend/src/lib/body-derived.js` | 65 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 364 | `AREA` | `frontend/src/lib/body-focus.js` | 31 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 365 | `toLandmarks` | `frontend/src/lib/body-photo.js` | 27 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 366 | `photoStore` | `frontend/src/lib/body-photo.js` | 45 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 367 | `TREND_ALPHA` | `frontend/src/lib/bodyweight.js` | 112 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 368 | `TREND_GAP_DAYS` | `frontend/src/lib/bodyweight.js` | 113 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 369 | `bootWait` | `frontend/src/lib/boot.js` | 7 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 370 | `KEEP_KEYS` | `frontend/src/lib/brand.js` | 18 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 371 | `rpePercent` | `frontend/src/lib/calculators.js` | 42 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 372 | `readGoal` | `frontend/src/lib/cardio-goals.js` | 137 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 373 | `PICKS` | `frontend/src/lib/challenges.js` | 39 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 374 | `MONTHS_KEPT` | `frontend/src/lib/challenges.js` | 41 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 375 | `GROUP_IDS` | `frontend/src/lib/challenges.js` | 69 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 376 | `weeksOfMonth` | `frontend/src/lib/challenges.js` | 105 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 377 | `stretch` | `frontend/src/lib/challenges.js` | 237 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 378 | `CHALLENGES` | `frontend/src/lib/challenges.js` | 263 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 379 | `pickChallenges` | `frontend/src/lib/challenges.js` | 297 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 380 | `CHECKIN_ID_BASE` | `frontend/src/lib/checkin-reminder.js` | 29 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 381 | `lastLogged` | `frontend/src/lib/checkin-reminder.js` | 58 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 382 | `itemDue` | `frontend/src/lib/checkin-reminder.js` | 75 | 2 | 0 | yes | no | 1 | same | T2-helper |
| 383 | `normalizeTyped` | `frontend/src/lib/checkin-typed.js` | 17 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 384 | `PREP_SEC` | `frontend/src/lib/circuit.js` | 29 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 385 | `stepCount` | `frontend/src/lib/circuit.js` | 173 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 386 | `SESSION_KEY` | `frontend/src/lib/cloud/auth.js` | 18 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 387 | `GRACE_SEC` | `frontend/src/lib/cloud/entitlement.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 388 | `EntitlementError` | `frontend/src/lib/cloud/entitlement.js` | 26 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 389 | `verifyEntitlement` | `frontend/src/lib/cloud/entitlement.js` | 35 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 390 | `stateOf` | `frontend/src/lib/cloud/entitlement.js` | 58 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 391 | `saveToken` | `frontend/src/lib/cloud/entitlement.js` | 72 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 392 | `loadToken` | `frontend/src/lib/cloud/entitlement.js` | 75 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 393 | `RESET_KEY` | `frontend/src/lib/cloud/pending-reset.js` | 9 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 394 | `cleanProfilePatch` | `frontend/src/lib/cloud/profile.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 395 | `LINK_KEY` | `frontend/src/lib/cloud/server-link.js` | 26 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 396 | `PENDING_MS` | `frontend/src/lib/cloud/server-link.js` | 28 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 397 | `ENDED_MS` | `frontend/src/lib/cloud/server-link.js` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 398 | `createServerLink` | `frontend/src/lib/cloud/server-link.js` | 54 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 399 | `resolveEntry` | `frontend/src/lib/coach-adapt.js` | 44 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 400 | `demoDebrief` | `frontend/src/lib/coach-demo.js` | 208 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 401 | `windowWorkouts` | `frontend/src/lib/coach-insights.js` | 23 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 402 | `SNAPSHOT_MAX` | `frontend/src/lib/coach.js` | 37 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 403 | `LOG_MAX` | `frontend/src/lib/coach.js` | 38 | 2 | 0 | yes | no | 1 | fork | T2-helper |
| 404 | `CHAT_MAX` | `frontend/src/lib/coach.js` | 39 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 405 | `ROUTINE_NAME_SEEN` | `frontend/src/lib/coach.js` | 165 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 406 | `currentValue` | `frontend/src/lib/coach.js` | 168 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 407 | `validateProposal` | `frontend/src/lib/coach.js` | 226 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 408 | `pushSnapshot` | `frontend/src/lib/coach.js` | 279 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 409 | `lightBundle` | `frontend/src/lib/coach.js` | 339 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 410 | `compareCanvasLayout` | `frontend/src/lib/compare-image.js` | 15 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 411 | `RESUME_KEY` | `frontend/src/lib/connect-resume.js` | 11 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 412 | `RESUME_TTL_MS` | `frontend/src/lib/connect-resume.js` | 12 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 413 | `connectRoute` | `frontend/src/lib/connect-resume.js` | 18 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 414 | `GRADE_WINDOWS` | `frontend/src/lib/consistency-grade.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 415 | `gradeOf` | `frontend/src/lib/consistency-grade.js` | 19 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 416 | `countedWorkouts` | `frontend/src/lib/counted-log.js` | 31 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 417 | `LIGHTER_PCT` | `frontend/src/lib/daily-form.js` | 37 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 418 | `lighterChanges` | `frontend/src/lib/daily-form.js` | 122 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 419 | `readDayPhoto` | `frontend/src/lib/day-photos.js` | 27 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 420 | `addDayPhoto` | `frontend/src/lib/day-photos.js` | 51 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 421 | `workoutOn` | `frontend/src/lib/day-photos.js` | 80 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 422 | `daySessions` | `frontend/src/lib/day-sessions.js` | 29 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 423 | `matchLocale` | `frontend/src/lib/default-lang.js` | 22 | 5 | 0 | yes | no | 0 | fork | T2-helper |
| 424 | `autoLang` | `frontend/src/lib/default-lang.js` | 36 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 425 | `browserLangs` | `frontend/src/lib/default-lang.js` | 71 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 426 | `dailyFormScores` | `frontend/src/lib/deload-cycle.js` | 60 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 427 | `performanceTrend` | `frontend/src/lib/deload-cycle.js` | 197 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 428 | `formTrend` | `frontend/src/lib/deload-cycle.js` | 229 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 429 | `TEXT_SIZES` | `frontend/src/lib/display-prefs.js` | 18 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 430 | `textScaleFor` | `frontend/src/lib/display-prefs.js` | 44 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 431 | `DEFAULT_M_STEP` | `frontend/src/lib/distance.js` | 85 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 432 | `meaningFactor` | `frontend/src/lib/dumbbells.js` | 101 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 433 | `entryAs` | `frontend/src/lib/dumbbells.js` | 121 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 434 | `ownedDown` | `frontend/src/lib/dumbbells.js` | 410 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 435 | `EDGE_PX` | `frontend/src/lib/edge-swipe-back.js` | 2 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 436 | `COMMIT_FRACTION` | `frontend/src/lib/edge-swipe-back.js` | 4 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 437 | `edgeSwipeEnabled` | `frontend/src/lib/edge-swipe-back.js` | 15 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 438 | `startsAtEdge` | `frontend/src/lib/edge-swipe-back.js` | 21 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 439 | `lockOf` | `frontend/src/lib/edge-swipe-back.js` | 32 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 440 | `releaseOf` | `frontend/src/lib/edge-swipe-back.js` | 39 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 441 | `backTarget` | `frontend/src/lib/edge-swipe-back.js` | 49 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 442 | `editionOf` | `frontend/src/lib/edition.js` | 16 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 443 | `EDITION` | `frontend/src/lib/edition.js` | 18 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 444 | `CREEP_SESSIONS` | `frontend/src/lib/effort-creep.js` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 445 | `CREEP_DROP` | `frontend/src/lib/effort-creep.js` | 31 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 446 | `CREEP_END` | `frontend/src/lib/effort-creep.js` | 32 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 447 | `effortAtLoad` | `frontend/src/lib/effort-creep.js` | 37 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 448 | `MIN_RATED` | `frontend/src/lib/effort.js` | 20 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 449 | `HARD_REPS_UNRATED` | `frontend/src/lib/effort.js` | 179 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 450 | `EFFORT_BANDS` | `frontend/src/lib/effort.js` | 202 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 451 | `benchIn` | `frontend/src/lib/equipment.js` | 75 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 452 | `kitAvailable` | `frontend/src/lib/equipment.js` | 144 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 453 | `storedEntry` | `frontend/src/lib/ex-unit.js` | 125 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 454 | `entryProgress` | `frontend/src/lib/exercise-chips.js` | 13 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 455 | `GUIDE_LEVELS` | `frontend/src/lib/exercise-guide.js` | 6 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 456 | `problems` | `frontend/src/lib/exercise-guide.js` | 32 | 2 | 0 | yes | no | 1 | fork | T2-helper |
| 457 | `HISTORY_SESSIONS` | `frontend/src/lib/exercise-history.js` | 24 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 458 | `mergedInto` | `frontend/src/lib/exercise-merge.js` | 43 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 459 | `COMPOUND_LIFT_BATCH_1` | `frontend/src/lib/exercise-muscle-batch-1.js` | 9 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 460 | `OLYMPIC_LIFT_METADATA` | `frontend/src/lib/exercise-muscle-batch-1.js` | 10 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 461 | `USER_EXERCISE_MUSCLE_OVERRIDES` | `frontend/src/lib/exercise-muscle-batch-1.js` | 59 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 462 | `PICTURE_BASE` | `frontend/src/lib/exercise-pictures.js` | 9 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 463 | `DEMO_BASE` | `frontend/src/lib/exercise-pictures.js` | 10 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 464 | `picturesFor` | `frontend/src/lib/exercise-pictures.js` | 51 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 465 | `SUBSTITUTE_FAMILIES` | `frontend/src/lib/exercise-substitutes.js` | 5 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 466 | `normalizeStr` | `frontend/src/lib/exercises.js` | 331 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 467 | `exifDateOf` | `frontend/src/lib/exif-date.js` | 35 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 468 | `isLevel` | `frontend/src/lib/experience.js` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 469 | `levelModules` | `frontend/src/lib/experience.js` | 36 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 470 | `STEP_UP` | `frontend/src/lib/experience.js` | 60 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 471 | `WORKOUT_COLUMNS` | `frontend/src/lib/export-csv.js` | 28 | 5 | 0 | yes | no | 0 | fork | T2-helper |
| 472 | `csvField` | `frontend/src/lib/export-csv.js` | 37 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 473 | `workoutRows` | `frontend/src/lib/export-csv.js` | 96 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 474 | `ACTIVITY_COLUMNS` | `frontend/src/lib/export-csv.js` | 204 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 475 | `activityRows` | `frontend/src/lib/export-csv.js` | 218 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 476 | `FAV_LIFTS_MAX` | `frontend/src/lib/fav-lifts.js` | 12 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 477 | `holdTrendOf` | `frontend/src/lib/finish-compare.js` | 25 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 478 | `trendOf` | `frontend/src/lib/finish-compare.js` | 37 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 479 | `isWeightPr` | `frontend/src/lib/finish-workout.js` | 112 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 480 | `fitTime` | `frontend/src/lib/fit-export.js` | 27 | 5 | 0 | yes | no | 0 | fork | T2-helper |
| 481 | `fitCrc` | `frontend/src/lib/fit-export.js` | 33 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 482 | `encodeFit` | `frontend/src/lib/fit-export.js` | 65 | 6 | 0 | yes | no | 0 | fork | T2-helper |
| 483 | `MSG` | `frontend/src/lib/fit-export.js` | 133 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 484 | `SPORT` | `frontend/src/lib/fit-export.js` | 134 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 485 | `SUB_SPORT` | `frontend/src/lib/fit-export.js` | 135 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 486 | `CATEGORY` | `frontend/src/lib/fit-export.js` | 142 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 487 | `fitCategory` | `frontend/src/lib/fit-export.js` | 190 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 488 | `cardioSport` | `frontend/src/lib/fit-export.js` | 198 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 489 | `workoutFitMessages` | `frontend/src/lib/fit-export.js` | 303 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 490 | `fitSport` | `frontend/src/lib/fit-health.js` | 51 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 491 | `MIN_GROUP` | `frontend/src/lib/form-insights.js` | 26 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 492 | `MIN_TOTAL` | `frontend/src/lib/form-insights.js` | 27 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 493 | `gearTotals` | `frontend/src/lib/gear-totals.js` | 24 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 494 | `GLYPHS` | `frontend/src/lib/glyphs.js` | 24 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 495 | `INV_KEYS` | `frontend/src/lib/gym-inventory.js` | 42 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 496 | `gymView` | `frontend/src/lib/gym-inventory.js` | 205 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 497 | `matchesContext` | `frontend/src/lib/gym-split.js` | 76 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 498 | `csvTable` | `frontend/src/lib/health-csv.js` | 76 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 499 | `guessMapping` | `frontend/src/lib/health-csv.js` | 83 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 500 | `headerKey` | `frontend/src/lib/health-csv.js` | 120 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 501 | `RECORD_KINDS` | `frontend/src/lib/health-records.js` | 31 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 502 | `cleanSamples` | `frontend/src/lib/heart-rate.js` | 104 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 503 | `hrFromSamples` | `frontend/src/lib/heart-rate.js` | 121 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 504 | `lastLoggedShape` | `frontend/src/lib/history.js` | 267 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 505 | `seedBands` | `frontend/src/lib/history.js` | 722 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 506 | `moveSupersetUnit` | `frontend/src/lib/history.js` | 1113 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 507 | `CASED_NAME_LANGS` | `frontend/src/lib/i18n-core.js` | 262 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 508 | `liftosaurMatchName` | `frontend/src/lib/import-apps.js` | 68 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 509 | `liftoscriptDay` | `frontend/src/lib/import-apps.js` | 262 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 510 | `LIFTOFF` | `frontend/src/lib/import-apps.js` | 387 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 511 | `detectSource` | `frontend/src/lib/import-csv.js` | 155 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 512 | `matchHevyTitle` | `frontend/src/lib/import-csv.js` | 434 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 513 | `parseWorkoutCSV` | `frontend/src/lib/import-csv.js` | 642 | 14 | 0 | yes | no | 0 | fork | T2-helper |
| 514 | `parseBodyweight` | `frontend/src/lib/import-csv.js` | 1058 | 5 | 0 | yes | no | 0 | fork | T2-helper |
| 515 | `isFitBytes` | `frontend/src/lib/import-fit.js` | 22 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 516 | `fitExerciseName` | `frontend/src/lib/import-fit.js` | 31 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 517 | `readFitFile` | `frontend/src/lib/import-fit.js` | 72 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 518 | `fetchHevyPages` | `frontend/src/lib/import-hevy.js` | 56 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 519 | `matchHevyTemplate` | `frontend/src/lib/import-hevy.js` | 126 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 520 | `localWhen` | `frontend/src/lib/import-hevy.js` | 147 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 521 | `parseHevyWorkouts` | `frontend/src/lib/import-hevy.js` | 252 | 5 | 0 | yes | no | 0 | same | T2-helper |
| 522 | `parseHevyRoutines` | `frontend/src/lib/import-hevy.js` | 406 | 4 | 0 | yes | no | 0 | same | T2-helper |
| 523 | `parseHevyBodyweight` | `frontend/src/lib/import-hevy.js` | 528 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 524 | `CARDS` | `frontend/src/lib/integrations.js` | 12 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 525 | `INTERVAL_BUILTIN` | `frontend/src/lib/interval-pool.js` | 12 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 526 | `intervalKind` | `frontend/src/lib/interval-pool.js` | 29 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 527 | `gymNoteKey` | `frontend/src/lib/journal.js` | 191 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 528 | `readGymNoteKey` | `frontend/src/lib/journal.js` | 192 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 529 | `LADDERS` | `frontend/src/lib/ladders.js` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 530 | `ownLadders` | `frontend/src/lib/ladders.js` | 40 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 531 | `ladderOf` | `frontend/src/lib/ladders.js` | 57 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 532 | `LEFTOVER_DAYS` | `frontend/src/lib/leftovers.js` | 15 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 533 | `leftoversOf` | `frontend/src/lib/leftovers.js` | 31 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 534 | `POINTS` | `frontend/src/lib/levels.js` | 21 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 535 | `levelStart` | `frontend/src/lib/levels.js` | 28 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 536 | `pointsOf` | `frontend/src/lib/levels.js` | 49 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 537 | `libraryBase` | `frontend/src/lib/library-link.js` | 26 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 538 | `cardioWeeks` | `frontend/src/lib/lifetime.js` | 50 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 539 | `LAYOUT_VERSION` | `frontend/src/lib/live-layout.js` | 19 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 540 | `SURFACES` | `frontend/src/lib/live-layout.js` | 20 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 541 | `TILE_KEYS` | `frontend/src/lib/live-layout.js` | 60 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 542 | `ACTION_KEYS` | `frontend/src/lib/live-layout.js` | 80 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 543 | `presetLayout` | `frontend/src/lib/live-layout.js` | 209 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 544 | `fitSurface` | `frontend/src/lib/live-layout.js` | 240 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 545 | `FEELS` | `frontend/src/lib/load-finder.js` | 16 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 546 | `MAX_TRIES` | `frontend/src/lib/load-finder.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 547 | `nextUp` | `frontend/src/lib/load-finder.js` | 45 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 548 | `nextDown` | `frontend/src/lib/load-finder.js` | 61 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 549 | `buildLogTextSession` | `frontend/src/lib/log-text-sessions.js` | 48 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 550 | `finishLogTextSession` | `frontend/src/lib/log-text-sessions.js` | 74 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 551 | `DEFAULT_LOOK` | `frontend/src/lib/look.js` | 7 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 552 | `kindsForEquipment` | `frontend/src/lib/machine-kinds.js` | 95 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 553 | `builtinUnit` | `frontend/src/lib/measurements.js` | 35 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 554 | `DEFAULT_MEASUREMENT_KEYS` | `frontend/src/lib/measurements.js` | 45 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 555 | `probeVideo` | `frontend/src/lib/media-ingest.js` | 179 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 556 | `MEDIA_CACHE` | `frontend/src/lib/media-prefetch.js` | 25 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 557 | `PREFETCH_DELAY_MS` | `frontend/src/lib/media-prefetch.js` | 27 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 558 | `planMediaUrls` | `frontend/src/lib/media-prefetch.js` | 34 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 559 | `installedApp` | `frontend/src/lib/media-prefetch.js` | 65 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 560 | `prefetchMedia` | `frontend/src/lib/media-prefetch.js` | 85 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 561 | `referencedHashes` | `frontend/src/lib/media-refs.js` | 171 | 9 | 0 | yes | no | 1 | same | T2-helper |
| 562 | `bytes` | `frontend/src/lib/media-samples.test-util.js` | 7 | 3 | 0 | yes | no | 0 | same | T2-helper |
| 563 | `latin1` | `frontend/src/lib/media-samples.test-util.js` | 14 | 3 | 0 | yes | no | 0 | same | T2-helper |
| 564 | `fill` | `frontend/src/lib/media-samples.test-util.js` | 19 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 565 | `gce` | `frontend/src/lib/media-samples.test-util.js` | 44 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 566 | `frame` | `frontend/src/lib/media-samples.test-util.js` | 45 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 567 | `appExt` | `frontend/src/lib/media-samples.test-util.js` | 46 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 568 | `box` | `frontend/src/lib/media-samples.test-util.js` | 57 | 6 | 0 | yes | no | 1 | same | T2-helper |
| 569 | `ftyp` | `frontend/src/lib/media-samples.test-util.js` | 62 | 4 | 0 | yes | no | 1 | same | T2-helper |
| 570 | `mvhd` | `frontend/src/lib/media-samples.test-util.js` | 63 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 571 | `mp4` | `frontend/src/lib/media-samples.test-util.js` | 94 | 7 | 0 | yes | no | 1 | same | T2-helper |
| 572 | `memoryBackend` | `frontend/src/lib/media-store.js` | 32 | 15 | 0 | yes | no | 0 | fork | T2-helper |
| 573 | `_setMediaStore` | `frontend/src/lib/media-store.js` | 268 | 8 | 0 | yes | no | 0 | fork | T2-helper |
| 574 | `createMediaSync` | `frontend/src/lib/media-sync.js` | 53 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 575 | `MODULE_IDS` | `frontend/src/lib/modules.js` | 55 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 576 | `MODULE` | `frontend/src/lib/modules.js` | 56 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 577 | `moduleStates` | `frontend/src/lib/modules.js` | 86 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 578 | `prevMonth` | `frontend/src/lib/month-story.js` | 41 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 579 | `storyMonths` | `frontend/src/lib/month-story.js` | 47 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 580 | `funLine` | `frontend/src/lib/month-story.js` | 166 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 581 | `motionModeOf` | `frontend/src/lib/motion-records.js` | 45 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 582 | `motionValuesOf` | `frontend/src/lib/motion-records.js` | 54 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 583 | `parseCssColor` | `frontend/src/lib/muscle-3d.js` | 29 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 584 | `GENERIC` | `frontend/src/lib/muscles.js` | 42 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 585 | `writeErrorCode` | `frontend/src/lib/nfc.js` | 18 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 586 | `numberSeparators` | `frontend/src/lib/number-input.js` | 15 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 587 | `decimalSeparator` | `frontend/src/lib/number-input.js` | 32 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 588 | `foodEntryProblem` | `frontend/src/lib/nutrition-diary.js` | 34 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 589 | `readFood` | `frontend/src/lib/nutrition-diary.js` | 58 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 590 | `PER_SET_MAX` | `frontend/src/lib/per-set.js` | 13 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 591 | `readPeriodGoal` | `frontend/src/lib/period-goals.js` | 57 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 592 | `dateFromName` | `frontend/src/lib/photo-date.js` | 23 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 593 | `dateFromModified` | `frontend/src/lib/photo-date.js` | 29 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 594 | `photoDateFrom` | `frontend/src/lib/photo-date.js` | 35 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 595 | `planPrintHTML` | `frontend/src/lib/plan-share.js` | 784 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 596 | `starterPlanFor` | `frontend/src/lib/planner.js` | 93 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 597 | `inputFor` | `frontend/src/lib/planner.js` | 138 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 598 | `todayLines` | `frontend/src/lib/planner.js` | 170 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 599 | `shortfallOf` | `frontend/src/lib/planner.js` | 185 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 600 | `servedBy` | `frontend/src/lib/planner.js` | 204 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 601 | `GUIDED_POOL` | `frontend/src/lib/planner.js` | 217 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 602 | `PLATE_SIZES` | `frontend/src/lib/plates.js` | 20 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 603 | `loadKindOf` | `frontend/src/lib/plates.js` | 128 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 604 | `plateStack` | `frontend/src/lib/plates.js` | 151 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 605 | `FRAME_MS` | `frontend/src/lib/pose-session.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 606 | `kneeFrame` | `frontend/src/lib/pose-session.js` | 25 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 607 | `LOGO_SVG` | `frontend/src/lib/print-doc.js` | 47 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 608 | `pageNumberContent` | `frontend/src/lib/print-doc.js` | 54 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 609 | `paperFor` | `frontend/src/lib/print-doc.js` | 168 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 610 | `PRINT_PICTURE_MAX_PX` | `frontend/src/lib/print-pictures.js` | 23 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 611 | `PLACEHOLDER_PICTURE` | `frontend/src/lib/print-pictures.js` | 37 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 612 | `printedExerciseIds` | `frontend/src/lib/print-pictures.js` | 45 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 613 | `printPictureSource` | `frontend/src/lib/print-pictures.js` | 59 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 614 | `PRINT_PICTURES_KEY` | `frontend/src/lib/print-pictures.js` | 168 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 615 | `IMPORT_MAX_SEQUENCE` | `frontend/src/lib/programmes.js` | 74 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 616 | `deloadFactorOf` | `frontend/src/lib/progression.js` | 88 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 617 | `epley1RM` | `frontend/src/lib/progression.js` | 94 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 618 | `deloadTarget1RM` | `frontend/src/lib/progression.js` | 101 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 619 | `roundToStep` | `frontend/src/lib/progression.js` | 145 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 620 | `addStep` | `frontend/src/lib/progression.js` | 159 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 621 | `selectDeloadCandidate` | `frontend/src/lib/progression.js` | 196 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 622 | `readSession` | `frontend/src/lib/progression.js` | 313 | 14 | 0 | yes | no | 0 | fork | T2-helper |
| 623 | `tripleSetsOf` | `frontend/src/lib/progression.js` | 454 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 624 | `dupDayIndex` | `frontend/src/lib/progression.js` | 601 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 625 | `recentEstimatedMax` | `frontend/src/lib/progression.js` | 609 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 626 | `WAVE_WEEKS` | `frontend/src/lib/progression.js` | 626 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 627 | `WAVE_DELOAD` | `frontend/src/lib/progression.js` | 631 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 628 | `DENSITY_STEP` | `frontend/src/lib/progression.js` | 665 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 629 | `densityRestOf` | `frontend/src/lib/progression.js` | 667 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 630 | `queueDone` | `frontend/src/lib/queue.js` | 97 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 631 | `drawRecapCard` | `frontend/src/lib/recap-card.js` | 13 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 632 | `recapPeriod` | `frontend/src/lib/recap.js` | 25 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 633 | `HINT_NEGLECT_DAYS` | `frontend/src/lib/recovery-hint.js` | 27 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 634 | `lastWorked` | `frontend/src/lib/recovery-hint.js` | 52 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 635 | `hintDay` | `frontend/src/lib/recovery-hint.js` | 124 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 636 | `readRecovery` | `frontend/src/lib/recovery-sessions.js` | 28 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 637 | `FATIGUE_SETS_PER_UNIT` | `frontend/src/lib/recovery.js` | 13 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 638 | `CARDIO_MINUTES_PER_SET` | `frontend/src/lib/recovery.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 639 | `FATIGUE_MAX_SETS_PER_SESSION` | `frontend/src/lib/recovery.js` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 640 | `FATIGUE_CHRONIC_WINDOW_MS` | `frontend/src/lib/recovery.js` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 641 | `FATIGUE_RIR_FLOOR_WEIGHT` | `frontend/src/lib/recovery.js` | 33 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 642 | `FATIGUE_RATIO_MIN` | `frontend/src/lib/recovery.js` | 36 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 643 | `FATIGUE_RATIO_MAX` | `frontend/src/lib/recovery.js` | 37 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 644 | `FATIGUE_NOVICE_WEEKLY_SETS` | `frontend/src/lib/recovery.js` | 41 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 645 | `BODYWEIGHT_REF_LOAD` | `frontend/src/lib/recovery.js` | 45 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 646 | `rirWeightFor` | `frontend/src/lib/recovery.js` | 230 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 647 | `estimateSetRir` | `frontend/src/lib/recovery.js` | 249 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 648 | `fatiguedMuscles` | `frontend/src/lib/recovery.js` | 565 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 649 | `detrainedMuscles` | `frontend/src/lib/recovery.js` | 581 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 650 | `BW_MAX_GAP_DAYS` | `frontend/src/lib/relative-strength.js` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 651 | `effectiveLoad` | `frontend/src/lib/relative-strength.js` | 49 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 652 | `barChartSVG` | `frontend/src/lib/report-print.js` | 71 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 653 | `lineChartSVG` | `frontend/src/lib/report-print.js` | 101 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 654 | `workoutPrintHTML` | `frontend/src/lib/report-print.js` | 301 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 655 | `reportPrintHTML` | `frontend/src/lib/report-print.js` | 487 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 656 | `totalsOf` | `frontend/src/lib/report.js` | 67 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 657 | `bucketsOf` | `frontend/src/lib/report.js` | 95 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 658 | `calendarOf` | `frontend/src/lib/report.js` | 114 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 659 | `topLiftsOf` | `frontend/src/lib/report.js` | 138 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 660 | `prsOf` | `frontend/src/lib/report.js` | 163 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 661 | `isArchive` | `frontend/src/lib/routine-folders.js` | 43 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 662 | `indexUrl` | `frontend/src/lib/routine-library.js` | 14 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 663 | `communityEntries` | `frontend/src/lib/routine-library.js` | 23 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 664 | `LINK_FMT` | `frontend/src/lib/routine-link.js` | 24 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 665 | `MAX_LINK` | `frontend/src/lib/routine-link.js` | 27 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 666 | `toBase64Url` | `frontend/src/lib/routine-link.js` | 37 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 667 | `fromBase64Url` | `frontend/src/lib/routine-link.js` | 43 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 668 | `routineLinkBundle` | `frontend/src/lib/routine-link.js` | 104 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 669 | `encodePayload` | `frontend/src/lib/routine-link.js` | 126 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 670 | `linkFor` | `frontend/src/lib/routine-link.js` | 159 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 671 | `importedRoutineName` | `frontend/src/lib/routine-link.js` | 244 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 672 | `lastVariant` | `frontend/src/lib/routine-variants.js` | 65 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 673 | `weekdaysOf` | `frontend/src/lib/routine-write.js` | 26 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 674 | `previewRule` | `frontend/src/lib/rule-preview.js` | 26 | 4 | 0 | yes | no | 0 | fork | T2-helper |
| 675 | `previewText` | `frontend/src/lib/rule-preview.js` | 78 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 676 | `decodeImageData` | `frontend/src/lib/scan-web.js` | 39 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 677 | `GLIDE_CHECK_MS` | `frontend/src/lib/scroll-top.js` | 23 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 678 | `cancelGlideCheck` | `frontend/src/lib/scroll-top.js` | 28 | 2 | 0 | yes | no | 0 | same | T2-helper |
| 679 | `themeOn` | `frontend/src/lib/seasonal.js` | 77 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 680 | `capOf` | `frontend/src/lib/session-builder.js` | 79 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 681 | `targetMuscles` | `frontend/src/lib/session-builder.js` | 82 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 682 | `programmePlan` | `frontend/src/lib/session-start.js` | 261 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 683 | `checkTarget` | `frontend/src/lib/session-targets.js` | 61 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 684 | `RECORD_KINDS` | `frontend/src/lib/set-records.js` | 33 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 685 | `repsRecordAt` | `frontend/src/lib/set-records.js` | 103 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 686 | `recordKindsOf` | `frontend/src/lib/set-records.js` | 118 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 687 | `setTrend` | `frontend/src/lib/set-trend.js` | 43 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 688 | `SET_VIDEO_MAX` | `frontend/src/lib/set-videos.js` | 30 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 689 | `PHONE_VIDEO_SEC` | `frontend/src/lib/set-videos.js` | 36 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 690 | `createSha256` | `frontend/src/lib/sha256.js` | 23 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 691 | `SHARE_ELEMENTS` | `frontend/src/lib/share-card.js` | 37 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 692 | `MAX_LIFTS` | `frontend/src/lib/share-card.js` | 38 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 693 | `workoutHr` | `frontend/src/lib/share-card.js` | 49 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 694 | `bestSetLabel` | `frontend/src/lib/share-card.js` | 71 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 695 | `photoRect` | `frontend/src/lib/share-card.js` | 142 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 696 | `joinLines` | `frontend/src/lib/share-card.js` | 545 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 697 | `LIBRARY_CONSENT` | `frontend/src/lib/shared-api.js` | 46 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 698 | `TRAINER_CONSENT` | `frontend/src/lib/sharing-api.js` | 44 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 699 | `LEAD_MODES` | `frontend/src/lib/sharing-scopes.js` | 43 | 1 | 0 | yes | no | 1 | same | T2-helper |
| 700 | `projectPx` | `frontend/src/lib/sheet-dismiss.js` | 12 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 701 | `MIN_PULL` | `frontend/src/lib/sheet-dismiss.js` | 15 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 702 | `muscleOverlap` | `frontend/src/lib/similar-exercises.js` | 54 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 703 | `NUTRITION_KEY` | `frontend/src/lib/sister-nutrition.js` | 25 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 704 | `TOKEN_KEY` | `frontend/src/lib/sister-nutrition.js` | 27 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 705 | `cleanDay` | `frontend/src/lib/sister-nutrition.js` | 67 | 2 | 0 | yes | no | 1 | fork | T2-helper |
| 706 | `cleanFasting` | `frontend/src/lib/sister-nutrition.js` | 88 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 707 | `cleanSummary` | `frontend/src/lib/sister-nutrition.js` | 102 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 708 | `LinkError` | `frontend/src/lib/sister-nutrition.js` | 207 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 709 | `RATE` | `frontend/src/lib/sound-ingest.js` | 17 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 710 | `MAX_SEC` | `frontend/src/lib/sound-ingest.js` | 18 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 711 | `PEAK` | `frontend/src/lib/sound-ingest.js` | 20 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 712 | `audibleRange` | `frontend/src/lib/sound-ingest.js` | 26 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 713 | `shapeSound` | `frontend/src/lib/sound-ingest.js` | 36 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 714 | `encodeWav` | `frontend/src/lib/sound-ingest.js` | 51 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 715 | `playUserTone` | `frontend/src/lib/sound.js` | 168 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 716 | `speechRateOf` | `frontend/src/lib/speech.js` | 4 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 717 | `speechLang` | `frontend/src/lib/speech.js` | 36 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 718 | `isSqlite` | `frontend/src/lib/sqlite-read.js` | 14 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 719 | `fitRoutines` | `frontend/src/lib/starter.js` | 97 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 720 | `FLAME_DEFAULT` | `frontend/src/lib/streak-icons.js` | 19 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 721 | `FREEZE_DEFAULT` | `frontend/src/lib/streak-icons.js` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 722 | `FLAME_CHOICES` | `frontend/src/lib/streak-icons.js` | 23 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 723 | `FREEZE_CHOICES` | `frontend/src/lib/streak-icons.js` | 39 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 724 | `contrast` | `frontend/src/lib/streak-icons.js` | 96 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 725 | `tintsFor` | `frontend/src/lib/streak-icons.js` | 134 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 726 | `sampleEmojiColor` | `frontend/src/lib/streak-icons.js` | 168 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 727 | `dominantColor` | `frontend/src/lib/streak-icons.js` | 190 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 728 | `primaryMuscleOf` | `frontend/src/lib/strength-exercises.js` | 61 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 729 | `strengthExerciseRows` | `frontend/src/lib/strength-exercises.js` | 129 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 730 | `ageCoefficient` | `frontend/src/lib/strength-level.js` | 60 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 731 | `thresholdsFor` | `frontend/src/lib/strength-level.js` | 84 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 732 | `levelAt` | `frontend/src/lib/strength-level.js` | 92 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 733 | `loadForReps` | `frontend/src/lib/structuralBalance.js` | 89 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 734 | `loadAtReps` | `frontend/src/lib/structuralBalance.js` | 98 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 735 | `resolveCurrent` | `frontend/src/lib/structuralBalance.js` | 122 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 736 | `resolveCurrentReps` | `frontend/src/lib/structuralBalance.js` | 169 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 737 | `targetFor` | `frontend/src/lib/structuralBalance.js` | 183 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 738 | `overrideIdOf` | `frontend/src/lib/structuralBalance.js` | 200 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 739 | `ratioFor` | `frontend/src/lib/structuralBalance.js` | 226 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 740 | `classify` | `frontend/src/lib/structuralBalance.js` | 247 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 741 | `restHash139` | `frontend/src/lib/sync-legacy.js` | 37 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 742 | `legacyBase` | `frontend/src/lib/sync-legacy.js` | 48 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 743 | `STAMPED_MAPS` | `frontend/src/lib/sync-merge.js` | 101 | 17 | 0 | yes | no | 1 | fork | T2-helper |
| 744 | `newerOf` | `frontend/src/lib/sync-merge.js` | 104 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 745 | `unionById` | `frontend/src/lib/sync-merge.js` | 110 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 746 | `mergeBodyweight` | `frontend/src/lib/sync-merge.js` | 186 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 747 | `COACH_CAPS` | `frontend/src/lib/sync-merge.js` | 260 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 748 | `mergeCoach` | `frontend/src/lib/sync-merge.js` | 291 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 749 | `mergeStampedMap` | `frontend/src/lib/sync-merge.js` | 477 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 750 | `RESET_ID_MAX` | `frontend/src/lib/sync-merge.js` | 513 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 751 | `sinceReset` | `frontend/src/lib/sync-merge.js` | 545 | 4 | 0 | yes | no | 0 | fork | T2-helper |
| 752 | `adoptWeighIns` | `frontend/src/lib/sync-merge.js` | 666 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 753 | `stampDeletions` | `frontend/src/lib/sync-merge.js` | 714 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 754 | `mergeDeletions` | `frontend/src/lib/sync-merge.js` | 778 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 755 | `OPTIONAL_COLLECTIONS` | `frontend/src/lib/sync-merge.js` | 826 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 756 | `mergeOptionalEntries` | `frontend/src/lib/sync-merge.js` | 889 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 757 | `mergeOptionalCollections` | `frontend/src/lib/sync-merge.js` | 919 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 758 | `stampOptionalCollections` | `frontend/src/lib/sync-merge.js` | 957 | 4 | 0 | yes | no | 1 | fork | T2-helper |
| 759 | `orderMoved` | `frontend/src/lib/sync-merge.js` | 1004 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 760 | `mergeEdits` | `frontend/src/lib/sync-merge.js` | 1059 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 761 | `stampRoutines` | `frontend/src/lib/sync-merge.js` | 1520 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 762 | `stampCustomEx` | `frontend/src/lib/sync-merge.js` | 1539 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 763 | `stampEntries` | `frontend/src/lib/sync-merge.js` | 1550 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 764 | `X_SEC` | `frontend/src/lib/tempo.js` | 22 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 765 | `OFFER_SETTLE_MS` | `frontend/src/lib/tour-offer.js` | 16 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 766 | `OFFER_QUIET_MS` | `frontend/src/lib/tour-offer.js` | 18 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 767 | `offerDue` | `frontend/src/lib/tour-offer.js` | 25 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 768 | `offerBlocked` | `frontend/src/lib/tour-offer.js` | 46 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 769 | `watchTourOffer` | `frontend/src/lib/tour-offer.js` | 68 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 770 | `FLOWS` | `frontend/src/lib/tour.js` | 166 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 771 | `tourRunning` | `frontend/src/lib/tour.js` | 300 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 772 | `isTrackText` | `frontend/src/lib/track-files.js` | 48 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 773 | `attentionOf` | `frontend/src/lib/trainer-api.js` | 62 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 774 | `changeText` | `frontend/src/lib/trainer-api.js` | 102 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 775 | `TRAINER_PUSH` | `frontend/src/lib/trainer-notices.js` | 6 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 776 | `canUnzip` | `frontend/src/lib/unzip.js` | 13 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 777 | `entryStream` | `frontend/src/lib/unzip.js` | 81 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 778 | `EDGE` | `frontend/src/lib/use-swipe-row.js` | 27 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 779 | `REVEAL` | `frontend/src/lib/use-swipe-row.js` | 30 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 780 | `OPEN_MIN` | `frontend/src/lib/use-swipe-row.js` | 31 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 781 | `BAND` | `frontend/src/lib/use-swipe-row.js` | 39 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 782 | `inEdgeZone` | `frontend/src/lib/use-swipe-row.js` | 46 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 783 | `axisOf` | `frontend/src/lib/use-swipe-row.js` | 49 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 784 | `shapeOffset` | `frontend/src/lib/use-swipe-row.js` | 56 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 785 | `armedFor` | `frontend/src/lib/use-swipe-row.js` | 65 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 786 | `commitFor` | `frontend/src/lib/use-swipe-row.js` | 75 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 787 | `velocityOf` | `frontend/src/lib/use-swipe-row.js` | 92 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 788 | `closeOpenRow` | `frontend/src/lib/use-swipe-row.js` | 111 | 3 | 0 | yes | no | 0 | same | T2-helper |
| 789 | `MAX_BITRATE` | `frontend/src/lib/video-shrink.js` | 19 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 790 | `MIN_BITRATE` | `frontend/src/lib/video-shrink.js` | 20 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 791 | `recorderType` | `frontend/src/lib/video-shrink.js` | 28 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 792 | `scaledSize` | `frontend/src/lib/video-shrink.js` | 45 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 793 | `bitrateFor` | `frontend/src/lib/video-shrink.js` | 53 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 794 | `viewportDisplacement` | `frontend/src/lib/viewport-guard.js` | 22 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 795 | `realign` | `frontend/src/lib/viewport-guard.js` | 37 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 796 | `realignPinned` | `frontend/src/lib/viewport-guard.js` | 65 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 797 | `isIosSafari` | `frontend/src/lib/viewport-zoom.js` | 16 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 798 | `VITALS_KEEP_DAYS` | `frontend/src/lib/vitals.js` | 22 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 799 | `unionOf` | `frontend/src/lib/vitals.js` | 36 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 800 | `minus` | `frontend/src/lib/vitals.js` | 47 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 801 | `PACKS` | `frontend/src/lib/voice-styles.js` | 44 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 802 | `rungRows` | `frontend/src/lib/warmup-ramp.js` | 139 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 803 | `CONFIG_KEY` | `frontend/src/lib/webdav.js` | 23 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 804 | `INDEX_NAME` | `frontend/src/lib/webdav.js` | 25 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 805 | `KEEP` | `frontend/src/lib/webdav.js` | 26 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 806 | `DUE_MS` | `frontend/src/lib/webdav.js` | 30 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 807 | `basicAuth` | `frontend/src/lib/webdav.js` | 104 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 808 | `backupName` | `frontend/src/lib/webdav.js` | 112 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 809 | `cleanIndex` | `frontend/src/lib/webdav.js` | 119 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 810 | `nextIndex` | `frontend/src/lib/webdav.js` | 132 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 811 | `plannedSetTarget` | `frontend/src/lib/weekly-sets.js` | 8 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 812 | `dayOf` | `frontend/src/lib/weigh-ins.js` | 47 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 813 | `dailyValue` | `frontend/src/lib/weigh-ins.js` | 106 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 814 | `UNUSUAL_WINDOW_DAYS` | `frontend/src/lib/weigh-insights.js` | 22 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 815 | `UNUSUAL_MIN_SAMPLES` | `frontend/src/lib/weigh-insights.js` | 23 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 816 | `UNUSUAL_Z` | `frontend/src/lib/weigh-insights.js` | 24 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 817 | `PATTERN_MIN_PER_DAY` | `frontend/src/lib/weigh-insights.js` | 79 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 818 | `firstWins` | `frontend/src/lib/wins.js` | 32 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 819 | `MAX_RECORDS` | `frontend/src/lib/workout-card.js` | 26 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 820 | `layoutWorkoutCard` | `frontend/src/lib/workout-card.js` | 131 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 821 | `retimeWorkout` | `frontend/src/lib/workout-date.js` | 40 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 822 | `setType` | `frontend/src/lib/workout-model.js` | 47 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 823 | `extraVolumeOf` | `frontend/src/lib/workout-model.js` | 100 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 824 | `fmtCount` | `frontend/src/lib/wrapped-cards.js` | 22 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 825 | `tileRows` | `frontend/src/lib/wrapped-cards.js` | 330 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 826 | `NOW_KEY` | `frontend/src/lib/wrapped.js` | 56 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 827 | `seasonYear` | `frontend/src/lib/wrapped.js` | 69 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 828 | `NOTIFY_HOUR` | `frontend/src/lib/wrapped.js` | 105 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 829 | `longestStreak` | `frontend/src/lib/wrapped.js` | 276 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 830 | `biggestPr` | `frontend/src/lib/wrapped.js` | 296 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 831 | `bodyChange` | `frontend/src/lib/wrapped.js` | 335 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 832 | `ZipError` | `frontend/src/lib/zip.js` | 16 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 833 | `crc32` | `frontend/src/lib/zip.js` | 33 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 834 | `MAX_ENTRIES` | `frontend/src/lib/zip.js` | 48 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 835 | `MAX_TOTAL` | `frontend/src/lib/zip.js` | 49 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 836 | `DOOR_LIST` | `frontend/src/seasonal/advent-doors.js` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 837 | `SPECIAL` | `frontend/src/seasonal/advent-doors.js` | 46 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 838 | `addDeviceDataMessage` | `frontend/src/sheets.jsx` | 188 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 839 | `addDeviceSetupMessage` | `frontend/src/sheets.jsx` | 203 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 840 | `loadStarterPlan` | `frontend/src/sheets.jsx` | 316 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 841 | `detailTags` | `frontend/src/sheets.jsx` | 1666 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 842 | `workoutDateSheet` | `frontend/src/sheets.jsx` | 4146 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 843 | `workoutDurationSheet` | `frontend/src/sheets.jsx` | 4182 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 844 | `saveWorkoutEdits` | `frontend/src/sheets.jsx` | 5792 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 845 | `setsLine` | `frontend/src/sheets.jsx` | 5860 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 846 | `holdsLine` | `frontend/src/sheets.jsx` | 5871 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 847 | `draftOf` | `frontend/src/store/useStore.js` | 305 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 848 | `freshState` | `frontend/src/store/useStore.js` | 343 | 5 | 0 | yes | no | 0 | fork | T2-helper |
| 849 | `restartedState` | `frontend/src/store/useStore.js` | 362 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 850 | `restoredStateFor` | `frontend/src/store/useStore.js` | 394 | 6 | 0 | yes | no | 0 | fork | T2-helper |
| 851 | `bindAuto` | `frontend/src/store/useUI.js` | 24 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 852 | `nextBeatMs` | `frontend/src/store/useUI.js` | 135 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 853 | `REST_KEY` | `frontend/src/store/useUI.js` | 706 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 854 | `restoreRest` | `frontend/src/store/useUI.js` | 724 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 855 | `WORK_KEY` | `frontend/src/store/useUI.js` | 752 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 856 | `restoreWork` | `frontend/src/store/useUI.js` | 761 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 857 | `ensureWebStorage` | `frontend/src/test-setup.js` | 21 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 858 | `refuseNetwork` | `frontend/src/test-setup.js` | 42 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 859 | `moveGymCard` | `frontend/src/views/CheckIn.jsx` | 21 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 860 | `openAddCard` | `frontend/src/views/CheckIn.jsx` | 151 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 861 | `openEditCard` | `frontend/src/views/CheckIn.jsx` | 156 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 862 | `wordFor` | `frontend/src/views/cloud/Account.jsx` | 39 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 863 | `historyRows` | `frontend/src/views/History.jsx` | 20 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 864 | `sentences` | `frontend/src/views/Login.jsx` | 75 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 865 | `measurementLogSheet` | `frontend/src/views/Measurements.jsx` | 146 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 866 | `manageMeasurementsSheet` | `frontend/src/views/Measurements.jsx` | 260 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 867 | `connectionNotes` | `frontend/src/views/Modules.jsx` | 44 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 868 | `forgetQuizDraft` | `frontend/src/views/Onboarding.jsx` | 99 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 869 | `PLAN_VIEW_KEY` | `frontend/src/views/Plan.jsx` | 49 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 870 | `deleteRoutineWithUndo` | `frontend/src/views/Plan.jsx` | 59 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 871 | `takeOutOfLoop` | `frontend/src/views/Plan.jsx` | 84 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 872 | `progressPhotosOf` | `frontend/src/views/ProgressPhotos.jsx` | 59 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 873 | `openProgressCompare` | `frontend/src/views/ProgressPhotos.jsx` | 158 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 874 | `ROUTINE_LONG_PRESS_MS` | `frontend/src/views/RoutineEdit.jsx` | 39 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 875 | `ROUTINE_DRAG_SLOP` | `frontend/src/views/RoutineEdit.jsx` | 40 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 876 | `reorderRoutineUnit` | `frontend/src/views/RoutineEdit.jsx` | 45 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 877 | `removeRoutineExercise` | `frontend/src/views/RoutineEdit.jsx` | 348 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 878 | `PAGE_IDS` | `frontend/src/views/settings-pages.js` | 40 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 879 | `onRoot` | `frontend/src/views/settings-pages.js` | 60 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 880 | `SEARCH` | `frontend/src/views/settings-pages.js` | 108 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 881 | `monthSummary` | `frontend/src/views/Stats.jsx` | 83 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 882 | `deleteActiveSet` | `frontend/src/views/Workout.jsx` | 1290 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 883 | `undoDeleteSet` | `frontend/src/views/Workout.jsx` | 1322 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 884 | `copyActiveSet` | `frontend/src/views/Workout.jsx` | 1340 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 885 | `removeActiveExercise` | `frontend/src/views/Workout.jsx` | 1355 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 886 | `HINT_QUIET_MS` | `frontend/src/views/Workout.jsx` | 3014 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 887 | `apiBase` | `mcp/src/api-client.js` | 28 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 888 | `personNow` | `mcp/src/assistant-tools.js` | 44 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 889 | `logBodyweightTool` | `mcp/src/assistant-tools.js` | 72 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 890 | `createProgrammeTool` | `mcp/src/assistant-tools.js` | 163 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 891 | `getTrainingSummaryTool` | `mcp/src/assistant-tools.js` | 252 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 892 | `draftPlan` | `mcp/src/plan-tools.js` | 42 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 893 | `createRoutineTool` | `mcp/src/routine-tools.js` | 89 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 894 | `ALL_TOOLS` | `mcp/src/server.js` | 14 | 2 | 0 | yes | no | 0 | fork | T2-helper |
| 895 | `TOOL_NEEDS` | `mcp/src/server.js` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 896 | `toolAllowed` | `mcp/src/server.js` | 43 | 3 | 0 | yes | no | 0 | fork | T2-helper |
| 897 | `listRoutines` | `mcp/src/tools.js` | 134 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 898 | `logWorkout` | `mcp/src/write-tools.js` | 126 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 899 | `drawingsFor` | `scripts/media/make-pack-manifests.mjs` | 35 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 900 | `packManifest` | `scripts/media/make-pack-manifests.mjs` | 45 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 901 | `buildPacks` | `scripts/media/make-pack-manifests.mjs` | 56 | 1 | 0 | yes | no | 0 | same | T2-helper |
| 902 | `parseArgs` | `scripts/routines/build.mjs` | 17 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 903 | `navFrom` | `scripts/routines/build.mjs` | 32 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 904 | `weeklyVolume` | `scripts/routines/lib.mjs` | 166 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 905 | `focusOf` | `scripts/routines/lib.mjs` | 192 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 906 | `linkBundle` | `scripts/routines/lib.mjs` | 473 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 907 | `toBase64Url` | `scripts/routines/lib.mjs` | 480 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 908 | `encodePayload` | `scripts/routines/lib.mjs` | 482 | 3 | 0 | yes | no | 1 | fork | T2-helper |
| 909 | `MAX_LINK` | `scripts/routines/lib.mjs` | 484 | 1 | 0 | yes | no | 1 | fork | T2-helper |
| 910 | `Limiter` | `scripts/routines/service/server.mjs` | 49 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 911 | `moderationText` | `scripts/routines/service/server.mjs` | 153 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 912 | `keyboard` | `scripts/routines/service/server.mjs` | 181 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 913 | `envTag` | `scripts/routines/service/server.mjs` | 182 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 914 | `planFromRequest` | `scripts/routines/service/server.mjs` | 243 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 915 | `routineFromRequest` | `scripts/routines/service/server.mjs` | 255 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 916 | `createApp` | `scripts/routines/service/server.mjs` | 277 | 1 | 0 | yes | no | 0 | fork | T2-helper |
| 917 | `GoalSheet` | `frontend/src/components/CardioWeek.jsx` | 72 | 1 | 0 | yes | yes | 0 | same | T3-component |
| 918 | `DeleteAccountSheet` | `frontend/src/components/DeleteAccount.jsx` | 35 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 919 | `GearSheet` | `frontend/src/components/Gear.jsx` | 111 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 920 | `IntervalComposer` | `frontend/src/components/IntervalComposer.jsx` | 19 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 921 | `LoadFinder` | `frontend/src/components/LoadFinder.jsx` | 23 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 922 | `OidcSheet` | `frontend/src/components/OidcAccount.jsx` | 48 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 923 | `PasskeysSheet` | `frontend/src/components/Passkeys.jsx` | 88 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 924 | `DeviceLinkSheet` | `frontend/src/components/Passkeys.jsx` | 209 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 925 | `DeviceLinkRedeemSheet` | `frontend/src/components/Passkeys.jsx` | 267 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 926 | `PasswordSignInSheet` | `frontend/src/components/PasswordAuth.jsx` | 90 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 927 | `PasswordSheet` | `frontend/src/components/PasswordAuth.jsx` | 348 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 928 | `EmailSheet` | `frontend/src/components/PasswordAuth.jsx` | 444 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 929 | `PeriodGoalSheet` | `frontend/src/components/PeriodGoals.jsx` | 100 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 930 | `SessionMuscles` | `frontend/src/components/SessionMuscles.jsx` | 45 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 931 | `FormVideoPlayer` | `frontend/src/components/SetVideo.jsx` | 127 | 1 | 0 | yes | yes | 0 | same | T3-component |
| 932 | `CompareVideos` | `frontend/src/components/SetVideo.jsx` | 270 | 1 | 0 | yes | yes | 0 | same | T3-component |
| 933 | `StreakHowTo` | `frontend/src/components/StreakCalendar.jsx` | 68 | 1 | 0 | yes | yes | 0 | same | T3-component |
| 934 | `StreakIconPicker` | `frontend/src/components/StreakIconPicker.jsx` | 39 | 1 | 0 | yes | yes | 0 | same | T3-component |
| 935 | `StreakRuleSheet` | `frontend/src/components/StreakRule.jsx` | 28 | 1 | 0 | yes | yes | 0 | same | T3-component |
| 936 | `WorkoutSettings` | `frontend/src/components/WorkoutSettingsSheet.jsx` | 19 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 937 | `ActivityPreview` | `frontend/src/views/Addons.jsx` | 113 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 938 | `PhotoView` | `frontend/src/views/ProgressPhotos.jsx` | 96 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 939 | `AddPhotosSheet` | `frontend/src/views/ProgressPhotos.jsx` | 188 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 940 | `RestSoundSheet` | `frontend/src/views/Settings.jsx` | 1375 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 941 | `ExerciseTimeCard` | `frontend/src/views/Stats.jsx` | 537 | 1 | 0 | yes | yes | 0 | fork | T3-component |
| 942 | `TimeOfDayCard` | `frontend/src/views/Stats.jsx` | 565 | 1 | 0 | yes | yes | 0 | fork | T3-component |

### A2. Per-file roll-up

| File | Candidates | T1 dead | T2 helper | T3 component | Upstream-identical | Cross-module test importers | Re-exported elsewhere |
|---|---|---|---|---|---|---|---|
| `frontend/src/lib/sync-merge.js` | 21 | 0 | 21 | 0 | no | 7 | 10 |
| `frontend/src/lib/media-samples.test-util.js` | 19 | 9 | 10 | 0 | no | 25 | 7 |
| `frontend/src/lib/live-layout.js` | 17 | 11 | 6 | 0 | no | 0 | 0 |
| `frontend/src/lib/progression.js` | 14 | 0 | 14 | 0 | no | 2 | 0 |
| `frontend/src/lib/recovery.js` | 13 | 0 | 13 | 0 | no | 1 | 0 |
| `api/sync-stamps.js` | 11 | 0 | 11 | 0 | no | 38 | 10 |
| `frontend/src/lib/use-swipe-row.js` | 11 | 0 | 11 | 0 | no | 3 | 0 |
| `frontend/src/lib/fit-export.js` | 10 | 0 | 10 | 0 | no | 0 | 0 |
| `frontend/src/sheets.jsx` | 10 | 1 | 9 | 0 | no | 0 | 0 |
| `frontend/src/lib/accent.js` | 9 | 0 | 9 | 0 | no | 1 | 1 |
| `frontend/src/lib/coach-demo.js` | 9 | 8 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/coach.js` | 9 | 1 | 8 | 0 | no | 0 | 2 |
| `frontend/src/lib/webdav.js` | 9 | 1 | 8 | 0 | no | 0 | 0 |
| `api/oauth.js` | 8 | 1 | 7 | 0 | no | 8 | 0 |
| `frontend/src/lib/anim-quality.js` | 8 | 4 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/challenges.js` | 8 | 1 | 7 | 0 | no | 0 | 0 |
| `frontend/src/lib/cloud/entitlement.js` | 8 | 2 | 6 | 0 | no | 0 | 0 |
| `frontend/src/lib/routine-link.js` | 8 | 0 | 8 | 0 | no | 3 | 3 |
| `frontend/src/lib/streak-icons.js` | 8 | 0 | 8 | 0 | no | 0 | 1 |
| `frontend/src/lib/structuralBalance.js` | 8 | 0 | 8 | 0 | no | 0 | 0 |
| `frontend/src/lib/edge-swipe-back.js` | 7 | 0 | 7 | 0 | no | 0 | 0 |
| `frontend/src/lib/import-hevy.js` | 7 | 1 | 6 | 0 | no | 0 | 0 |
| `frontend/src/lib/planner.js` | 7 | 1 | 6 | 0 | no | 0 | 0 |
| `frontend/src/lib/sound-ingest.js` | 7 | 1 | 6 | 0 | no | 0 | 0 |
| `frontend/src/lib/video-shrink.js` | 7 | 2 | 5 | 0 | no | 0 | 0 |
| `frontend/src/lib/wrapped.js` | 7 | 1 | 6 | 0 | no | 1 | 0 |
| `scripts/routines/service/server.mjs` | 7 | 0 | 7 | 0 | no | 7 | 0 |
| `api/library/metadata.js` | 6 | 0 | 6 | 0 | no | 6 | 0 |
| `frontend/src/components/mannequin/poses.js` | 6 | 3 | 3 | 0 | no | 1 | 0 |
| `frontend/src/lib/backup-media.js` | 6 | 3 | 3 | 0 | no | 6 | 0 |
| `frontend/src/lib/media-prefetch.js` | 6 | 1 | 5 | 0 | no | 0 | 0 |
| `frontend/src/lib/share-card.js` | 6 | 0 | 6 | 0 | no | 0 | 0 |
| `frontend/src/lib/sister-nutrition.js` | 6 | 0 | 6 | 0 | no | 3 | 1 |
| `frontend/src/store/useUI.js` | 6 | 0 | 6 | 0 | no | 0 | 0 |
| `frontend/src/views/ProgressPhotos.jsx` | 6 | 2 | 2 | 2 | no | 0 | 0 |
| `frontend/src/views/Workout.jsx` | 6 | 1 | 5 | 0 | no | 0 | 0 |
| `scripts/routines/lib.mjs` | 6 | 0 | 6 | 0 | no | 4 | 4 |
| `api/coach/core/payload.js` | 5 | 0 | 5 | 0 | no | 5 | 0 |
| `frontend/src/lib/bidi.js` | 5 | 0 | 5 | 0 | no | 3 | 0 |
| `frontend/src/lib/body-derived.js` | 5 | 0 | 5 | 0 | no | 0 | 0 |
| `frontend/src/lib/checkin-reminder.js` | 5 | 2 | 3 | 0 | no | 1 | 2 |
| `frontend/src/lib/export-csv.js` | 5 | 0 | 5 | 0 | no | 0 | 0 |
| `frontend/src/lib/print-pictures.js` | 5 | 0 | 5 | 0 | no | 1 | 0 |
| `frontend/src/lib/report.js` | 5 | 0 | 5 | 0 | no | 0 | 0 |
| `frontend/src/lib/routine-library.js` | 5 | 3 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/tour-offer.js` | 5 | 0 | 5 | 0 | no | 0 | 0 |
| `frontend/src/lib/unzip.js` | 5 | 3 | 2 | 0 | no | 0 | 0 |
| `api/media.js` | 4 | 0 | 4 | 0 | no | 12 | 1 |
| `frontend/scripts/check-bundle-budget.mjs` | 4 | 0 | 4 | 0 | no | 1 | 1 |
| `frontend/src/components/PasswordAuth.jsx` | 4 | 0 | 1 | 3 | no | 0 | 0 |
| `frontend/src/lib/avatar.js` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/cloud/server-link.js` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/dumbbells.js` | 4 | 1 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/effort-creep.js` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/exercise-guide.js` | 4 | 2 | 2 | 0 | no | 1 | 1 |
| `frontend/src/lib/exercise-pictures.js` | 4 | 1 | 3 | 0 | no | 6 | 0 |
| `frontend/src/lib/experience.js` | 4 | 1 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/health-csv.js` | 4 | 1 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/history.js` | 4 | 1 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/import-csv.js` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/ladders.js` | 4 | 1 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/load-finder.js` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/modules.js` | 4 | 1 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/report-print.js` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/vitals.js` | 4 | 1 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/weigh-insights.js` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `frontend/src/lib/zip.js` | 4 | 0 | 4 | 0 | no | 0 | 1 |
| `frontend/src/seasonal/advent-doors.js` | 4 | 2 | 2 | 0 | no | 0 | 0 |
| `frontend/src/store/useStore.js` | 4 | 0 | 4 | 0 | no | 8 | 0 |
| `frontend/src/views/RoutineEdit.jsx` | 4 | 0 | 4 | 0 | no | 0 | 0 |
| `mcp/src/assistant-tools.js` | 4 | 0 | 4 | 0 | no | 5 | 0 |
| `api/coach/core/context.js` | 3 | 0 | 3 | 0 | no | 3 | 1 |
| `api/coach/core/library.js` | 3 | 0 | 3 | 0 | no | 5 | 1 |
| `api/coach/core/routine-library.js` | 3 | 0 | 3 | 0 | no | 4 | 1 |
| `api/coach/core/streak.js` | 3 | 0 | 3 | 0 | no | 3 | 2 |
| `api/device-link.js` | 3 | 0 | 3 | 0 | no | 5 | 0 |
| `api/inbox.js` | 3 | 0 | 3 | 0 | no | 3 | 0 |
| `api/integrations/providers/webhook.js` | 3 | 0 | 3 | 0 | no | 3 | 2 |
| `api/sources/nutrition.js` | 3 | 0 | 3 | 0 | no | 4 | 1 |
| `api/supabase-jwt.js` | 3 | 1 | 2 | 0 | no | 3 | 0 |
| `frontend/scripts/check-bundle-syntax.mjs` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/scripts/fit-exercise-names.mjs` | 3 | 0 | 3 | 0 | no | 3 | 0 |
| `frontend/src/components/Passkeys.jsx` | 3 | 0 | 0 | 3 | no | 0 | 0 |
| `frontend/src/components/ShareWorkout.jsx` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/components/ui.jsx` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/__fixtures__/contracts/merge-cases.mjs` | 3 | 3 | 0 | 0 | no | 6 | 0 |
| `frontend/src/lib/activities.js` | 3 | 2 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/advent.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/apple-health.js` | 3 | 2 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/audit.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/back.js` | 3 | 1 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/bands.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/bar.js` | 3 | 1 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/barcode.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/circuit.js` | 3 | 1 | 2 | 0 | no | 2 | 0 |
| `frontend/src/lib/connect-resume.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/day-photos.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/default-lang.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/deload-cycle.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/display-prefs.js` | 3 | 1 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/edition.js` | 3 | 1 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/effort.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/exercise-muscle-batch-1.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/import-apps.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/import-fit.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/levels.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/month-story.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/muscles.js` | 3 | 2 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/nutrition-diary.js` | 3 | 1 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/photo-date.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/plates.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/print-doc.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/recovery-hint.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/recovery-sessions.js` | 3 | 2 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/set-records.js` | 3 | 0 | 3 | 0 | no | 0 | 1 |
| `frontend/src/lib/sound.js` | 3 | 2 | 1 | 0 | no | 1 | 0 |
| `frontend/src/lib/strength-level.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/tour.js` | 3 | 1 | 2 | 0 | no | 1 | 0 |
| `frontend/src/lib/viewport-guard.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/lib/workout-card.js` | 3 | 1 | 2 | 0 | no | 0 | 1 |
| `frontend/src/views/CheckIn.jsx` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/views/Plan.jsx` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/views/settings-pages.js` | 3 | 0 | 3 | 0 | no | 0 | 0 |
| `frontend/src/views/Stats.jsx` | 3 | 0 | 1 | 2 | no | 0 | 0 |
| `mcp/src/server.js` | 3 | 0 | 3 | 0 | no | 6 | 0 |
| `scripts/media/make-pack-manifests.mjs` | 3 | 0 | 3 | 0 | no | 3 | 0 |
| `api/addons/food.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/checkin-reminder.js` | 2 | 0 | 2 | 0 | no | 3 | 2 |
| `api/coach/core/adapters/gemini.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/coach/core/glyphs.js` | 2 | 0 | 2 | 0 | no | 2 | 1 |
| `api/coach/core/plan-generator.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/coach/core/schemas.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/consent.js` | 2 | 1 | 1 | 0 | no | 2 | 0 |
| `api/food-lookup.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/integrations/calendar.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/integrations/providers/nutritrace.js` | 2 | 0 | 2 | 0 | no | 2 | 2 |
| `api/oidc/jwt.js` | 2 | 0 | 2 | 0 | no | 2 | 1 |
| `api/push-messages.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/scripts/data-manifest.mjs` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `api/trainers/projections.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `frontend/src/components/ChatInput.jsx` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/components/DateField.test-util.js` | 2 | 0 | 2 | 0 | no | 8 | 0 |
| `frontend/src/components/DeleteAccount.jsx` | 2 | 0 | 1 | 1 | no | 0 | 0 |
| `frontend/src/components/DurationWheel.jsx` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/components/Gear.jsx` | 2 | 0 | 1 | 1 | no | 0 | 0 |
| `frontend/src/components/Media.jsx` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/components/OidcAccount.jsx` | 2 | 0 | 1 | 1 | no | 0 | 0 |
| `frontend/src/components/RoutineShare.jsx` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/ScanCode.jsx` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/SetVideo.jsx` | 2 | 0 | 0 | 2 | no | 0 | 0 |
| `frontend/src/components/SwipeCards.jsx` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/anniversaries.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/auto-holds.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/body-focus.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/body-photo.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/bodyweight.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/calculators.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/cloud/link-watch.js` | 2 | 2 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/coach-consent.js` | 2 | 2 | 0 | 0 | no | 2 | 0 |
| `frontend/src/lib/consistency-grade.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/daily-form.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/equipment.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/finish-compare.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/fit-health.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/form-insights.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/gadgetbridge.js` | 2 | 2 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/glyphs.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/gym-inventory.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/health-connect.js` | 2 | 2 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/heart-rate.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/interval-pool.js` | 2 | 0 | 2 | 0 | no | 1 | 0 |
| `frontend/src/lib/journal.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/leftovers.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/lifetime.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/log-text-sessions.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/measurements.js` | 2 | 0 | 2 | 0 | no | 1 | 0 |
| `frontend/src/lib/media-ingest.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/media-store.js` | 2 | 0 | 2 | 0 | no | 14 | 0 |
| `frontend/src/lib/motion-records.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/muscle-3d.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/nfc.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/number-input.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/nutrition/ont-import.js` | 2 | 2 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/openrouter-signin.js` | 2 | 2 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/pose-session.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/relative-strength.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/rule-preview.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/scroll-top.js` | 2 | 0 | 2 | 0 | no | 2 | 0 |
| `frontend/src/lib/session-builder.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/set-videos.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/sharing-api.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/sheet-dismiss.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/speech.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/sqlite-read.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/streak-explain.js` | 2 | 2 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/strength-exercises.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/sync-legacy.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/track-files.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/trainer-api.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/trainer-notices.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/viewport-zoom.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/voice-styles.js` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/weigh-ins.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/workout-model.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/lib/wrapped-cards.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/test-setup.js` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/views/cloud/Account.jsx` | 2 | 1 | 1 | 0 | no | 0 | 0 |
| `frontend/src/views/Measurements.jsx` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `frontend/src/views/stats-pick.test-util.js` | 2 | 2 | 0 | 0 | no | 0 | 0 |
| `mcp/src/write-tools.js` | 2 | 1 | 1 | 0 | no | 3 | 0 |
| `scripts/de-name-rules.mjs` | 2 | 2 | 0 | 0 | no | 2 | 0 |
| `scripts/routines/build.mjs` | 2 | 0 | 2 | 0 | no | 0 | 0 |
| `api/budgets.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/coach/core/adapters/openai.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/coach/core/coach-draft.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/coach/core/due.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/coach/core/openrouter-oauth.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/coach/core/pipeline.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/coach/core/prompt.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/coach/core/validate.js` | 1 | 0 | 1 | 0 | no | 1 | 1 |
| `api/coach/jobs.js` | 1 | 0 | 1 | 0 | no | 1 | 1 |
| `api/integrations/crypto.js` | 1 | 1 | 0 | 0 | no | 1 | 1 |
| `api/integrations/store.js` | 1 | 0 | 1 | 0 | no | 2 | 1 |
| `api/library/store.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/nudge.js` | 1 | 0 | 1 | 0 | no | 2 | 1 |
| `api/oidc/accounts.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/origin.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/passkeys-store.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/tokens.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `api/trainers/scopes.js` | 1 | 0 | 1 | 0 | no | 1 | 1 |
| `api/wrapped.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `frontend/scripts/vite-no-mediapipe-telemetry.mjs` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/AskCoach.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/BodyFocus.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/CardioWeek.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/components/IntervalComposer.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/components/LibraryLink.jsx` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/components/LoadFinder.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/components/mannequin/scene.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/components/Nfc.jsx` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/components/PeriodGoals.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/components/PhotoCamera.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/RestTimer.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/SessionMuscles.jsx` | 1 | 0 | 0 | 1 | no | 1 | 0 |
| `frontend/src/components/StartSheets.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/StreakCalendar.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/components/StreakIconPicker.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/components/StreakRule.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/components/SyncBanner.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/TabBar.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/Term.jsx` | 1 | 1 | 0 | 0 | no | 1 | 0 |
| `frontend/src/components/Tour.jsx` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/components/WeightRate.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/components/WorkoutMedia.jsx` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `frontend/src/components/WorkoutSettingsSheet.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/lib/__fixtures__/build-zip.js` | 1 | 1 | 0 | 0 | no | 2 | 0 |
| `frontend/src/lib/account-badge.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/active-energy.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/activity-inbox.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/anatomy-runtime.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/api.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/body-geometry.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/boot.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/brand.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/card-draw.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/cardio-goals.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/checkin-typed.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/cloud/account-watch.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/cloud/auth.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/cloud/pending-reset.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `frontend/src/lib/cloud/profile.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/coach-adapt.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/coach-insights.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/compare-image.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/counted-log.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/day-sessions.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/demoSeed.js` | 1 | 1 | 0 | 0 | no | 4 | 0 |
| `frontend/src/lib/distance.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/ex-unit.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/exercise-chips.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/exercise-history.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/exercise-merge.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/exercise-substitutes.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/exercises.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/exif-date.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/fav-lifts.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/finish-workout.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/format.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/gear-totals.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `frontend/src/lib/gym-split.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/health-records.js` | 1 | 0 | 1 | 0 | no | 0 | 1 |
| `frontend/src/lib/i18n-core.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `frontend/src/lib/integrations.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/legacy-activity-preview.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/library-link.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/look.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/machine-kinds.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/media-owed.js` | 1 | 1 | 0 | 0 | no | 2 | 0 |
| `frontend/src/lib/media-refs.js` | 1 | 0 | 1 | 0 | no | 2 | 1 |
| `frontend/src/lib/media-sync.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/menu-items.js` | 1 | 1 | 0 | 0 | no | 2 | 0 |
| `frontend/src/lib/nudge.js` | 1 | 1 | 0 | 0 | no | 1 | 1 |
| `frontend/src/lib/nutrition/hydration.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/onerm.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/per-set.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/period-goals.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/plan-share.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/programmes.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/queue.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/recap-card.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/recap.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/routine-folders.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/routine-variants.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/routine-write.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/scan-web.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/seasonal.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `frontend/src/lib/session-start.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/session-targets.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/set-trend.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/sha256.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/shared-api.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/sharing-scopes.js` | 1 | 0 | 1 | 0 | no | 0 | 1 |
| `frontend/src/lib/similar-exercises.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/starter.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/tempo.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/user-sounds-files.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/user-sounds.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/lib/warmup-ramp.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/weekly-sets.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/wins.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/workout-date.js` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/lib/workout-options.test-util.js` | 1 | 1 | 0 | 0 | no | 4 | 0 |
| `frontend/src/lib/workout-pause.js` | 1 | 1 | 0 | 0 | no | 0 | 0 |
| `frontend/src/views/Addons.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `frontend/src/views/History.jsx` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `frontend/src/views/Login.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/views/Modules.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/views/Onboarding.jsx` | 1 | 0 | 1 | 0 | no | 0 | 0 |
| `frontend/src/views/Settings.jsx` | 1 | 0 | 0 | 1 | no | 0 | 0 |
| `mcp/src/api-client.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `mcp/src/plan-tools.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `mcp/src/routine-tools.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
| `mcp/src/state.js` | 1 | 1 | 0 | 0 | no | 6 | 0 |
| `mcp/src/tools.js` | 1 | 0 | 1 | 0 | no | 1 | 0 |
