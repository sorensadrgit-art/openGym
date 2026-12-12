# P1 data integrity: a replaced workout can be duplicated across tabs and devices

**Status:** open. Design first; implementation not started.
**Severity:** P1 data integrity — nothing is lost, but one session can appear twice, which distorts
training history, volume, recovery assessment and progression decisions.
**Found:** 2026-12-11, by an independent review of `mimo/phase-b11-b07`, confirmed by reading
`frontend/src/lib/sync-merge.js` and `frontend/src/store/useStore.js`.
**Branch:** `mimo/cross-tab-replacement-lineage`. Kept separate from #247 and #248.
**Issue tracker:** GitHub issues are disabled on this repository, so this file is the issue record.

## A-1 — two writers replacing the same workout leave two workouts for one session

**Where:** `frontend/src/lib/sync-merge.js:1136` (`out.workouts = unionById(n.workouts, o.workouts, workoutKey)`)
with `applyDeletions` at `frontend/src/lib/sync-merge.js:796-812`.

**Trigger**

1. Tab A logs a past workout that replaces `w-old` (Log all → Replace).
2. Tab B, holding a stale copy, replaces the same `w-old`.
3. The two copies merge through `joinSaved`/`joinTabs` → `mergeStates`
   (`frontend/src/store/useStore.js:656-683`), or through device sync.

**Observed:** the merged history holds **both** replacements (`["w-new-1","w-new-2"]`). `w-old` is
correctly gone from both copies — the store stamps the removal — but nothing collapses the two
claimants of the same original.

**Expected:** one replacement survives; the other is dropped or merged into it, and stays
recoverable when the two carry materially different data.

## A-2 — an edit to the replaced workout on another writer resurrects it

**Where:** `frontend/src/lib/sync-merge.js:806` (`const drop = at > 0 && at >= time(x)`) with
`workoutTime` at `frontend/src/lib/sync-merge.js:500`.

**Trigger**

1. Tab A replaces `w-old`; the removal is stamped at T.
2. Tab B edits `w-old` afterwards (`w-old._ts > T`) — for example correcting a set weight on a phone
   after the re-log landed on a desktop.
3. The copies merge.

**Observed:** the merged history holds `["w-old","w-new"]`: the session is duplicated and the old
copy shows as a separate workout.

**Note:** this is the documented deletion model applied to a case it was not written for. The model
says "an edit made after the removal … keeps it" (`frontend/src/lib/sync-merge.js:610-611`), which is
right for a deletion the person chose and wrong for a re-log, where the removal was a side effect.

## Why the in-tab guards do not cover this

Every single-writer guard holds and was verified: `wouldWriteTwice`
(`frontend/src/lib/log-text-reconcile.js:168`), the `claimed` set in `proceed()`, `doSave`'s
re-validation of every target before the commit, and the save's idempotent retry
(`frontend/src/lib/log-text-sessions.js`). The duplication appears only when two writers act on the
same stored record and their copies are merged afterwards.

## Constraints

- No silent data deletion and no loss of recoverability.
- No indiscriminate last-write-wins.
- Where competing replacements carry materially different workout data, preserve recoverability and
  provide an explicit reconciliation mechanism when necessary.
- Backward compatibility with existing stored workouts.
- Offline and stale-client compatibility; idempotent synchronisation and retries.

## Required test matrix

Concurrent replacement; edit-versus-replacement; offline synchronisation; multiple devices; repeated
retries; out-of-order synchronisation; legacy records.

## Related

- [Design: replacement lineage](DESIGN-REPLACEMENT-LINEAGE.md)
