# Validation: the replacement-lineage decision packet against the repository

**Status:** validation only. No code change, no schema change, no migration, no issue.
**Branch:** `mimo/cross-tab-replacement-lineage` at `79b5199d`, base `main` at `e00607a7`.
**Inputs:** [the defect record](DEFECT-CROSS-TAB-REPLACEMENT.md), [the design](DESIGN-REPLACEMENT-LINEAGE.md),
[the decision packet](DECISION-PACKET-REPLACEMENT-LINEAGE.md).
**Method:** every factual claim in the packet was read against the code at that commit. Where the
packet and the code disagree, the corrected fact is recorded here with the file and line that
settles it. Nothing in the repository was changed to produce this document.

**Principles used for the recommendations** (the owner's): prevent silent data loss; preserve
independent edits where safe; detect conflicting edits explicitly; keep synchronisation
deterministic; prevent duplicate writes and event feedback loops; preserve offline functionality
and backward compatibility; never silently overwrite unsaved user input; and no irreversible
schema change before the decisions are approved.

## 1. The short answer

The packet's recommendations need the following corrections before they can be implemented. Q4 needs a durable representation of intermediate lineage edges: the active workout list alone cannot recover a removed predecessor. The options are not equivalent without that additional information.

Two things in the packet and the design are not how the code behaves today, and both matter
before anything is built:

1. The design says the replaced original is dropped "regardless of its own edit stamp" and that
   "its removal stamp stays". The existing removal model does the opposite in the case that
   matters (section 3.2). Closing A-2 needs a new, lineage-aware rule, not a stamp.
2. The conflict record the design proposes is too small to support the reconciliation surface
   the packet recommends (section 3.3). "Keep the other version" cannot be built from it.

## 2. Claims in the packet that hold

| Claim in the packet | Where it holds | Evidence |
|---|---|---|
| Example 1: after the two copies sync, the history holds both new sessions | The workout list is a union by record id, and the two replacements are two records with two fresh ids, so nothing collapses them | `frontend/src/lib/sync-merge.js:1136` (`unionById(n.workouts, o.workouts, workoutKey)`), `frontend/src/lib/sync-merge.js:147` (`workoutKey`), `frontend/src/lib/sync-merge.js:110` (`unionById`); the new record always gets a fresh id at `frontend/src/sheets.jsx:5463` and `frontend/src/lib/finish-workout.js:199` |
| Example 1: "one training day, two records" | Two records for one day, each with its own `vol`, and the history and statistics read `S.workouts` | `frontend/src/lib/history.js:962` (`workoutVolume`), written at `frontend/src/sheets.jsx:6044` and `frontend/src/lib/log-text-sessions.js:86` |
| Example 2: an edit stamped after the removal keeps the replaced record | A removal only drops an entry whose own time is not after the removal | `frontend/src/lib/sync-merge.js:806` (`const drop = at > 0 && at >= time(x)`), `frontend/src/lib/sync-merge.js:500` (`workoutTime`), `frontend/src/lib/sync-merge.js:620` (`DEL_TIME.workouts`), `frontend/src/lib/sync-merge.js:237` (`stampWorkout`) called at `frontend/src/lib/session-edit.js:155` |
| The defect record's "the store stamps the removal" | Every change through the store records the entries it removed | `frontend/src/store/useStore.js:1550` (`stampChange`) to `frontend/src/lib/sync-merge.js:1508` to `frontend/src/lib/sync-merge.js:731` |
| Q2 option B: "B's deletion is a stamped removal, which the merge already understands" | Removals are stamped and merged, the later stamp winning, an add-back winning a tie | `frontend/src/lib/sync-merge.js:714`, `frontend/src/lib/sync-merge.js:778`, `frontend/src/lib/sync-merge.js:773` |
| Q3 option A: "Like `DELETED_MAX`, the oldest goes first" | The cap is 5000 and the oldest stamps go first, applied after the two sides are merged | `frontend/src/lib/sync-merge.js:625`, `frontend/src/lib/sync-merge.js:626-633` (`capStamps`), `api/sync-stamps.js:59` for the server copy |
| Q3's own argument that a fixed period is not order-independent | The cap is a pure function of the entry set, a clock is not | `frontend/src/lib/sync-merge.js:629` sorts by stamp value, not by insertion order |
| Q4 option A: "a replacement of a replacement starts a new lineage" | A single marker names one predecessor, so two devices replacing different predecessors of one root are two records | This is what a single marker means; section 5.4 explains why the chain can still be closed |

## 3. Claims that do not match the repository

### 3.1 The design cites the wrong line range for the replacement

**Documented:** `frontend/src/lib/backfill.js:73-84` (`completeBackfill`).
**Actual:** the function starts at line 73 and ends at line 88. The line that performs the
replacement, `return insertChronological(workouts.filter(x => x.id !== replaceId), w)`, is line
88, outside the cited range.
**Evidence:** `frontend/src/lib/backfill.js:73-88`.
**What follows:** nothing about the analysis changes, but a reader who trusts the range will not
find the filter that makes the defect.

### 3.2 "The replaced target is dropped regardless of its own edit stamp, and its removal stamp stays"

**Documented:** `docs/next/DESIGN-REPLACEMENT-LINEAGE.md:54-55`, and the packet's summary that
"the replaced original cannot be resurrected by a later edit".
**Actual:** the existing removal model does exactly the opposite in the case that matters.

- The client keeps a record whose own time is after the removal (`frontend/src/lib/sync-merge.js:806`),
  which is the A-2 behaviour the design wants to close.
- The server does not drop it either. The server's `keepHeld` step turns a removal into an
  add-back when the document still holds the entry and the removal is not older than the entry's
  own edit (`api/sync-stamps.js:730-743`). In A-2 the removal is older than the edit, so the
  removal stays positive, and the record stays in the document with a live removal stamp against
  it that no longer means anything.
- The design's plan for the loser, "dropped from the merged workout list and stamped in
  `S.deleted.workouts`", would work for the loser, because the loser is not edited after the
  removal (`docs/next/DESIGN-REPLACEMENT-LINEAGE.md:52-53`). But it does nothing for the
  replaced original, which is the record A-2 is about.

**What follows:** A-2 cannot be closed by any existing rule. It needs a new rule inside
`mergeStates` that knows about lineage and drops the replaced original whatever its edit stamp
is. That rule must be applied to both sides of every merge, because the same record can arrive
from the local copy and from the server copy, and the merge has to give the same answer in both
directions. The suppression metadata must be derived from both inputs and returned with the merge. A materially different edited original must be preserved as recoverable conflict data rather than silently discarded. The stamp alone will not do it.

### 3.3 The conflict record the design proposes cannot support "keep the other version"

**Documented:** the design records a conflict as
`{ [targetId]: [{ id, _ts, d, name, sets, volume }] }` (`docs/next/DESIGN-REPLACEMENT-LINEAGE.md:58`).
**Actual:** a saved workout is
`{ id, d, start, end, routineIds, routineId, name, bw, entries, prs, note?, gym?, media?, vol, _ts, _f }`
(`frontend/src/lib/finish-workout.js:198-220`). The sets live at `entries[].sets`, not at
`sets`. The duration is `start` and `end`. The volume field is `vol`, not `volume`. The
photos and videos are `media`, merged separately (`frontend/src/lib/sync-merge.js:161`).
**What follows:** the packet's Q2 option B ("Keep this version" / "keep the other", which deletes
the loser once chosen) cannot be built from the record as designed. Either the conflict record
keeps the whole workout, or "keep the other version" is not offered. Q1's option A, which counts
media and duration among the differences, also cannot be computed from the record as designed.

### 3.4 "Backward compatibility: none affected" is true of the data and false of the code surface

**Documented:** each of Q1, Q2 and Q3 says the backward compatibility of existing records is not
affected.
**Actual:** the data is indeed untouched (existing workouts carry no lineage field and none is
needed). The code surface is not free of change:

- A new top-level map in the state has to be registered in the client's `OWN_MERGE` set
  (`frontend/src/lib/sync-merge.js:988`) and in the server's copy
  (`api/sync-stamps.js:231`), or the client merge treats it as a whole value: the newer copy's
  map wins and the older copy's map is dropped (`frontend/src/lib/sync-merge.js:1131`). The server's `keepUnknown` restores missing top-level keys only for unstamped writers (`api/sync-stamps.js:717-726`, `api/sync-stamps.js:676-686`); it cannot restore entries missing from a present stale map. A pre-lineage stamp-aware client can retain its stale map by document timestamp, then push it and erase newer conflicts. Server-side conflict reconciliation or an equivalent compatibility safeguard is mandatory. Merge conflict records and durable resolution/suppression metadata against the current server document, not by last whole-map write; validate intentional resolutions, retention and retry behavior. Do not promise old-client preservation until the regression passes.
- The state default has to carry it (`frontend/src/store/useStore.js:108`).
- The parity test (`frontend/src/lib/sync-stamps-parity.test.js`) compares the two copies of the
  rules, so any rule added on one side has to be added on the other.

**What follows:** "none affected" holds for people's data and should be read that way. The cost is
in the code, and it is small, but it is not zero.

### 3.5 The design's cap does not bound the map it proposes

**Documented:** the design caps the conflict map "like `DELETED_MAX`"
(`docs/next/DESIGN-REPLACEMENT-LINEAGE.md:56-58`), and requirement 9 asks for bounded state.
**Actual:** `DELETED_MAX` bounds one flat map of keys
(`frontend/src/lib/sync-merge.js:625-633`). The proposed shape is two levels deep, a map of
target id to a list of claimants. A cap applied per target bounds the list but not the number of
targets, so the map as shaped can grow without bound.
**What follows:** Q3 has to state the bound over the total number of entries in the map, not per
target, and the drop rule has to sort the entries rather than trim a list.

### 3.6 The packet describes the fix, not the code, and reads as if it were the code

**Documented:** the packet's opening paragraph, "What the fix does, in one paragraph".
**Actual:** no lineage is recorded anywhere today. `completeBackfill` filters the replaced
workout out of the list and inserts the new one, and writes nothing about the relationship
(`frontend/src/lib/backfill.js:73-88`). The replaced workout is then removed from the copy and
recorded in `S.deleted.workouts` as an ordinary removal
(`frontend/src/lib/sync-merge.js:731`), indistinguishable from a deletion the person chose.
**What follows:** the paragraph is a statement of intent. The defect record makes the same point
more carefully. Nothing here contradicts the design, but the packet should not be read as a
description of the current merge.

### 3.7 The claim that nothing is lost, and what is actually lost

**Documented:** "Neither loses data; both distort history, volume, recovery and progression."
**Actual:** history, the session count and the volume are distorted (section 2). The progression
weight is a best-of per exercise (`frontend/src/lib/sync-merge.js:207-212`), so a duplicated
session does not by itself change the weight the app progresses to. The claim is true for history
and volume, and needs qualifying for progression.
**What follows:** the severity of the defect still stands on the duplicated session and the
doubled volume. The wording should not promise more.

## 4. What the code does that the packet does not mention

These are facts the implementation has to live with. They are not errors in the packet, but each
one changes an answer in section 5.

1. **The only "Replace" path is the text import.** `backfill.replaceId` is set in exactly two
   places: `frontend/src/sheets.jsx:5470` (the "Log all" and text import flow) and
   `frontend/src/lib/log-text-sessions.js:65`. There is no replace from the history screen or
   the workout screen. The defect record's "Log all, then Replace" is the whole of the
   surface.

2. **A record with no id cannot be replaced at all.** The replace button passes the record's id
   (`frontend/src/sheets.jsx:5373`), and the replacement is filtered by id
   (`frontend/src/lib/backfill.js:88`). A workout logged before ids existed has no id, so
   `replaceId` is empty, `completeBackfill` returns early
   (`frontend/src/lib/backfill.js:75`) and the new session is added beside the old one, on one
   device, with no sync involved. The sync already names such a record by its day and start time
   (`frontend/src/lib/sync-merge.js:147`), so the identity exists; the replace flow just does
   not use it. Any lineage marker has to name the original the same way, or the same duplicate
   is still there for old records.

3. **A removal that a record's own later edit outruns leaves the document inconsistent.** The
   document then says "this record was removed at T" and holds the record at the same time
   (`frontend/src/lib/sync-merge.js:806`, `api/sync-stamps.js:730-743`). Any merge that has
   only an older copy of that record drops it, and any merge that has the edited copy keeps it.
   The outcome is the same whichever way the two copies are merged, so it is deterministic, but
   which of the two records a device ends up with depends on which copy it has.

4. **The merge is pure and must stay pure.** `mergeStates` contains no clock call; every
   wall-clock use in the file is in a stamp function with an explicit `now` argument
   (`frontend/src/lib/sync-merge.js:237`, `714`, `1017`, `1450`). The store supplies the clock
   (`frontend/src/store/useStore.js:1550`). A lineage step that stamped the losing record
   inside the merge with the current time would write a different document on every merge, and
   every write is a change that is pushed, and every push merges again. That is the event
   feedback loop the principles forbid. The suppression stamp has to be a pure function of the
   merged inputs.

5. **The removal stamp is written once, by the store, not by the merge.** `stampDeletions` only
   stamps entries the change actually removed (`frontend/src/lib/sync-merge.js:730-731`), and
   the merge result is written back through the store's `update`
   (`frontend/src/store/useStore.js:1532`). This is not true of every merge path: `mergeInto` calls `mergeStates` then `persist(merged, false)` (`frontend/src/store/useStore.js:816-823`); cross-tab merges also occur after stamping. A remote-only loser is absent from the pre-change local list. Derive deterministic suppression metadata from both merge inputs and return it in the merge result, rather than relying on `update` or a fresh clock.

6. **A retried push merges at most twice.** A 409 is merged and pushed again, up to two retries
   (`frontend/src/store/useStore.js:895-906`); after that the copy stays owed and the next
   pull takes it from there (`frontend/src/store/useStore.js:895-910`). A lineage rule therefore
   has to be right on the first merge, because the second and third merge of the same pair must
   change nothing.

7. **The server never merges two workout lists.** The server stores the writer's document and
   joins only the records (`deleted`, `edited`, the Coach's history), never two workout lists
   (`api/sync-stamps.js:760-803`). Every union of two workout lists happens on a client, in
   `mergeStates`. A lineage rule therefore needs a client-side rule, and a server-side rule
   only for the records, not for the union.

8. **A conflict record is not covered by the removal model.** `deleted` holds keys of removed
   entries (`frontend/src/lib/sync-merge.js:602-604`), not records kept for inspection. A
   conflict record is a new kind of thing in the state and needs its own merge rule; the
   existing removal machinery cannot carry it.

## 5. The four questions, answered

### Q1. What counts as "materially different"?

**Decision required.** The threshold at which two competing versions of one original are recorded
as a conflict rather than resolved to the winner.

**Options as the packet lists them.** A, any difference. B, any difference above a size. C, never.

**Recommended resolution: keep A, scoped to the logged content.** The packet's A is the only
option that satisfies "no silent loss", and B and C both lose the losing version's detail with
no trace, which the principles forbid. Two precisions make A implementable and keep it
deterministic:

- Compare canonical user-authored logged content, including exercises and ordered sets, the note, the session name, body weight (`SESSION_FIELDS` in `frontend/src/lib/session-edit.js:28-35`), media identity, date, start/end, gym and meaningful routine attribution. Do not discard meaningful ordering or edited session fields. Do not compare the record's identity or its derived fields. The two
  claimants of one original always differ in `id` and `_ts` by construction, and derived `vol` and `prs` must not by themselves create conflicts. Compare meaningful user-authored fields rather than identity, stamps, or derived metadata.
- Compare on a canonical form. The merge's own comparison of two entries is order-sensitive
  (`frontend/src/lib/sync-merge.js:331`), while the server already has an order-independent
  form for the same purpose (`api/sync-stamps.js:74-76`). Use the order-independent one, or
  two copies of the same content that differ only in key order are read as different.

**Exact implications of choosing A.**

- *Data.* A conflict record is written for every pair of claimants whose content differs. The
  record must hold the whole losing workout, not the summary the design lists (section 3.3),
  because the only useful actions on it are to look at it and to restore it.
- *Sync algorithm.* The comparison runs inside the merge, so it must be pure and must give the
  same answer on both sides of a merge, otherwise two devices can disagree about whether a
  conflict exists. The conflict record itself has to merge: it is a map with a list under each
  key, so it needs a rule of its own and a registration in `OWN_MERGE` on both sides
  (`frontend/src/lib/sync-merge.js:988`, `api/sync-stamps.js:231`).
- *An old app.* It cannot display or act on conflicts, and preservation is not guaranteed today (section 3.4). An older stamp-aware writer with a stale map must not erase conflicts recorded by a newer device. Require server reconciliation or an equivalent compatibility guard before rollout.
- *A legacy record.* A record with no id (`frontend/src/lib/sync-merge.js:147`) is compared by
  its content, so it takes part in the comparison like any other. The conflict has to name it by
  the same key the sync uses, its day and start time, or the loser cannot be found again.
- *Offline editing.* The comparison happens when the two copies meet, so the person who was
  offline sees the conflict at that moment, not at the moment of the edit. The edit itself is
  never refused and never silently dropped.
- *Repeated retries.* The comparison must give the same answer every time the same pair is
  merged, or a retried push would keep writing new conflict records
  (`frontend/src/store/useStore.js:895-906`).
- *A stale device.* A device that has been away for a week merges into a profile that already
  carries the conflict record. The merge has to be a union of conflict records, not a
  replacement, or the stale device would erase what the profile already knows.

### Q2. What does the reconciliation surface offer?

**Decision required.** What a person can do with a recorded conflict.

**Options as the packet lists them.** A, a read-only record. B, keep one of the two. C, merge the
sets.

**Recommended resolution: B, conditional on the conflict record holding the whole workout.**
Option B is the one that resolves the defect itself: the duplicate is what hurts, and B ends it
with an explicit choice by the person. Option A leaves the duplicate in the history until
somebody acts by hand, which is the defect continuing. Option C is a new editing surface with
its own correctness questions and is not needed now; it is also the natural answer later if two
versions differ by a set or two.

The condition matters and is not in the packet: B can only offer "keep the other version" if the
conflict record holds the whole losing workout (section 3.3). Without that, B degenerates into
A.

**Exact implications of choosing B.**

- *Data.* Choosing writes the resolution into the record, so the record needs a resolved state
  and the id of the version that was kept. The loser's data is not deleted when the conflict is
  resolved; it stays in the record until the retention rule of Q3 drops it, which is what makes
  B different from C.
- *Sync algorithm.* "Keep this version" is a removal of the other claimant and nothing else: an
  ordinary stamped removal, which the merge already understands
  (`frontend/src/lib/sync-merge.js:714`, `frontend/src/lib/sync-merge.js:778`). "Keep the
  other version" is not a removal: the loser was already stamped as removed by the merge, so
  restoring it is an add-back (`frontend/src/lib/sync-merge.js:751`) and the current winner has
  to be removed. Both stamps have to be written in the same change, or a device that sees them
  apart shows a moment with two records or with none. The resolution must go through the
  store's `update` (`frontend/src/store/useStore.js:1532`), not straight to the state, or the
  stamps are not written and the choice does not reach the other devices.
- *An old app.* An old app ignores the conflict record and keeps both records in its own copy
  until it merges with an updated one. It does not act on the resolution.
- *A legacy record.* A legacy record restored by "keep the other version" has to be restored
  under the key the sync uses for it, its day and start time, because that is the key its
  removal was stamped under.
- *Offline editing.* The surface reads the conflict record, which is in the local state, so it
  works with no connection. The choice itself is a change, so it is queued and pushed like any
  other change, and it is owed to the server until it lands.
- *Repeated retries.* The resolution must be idempotent: resolving the same conflict twice
  writes the same state, so a retried push does not remove the same record twice or restore it
  twice.
- *A stale device.* A device that still holds the loser and the winner merges into a profile
  where one of them is gone. The merge has to drop the loser whatever the stale device's own
  copy says, which is the same lineage-aware rule A-2 needs (section 3.2).

### Q3. How long does a conflict record live, and what happens at the cap?

**Decision required.** Retention and overflow behaviour.

**Options as the packet lists them.** A, keep until resolved and drop the oldest at the cap. B,
keep for a fixed period. C, refuse new conflicts at the cap.

**Recommended resolution: modified A, with a global deterministic count and serialized-byte budget.** Prefer resolved records for eviction; unresolved payloads must not be silently lost. The overflow policy and durable suppression/resolution metadata remain explicit product decisions before implementation. A matches the existing cap
(`frontend/src/lib/sync-merge.js:625-633`) and never refuses to record a conflict, which would
be a silent loss of the newest one, the worst case. B is not order-independent, as the packet
itself says, and a clock is exactly what a stale device gets wrong. The two precisions the
packet leaves open are in section 3.5: the bound is over the total entries, not per target, and
the drop sorts by the entry's own stamp, target key, and unique stable claimant/conflict identity as the final tie-break. Target key alone is insufficient when multiple claimants have the same stamp.

**Exact implications of choosing A.**

- *Data.* Resolved conflicts may be evicted first, with durable suppression/resolution metadata retained. Unresolved conflict overflow needs an explicit recoverable or user-visible workflow; do not silently discard its workout or media.
- *Sync algorithm.* The cap is applied after the two sides are merged, the way
  `mergeDeletions` applies it (`frontend/src/lib/sync-merge.js:787`), so both sides reach
  the same set. If it is applied before, two devices can end up with different sets.
- *An old app.* It cannot act on retention and may upload a stale map (section 3.4). The server must reconcile retained entries and durable resolution metadata before applying deterministic retention, not replace its map with the old writer's value.
- *A legacy record.* A conflict over a legacy record ages like any other. The target key is the
  day and start time, and that key is stable for as long as the record is not edited or moved
  (`frontend/src/lib/workout-date.js:44`).
- *Offline editing.* A device that was offline accumulates conflicts when it merges, and the
  cap is applied at that moment. The person sees conflicts after reconnecting. Prefer eviction of resolved payloads; expose any unresolved overflow without silent loss.
- *Repeated retries.* The cap must be applied to the merged set, not to each side separately,
  or a retried push would drop different entries each time and the two devices would never
  settle on the same set.
- *A stale device.* A stale device merges into a profile whose map is already at the cap. The
  merge adds conflicts and applies the same deterministic retention and overflow rules on both sides.

### Q4. Does a replacement of a replacement inherit the lineage?

**Decision required.** Whether the marker names only the immediate predecessor or every
predecessor.

**Options as the packet lists them.** A, immediate predecessor only. B, full chain, as a
`supersedes` array.

**Recommended resolution: A only with durable lineage metadata; resolve transitively over retained edges.** `completeBackfill` removes predecessors from the active list. After A replaces O and B replaces A, a stale C replacing O cannot be connected to B if the A→O edge has been discarded. Retain intermediate edges independently of active workouts, or carry sufficient ancestor identity forward; select the smallest representation that proves convergence under deletion, stale devices and chain retention. No schema is approved by this validation. The chain has to be walked with a visited set, because a cycle
(`a` replaces `b`, `b` replaces `a`) is possible in a document nobody controls, and a cycle
would otherwise never end. When a cycle is found, the deterministic winner rule of the design
applies to the nodes in the cycle.

A single immediate marker on live workouts is not equivalent to a full chain. The design must preserve the information necessary for transitive ancestry before adopting either representation. The packet's own line that "A is a strict
subset: B can be adopted later without a migration" is true of the data and misleading about the
work: adopting B as a new field later means the merge has to read both `replaces` and
`supersedes`, and the records already written carry only `replaces`.

**Exact implications of choosing A, resolved transitively.**

- *Data.* One new optional field on a workout. A record with no `replaces` is not in any chain
  and is untouched, which is the whole of the backward compatibility for existing records.
  The chain is not necessarily derivable from active records; durable edge or ancestor information is required. Validate its retention, server compatibility and size before implementation.
- *Sync algorithm.* The chain is built from both merged inputs and retained lineage metadata, not the active list alone, so both copies contribute their links and the result does not depend on which side was merged into which. The winner of
  each target is chosen by the total order the design names, highest `_ts` first, then the
  greatest id, which is already the shape of the existing tie-breaks
  (`frontend/src/lib/sync-merge.js:445-446`, `frontend/src/lib/sync-merge.js:773-776`).
- *An old app.* An old app sees a workout with one more field it does not read
  (`api/sync-stamps.js:250` puts workouts in the entry list, so the field is carried as
  content). It keeps both claimants, because it knows nothing about lineage, so the duplicate
  stays visible on that device until it updates.
- *A legacy record.* A record with no id is named by its day and start time
  (`frontend/src/lib/sync-merge.js:147`), so a marker written for it must name it the same
  way. This is the same point as section 4.2, and it is the one place where the "one field, one
  id" description of the marker does not hold.
- *Offline editing.* A device offline for a week comes back with its own replacement, and the
  chain is built when the copies meet. The outcome is the same as if both had been online.
- *Repeated retries.* The chain and the winner are a pure function of the merged inputs, so
  merging the same pair again changes nothing (`frontend/src/store/useStore.js:895-906`).
- *A stale device.* A stale device holds a replacement that the profile has already resolved
  against. The merge drops it, and the suppression is represented in the pure merge result using both inputs, including remote-only losers, so it does not come back.

## 6. Where the packet's default conflicts with the principles

1. **Q1 option A as written is broader than the principle allows.** "Any difference" read
   literally includes the fields that always differ between two claimants, the id and the stamp,
   and the derived fields, so a conflict would be recorded for every replacement, including the
   same session re-logged twice. The principle "detect conflicting edits explicitly" asks for
   the difference to be a real difference in what was trained. A, scoped to the logged content
   and compared on a canonical form, satisfies it.

2. **Q2 option B cannot be delivered from the record the design proposes.** The principle
   "never silently overwrite unsaved user input" and the promise that the losing data stays
   inspectable both fail if "keep the other version" restores a partial record. B holds only
   with the whole workout in the conflict record.

3. **Q3 option A would lose the oldest conflict data.** This is not acceptable silently. Prefer eviction of resolved payloads and retain durable resolution metadata; decide a recoverable, visible overflow policy for unresolved data before implementation.

4. **The design's suppression step conflicts with "prevent duplicate writes and event feedback loops" if it uses a new wall-clock time inside the merge.** The merge is pure today
   (`frontend/src/lib/sync-merge.js:1450` is where the clock enters, and the store calls it),
   so a stamp written inside the merge with the current time would make every merge a change,
   and every change a push, and every push a merge. The suppression stamp or equivalent durable metadata has to be derived deterministically from both merge inputs and included in the merged result, including persistence paths that bypass `update`.

5. **Q4 requires durable ancestry.** A live marker alone cannot recover a removed intermediate edge. Compare the minimal retained-edge and carried-ancestry designs before approval.

## 7. What an implementation would have to touch, and nothing else

No code is written and no schema change is proposed. This is the list the decisions would lead
to, so that the owner can see the size of it before approving anything.

| Place | What would be needed | Why |
|---|---|---|
| `frontend/src/lib/backfill.js:73-88` | write the marker on the new record, and name the replaced record by the key the sync uses | the marker is the identity the merge needs |
| `frontend/src/lib/sync-merge.js:1136` and after | a lineage step over the merged workout list | the union alone keeps both claimants |
| `frontend/src/lib/sync-merge.js:796-812` | a lineage-aware drop that does not depend on the removal stamp | the existing rule keeps a record edited after the removal (section 3.2) |
| `frontend/src/lib/sync-merge.js:988` and `api/sync-stamps.js:231` | register the conflict map | otherwise it merges as a whole value |
| `frontend/src/store/useStore.js:108` | the state default | the map has to exist on a fresh profile |
| `api/sync-stamps.js:250` | the entry list, if the conflict record is treated as an entry | the server's own copy of the rules |
| a reconciliation screen | a new surface | only if Q2 option B is approved |
| `frontend/src/lib/media-refs.js:129-155` and `api/media.js:310-347` | include conflict-retained workout media in reference tracking, sync and backups; cover server sweep | otherwise a suppressed version can retain JSON but lose its files |
| `frontend/src/store/useStore.js:816-823` and cross-tab persistence | test suppression from both merge inputs even when no store update runs | remote-only losers otherwise lack durable suppression |
| durable lineage metadata | retain the intermediate edges/ancestor identity independently of active workouts | replacement chains must remain resolvable after intermediate deletion |
| `frontend/src/lib/sync-stamps-parity.test.js` | the new rules on both sides | the parity test compares the two copies |

## 8. Additional implementation gates from review

- Preserve complete losing workouts and their referenced media until the retention decision permits removal. Add client/server media walker parity and a server sweep regression where only a conflict holds the reference.
- Test a replacement chain with a removed intermediate and a stale competing replacement; test cycles, missing legacy identity, remote-only losers, repeated joins and opposite merge directions.
- Test differences in name and body weight even when exercises are identical, and equal timestamps on multiple claimants for the same target at a retention boundary.
- Reproduce the pre-lineage stamp-aware client case: stale conflict map, unrelated newer offline edit, newer server conflict, then old-client merge and `stampPut`. Test unstamped writers and omitted/present stale maps, explicit resolution and retry. Require server-side reconciliation or an equivalent verified compatibility safeguard before rollout.
- Define deterministic concurrent resolution handling and retain sufficient metadata to prevent stale-device resurrection; do not assert these guarantees until executable tests pass.
- This document remains a design review. It does not authorize schema changes, a migration, or implementation before product decisions are settled.

## 9. What could not be verified

1. **The behaviour was not run.** The analysis is from reading the code at `79b5199d`. The test
   suite was not executed, and no reproduction of A-1 or A-2 was written, because the task
   allows no code change. The claims in section 2 are read from the code, not observed.
2. **The server's own merge of two workout lists was not searched exhaustively.** The routes
   that write a profile document were read at their entry points
   (`api/sync-stamps.js:760-803`, `api/server.js:572`), and the server joins records rather
   than workout lists. An admin route or a script that merges two documents by hand would need a
   separate look.
3. **The exact behaviour of an app older than the stamps was read from the comments, not from
   an old build.** `api/sync-stamps.js:1-40` describes what an app of v1.3.9 and before does,
   and the rules that implement it are at `api/sync-stamps.js:717-726` and
   `api/sync-stamps.js:730-743`. No old build was run.
4. **The cost of conflict records and durable lineage metadata in the sync body was not measured.** The body has a size
   limit (`frontend/src/store/useStore.js:42`), and a bounded map adds to it. How much
   depends on how many conflicts a profile accumulates, which is not known.
5. **Whether a reader outside the app reads the new field was not checked.** The exported data
   and the MCP server read workouts field by field; an unknown field is carried, but no exported
   format was inspected for a fixed field list.

## Related

- [Defect record: cross-tab replacement](DEFECT-CROSS-TAB-REPLACEMENT.md)
- [Design: replacement lineage](DESIGN-REPLACEMENT-LINEAGE.md)
- [Decision packet: replacement lineage](DECISION-PACKET-REPLACEMENT-LINEAGE.md)
