# Design: replacement lineage for cross-tab and cross-device merges

Design only. No implementation is authorised by this document; it exists so the architecture can be
evaluated before any code changes. It addresses
[A-1 and A-2](DEFECT-CROSS-TAB-REPLACEMENT.md).

## 1. What the code does today

| Step | Where | Behaviour |
|---|---|---|
| A replacement is filed | `frontend/src/lib/backfill.js:73-84` (`completeBackfill`) | The replaced workout is filtered out by id and the new record is inserted in date order. **No lineage is recorded.** |
| The removal is stamped | `frontend/src/store/useStore.js` (`stampDeletions`, on every `update`) | `S.deleted.workouts[<workoutKey>] = at`, where `workoutKey` is the workout's id or, without one, its day and start (`sync-merge.js:147`). |
| Copies merge | `frontend/src/lib/sync-merge.js:1136` | `unionById` over both workout lists, then per-field last-stamp merging. |
| Removals are applied | `frontend/src/lib/sync-merge.js:796-812` (`applyDeletions`) | An entry is dropped when `at > 0 && at >= time(x)`, where `time` is the workout's own `_ts`/`end`/`start` (`sync-merge.js:500`). An edit stamped **after** the removal keeps the entry. |

Two consequences follow directly, and they are the two defects:

- Nothing ties a new record to the record it replaced, so two writers can both claim one original
  and the union keeps both (**A-1**).
- The "edited after the removal wins" rule is right for a deletion and wrong for a re-log, so an
  edit to the replaced record on another writer resurrects it (**A-2**).

## 2. Requirements the design must satisfy

1. **Stable logical workout identity** — two writers must be able to refer to the same original
   without relying on content similarity. The app deliberately avoids similarity heuristics, so
   identity must be an explicit reference.
2. **Explicit replacement lineage** — a record must say what it replaced.
3. **Deterministic, order-independent merging** — the result must not depend on which copy is merged
   into which, nor on arrival order.
4. **No resurrection** — a replaced workout must not come back because someone edited it later.
5. **Concurrent edits preserved** — an edit to the replaced record must not be silently discarded;
   it must stay recoverable.
6. **Idempotent synchronisation and retries** — merging the same pair twice must not change the
   result, and a retried write must not duplicate anything.
7. **Offline and stale clients** — a client offline for a week must still merge correctly.
8. **Backward compatibility** — existing stored workouts have no lineage and must keep working.
9. **Bounded state** — anything new must respect the existing caps (`DELETED_MAX = 5000`).

## 3. Options

### Option 1 — a `replaces` marker with a deterministic winner (recommended)

`completeBackfill` writes `w.replaces = replaceId` (the id it filtered out) and stamps the record.

At merge time:

- Build a lineage map from every kept record that carries `replaces`.
- For each replaced target `T`, collect its claimants. Keep exactly one winner by a **total order**:
  highest `_ts` first, then the lexicographically greatest `id` as a tie-break. The order is total,
  so the winner is the same whichever copy is merged into which.
- Every losing claimant is dropped from the merged workout list **and** stamped in
  `S.deleted.workouts`, so a later sync from a device that still holds it does not bring it back.
- The replaced target `T` itself is dropped regardless of its own edit stamp — this is what closes
  A-2 — and its removal stamp stays.
- **Recoverability:** when a loser or the resurrected target carries materially different data from
  the winner, the merge records a bounded entry in a new `S.replaceConflicts` map,
  `{ [targetId]: [{ id, _ts, d, name, sets, volume }] }`, capped like `DELETED_MAX`. Nothing is
  silently deleted: the losing data stays inspectable, and an explicit reconciliation surface can
  offer "keep the other version" or "merge the sets".

Why this fits: identity is explicit (an id, never a heuristic); the winner is a pure function of the
inputs, so the merge is order-independent and idempotent; legacy records carry no `replaces` and are
untouched; and the deletion map already exists and is already merged, so loser suppression reuses
machinery that is proven.

Cost: one new optional field on a workout, one new merge step, one new bounded map, and a
reconciliation surface.

### Option 2 — supersede chains (`supersedes: [ids]`)

Each record may name several predecessors, and the merge keeps only terminal nodes of each chain.
More general: it handles a replacement of a replacement without extra work.

Cost: chains can be cyclic or forked in ways that need their own rules, and the terminal-node
computation is harder to keep idempotent and bounded. It is a superset of Option 1 and can be
adopted later if a real case needs it; nothing in the two defects requires it today.

### Option 3 — logical identity from day and start time

Treat the day and start time as the identity of a session and collapse anything that matches.

Rejected. The app already uses that pair only as a fallback key for records without an id
(`sync-merge.js:147`), and two genuinely different sessions can share a day and a start. This is a
similarity heuristic, which the project decided against after two rounds of inference produced four
review findings.

### Option 4 — last-write-wins on the whole workout

Rejected by the owner's constraint: no indiscriminate last-write-wins, and no silent deletion.

## 4. Recommendation

**Option 1.** It is the smallest change that satisfies every requirement, it reuses the existing
deletion map for suppression, and it keeps the losing data recoverable instead of deleting it.

## 5. What must be decided before implementation

These are product-policy questions, not engineering details:

1. **What counts as "materially different"?** The threshold that decides whether a conflict record
   is written at all — for example any difference in sets, weights, reps, duration or note, or a
   difference above some size.
2. **What the reconciliation surface offers.** "Keep this version", "keep the other", "merge the
   sets", or only a read-only record the person can act on manually.
3. **How long a conflict record lives**, and what happens at the cap (drop oldest, as `DELETED_MAX`
   does, or refuse to write a new one).
4. **Whether a replacement of a replacement inherits the lineage** (Option 2) now or later.

## 6. Test matrix required before any merge

| Case | Expectation |
|---|---|
| Concurrent replacement (A-1) | Exactly one replacement survives; the loser is stamped and recoverable; the old record stays gone |
| Edit versus replacement (A-2) | The replacement wins; the edited old record is not resurrected and is recoverable |
| Offline synchronisation | A week-old client merging late produces the same result as a live one |
| Multiple devices | Three or more claimants resolve to one winner, order-independently |
| Repeated retries | Merging the same pair again changes nothing |
| Out-of-order synchronisation | Merging B into A and A into B give identical states |
| Legacy records | Workouts with no `replaces` are unaffected; no migration is required |
| Materially different replacements | A conflict record is written and both versions stay inspectable |
| Cap behaviour | At the cap the oldest conflict entry goes, never the newest |
