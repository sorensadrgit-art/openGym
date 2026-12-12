# Replacement lineage: the representation, the retention limits, and what is deferred

**Branch:** `mimo/cross-tab-lineage-suppression`. **Base:** `main` at `7c8e70d9`.
**Reads with:** the [defect record](DEFECT-CROSS-TAB-REPLACEMENT.md), the
[design](DESIGN-REPLACEMENT-LINEAGE.md), the
[decision packet](DECISION-PACKET-REPLACEMENT-LINEAGE.md) and the
[validation of that packet against the code](VALIDATION-REPLACEMENT-LINEAGE.md).

This is the record of what was built, why the representation is the one it is, what the limits
are, and what was deliberately left out. The two defects it closes:

- **A-1** two devices each re-log the same day and each choose *Replace*; nothing said the two
  new sessions were rivals, so the merge kept both (one training day, two records, the volume
  counted twice).
- **A-2** a device that had been away edits the **original** record after the replacement was
  filed; the removal model keeps a record edited after its removal, so the original came back
  beside the replacement.

## 1. The representation

One new map in the account state, keyed by the **replacement**:

```
S.replaceLineage = { "<replacementKey>": { replaces: "<replacedKey>", at: <stamp> } }
```

Each entry names **one immediate predecessor**. The key of a workout is the one the sync already
uses: its id, or its day and start when it has none (a record from before ids existed), so a
replacement of an old record is named the same way the sync names it.

**Why the map and not a field on the workout.** A replacement of a replacement removes the middle
record from the workout list (it was replaced, not deleted). A field on that record would go with
it, and the chain A -> B -> C would break exactly where it has to hold: with B gone, nothing would
say that C descends from A. The map keeps the edge, so the chain is read from the map and not from
the list. That is the whole reason for the map, and it is the smallest thing that carries it:

- **one field, one predecessor.** There is no second lineage field beside it, so nothing is
  written twice and there is no second rule to keep in step;
- **no migration.** Existing records carry no lineage and need none. A profile that never replaced
  a workout has an empty map and behaves exactly as before;
- **no duplicate state.** The marker lives in the map only. The workout record itself is
  untouched, so an exported workout is what it always was.

The map is written where a replacement is filed (`frontend/src/sheets.jsx` and
`frontend/src/lib/log-text-sessions.js`, through `frontend/src/lib/replacement-lineage.js`) and
merged like the other records (`frontend/src/lib/sync-merge.js`, `mergeReplaceLineage`). The
server joins it with the stored one and never shrinks it (`api/sync-stamps.js`).

## 2. What a merge does with it

`lineagePlan` (`frontend/src/lib/replacement-lineage.js`, hand-copied in `api/sync-stamps.js` and
compared by `frontend/src/lib/sync-stamps-parity.test.js`) is pure: it reads no clock and writes
nothing that is not a function of the copies it was given.

1. For every original a replacement claims, the replacements that descend from it are found by
   walking the **map**, with a visited set (a cycle in a document nobody controls must not loop)
   and a bound of 64 steps.
2. The live ones are compared and exactly one survives: the later replacement, and the greater
   key on a tie. The order is total, so the answer does not depend on which copy was merged into
   which.
3. The **original is dropped whatever its own edit stamp says**. That is what closes A-2: a stale
   edit no longer brings the replaced session back.
4. A stale edit that carries meaningful content of its own is **kept as recoverable data** in the
   conflict record, not discarded.

The merge does **not** touch the kept loads (`exWeights`). Replacing a session does not lower the
weight the app progresses to; that is a separate question and out of scope here.

## 3. What counts as the same session (Q1, option A)

Two versions of one original are compared on what was **trained**: the exercises and their sets
in order, the loads, reps and measurements, the note, the media, the timing, the session name
and the body weight logged with it. The identity (the id), the sync stamps (`_ts`, `_f`, `_u`)
and the derived values (`vol`, `prs`, `routineIds`) are left out: two claimants of one original
always differ in the id and the stamp, and a comparison that included the derived values would
call every replacement a conflict.

The order of the exercises and of the sets is kept: which exercise came first, and how many sets
of it, is what the person did. Two copies of one session that list the same exercises in a
different order are different sessions.

Two replacements of one original that hold the **same** training produce no conflict record:
nothing is lost by dropping one of them, and a record would only take room.

## 4. The reconciliation surface (Q2, option B)

`frontend/src/views/Replacements.jsx`, reached from the History screen when there is something to
settle. The two versions side by side, what differs between them marked, and one tap to keep the
one to keep. It reads the local copy, so it works with no connection; the choice is an ordinary
change and is owed to the server until it lands.

The choice is **one atomic logical operation** (`resolveReplacementConflict` in
`frontend/src/store/useStore.js`):

- the kept version goes back into the history if the merge had dropped it,
- the other versions are taken out of it,
- the lineage keeps only the kept version of that original, so a device that still holds another
  one cannot bring it back,
- the conflict record is marked resolved (`kept`, `resolvedAt`).

Resolving the same conflict the same way again changes nothing. Two devices that resolve the same
conflict differently settle on the same answer: the later resolution wins, and a tie goes to the
greater key (`mergeReplaceConflicts`). A resolved conflict does not come back because a stale
device re-asserts the old version: the resolution is kept.

**No automatic set merging.** The sets of two versions are never combined into a third session.

## 5. The retention limits and why they are these

The conflict map is the only unbounded thing this feature adds, and it holds **whole workouts**,
so its size is measured in bytes and not only in records.

| Limit | Value | Why this value |
|---|---|---|
| `REPLACEMENT_CONFLICT_MAX` | 200 records | A conflict is rare: it needs two devices to replace the same session. Two hundred is far more than any profile is likely to reach, and it keeps the record count bounded on its own. |
| `REPLACEMENT_CONFLICT_MAX_BYTES` | 1 MiB | The sync body is capped at 5 MiB on the client (`MAX_SYNC_BODY`, `frontend/src/store/useStore.js`) and on the server (`api/test/server-bad-input.test.js`). The profile itself has to fit in it too, so a conflict map may take at most a fifth of the budget before it is a problem. |
| Chain walk | 64 steps | A document nobody controls can hold a cycle. The walk stops; the deterministic winner rule then settles the nodes in the cycle. Far above any real chain. |

The limits are **measured and reported, not enforced destructively**: `conflictUsage` returns the
record count, the byte count, how many conflicts are unresolved and whether the map is over the
limit, and the surface says so when it is. Nothing is thrown away.

### The eviction order a later step would use

Written down **before** any eviction is enabled, as the owner asked:

1. resolved conflicts go before unresolved ones;
2. within a group, the oldest `at` goes first, the target key breaking a tie;
3. an unresolved conflict is never evicted silently: the person is told the map is over its limit,
   and the version that would have gone is still in the record until the person has acted.

**No eviction is implemented in this branch.** The visible overflow handling (the notice on the
surface) is implemented; the destructive step is not.

## 6. What is deliberately deferred

| Deferred | Why |
|---|---|
| Destructive eviction of the conflict map | The visible overflow handling has to exist before anything is destroyed. The order above is written down; the step itself is a separate, separately approved change. |
| Any schema change | None was needed. The lineage and the conflict records are two additive top-level maps; existing records carry neither and keep working. |
| Automatic set merging | The owner decision is Q2 option B: the person keeps one version. Merging sets into a third session is a new editing surface with its own questions. |
| The server suppressing the workout list | The server joins records, it does not merge two workout lists (the validation document, section 4.7). Suppressing there would drop a version before any device had recorded it as a conflict. The server joins the two maps and never shrinks them; the rule that settles the list is the app rule. |
| The kept loads following a replacement | Out of scope: replacing a session does not change the weight the app progresses to. |

## 7. The strings that want a native review

The reconciliation surface added **ten** user-facing strings. They are **machine-translated** in
all 25 locale packs and are marked in each pack with the comment
`Machine-translated for the replacement-lineage screen (2026-12-11). Native review wanted.`:

| English |
|---|---|
| Replaced workouts |
| Two versions of this session were logged on different devices. Choose the one to keep. |
| Keep this version |
| Kept |
| No differences |
| Differences |
| Photos and videos |
| The conflict records are over their limit. Nothing was deleted, but older records may not fit in a sync. |
| The version you did not keep stays here until the records are cleared. |
| There is nothing to reconcile. |

The `pt-BR` pack carries the Brazilian wording in its own overrides; the other twenty-four packs
carry their own translation.

## 8. What the tests cover

`frontend/src/lib/replacement-lineage.test.js` (the defects, the rules and the properties),
`frontend/src/views/Replacements.test.jsx` (the surface), and the extended
`frontend/src/lib/sync-stamps-parity.test.js` (the client and the server agree). The cases the
owner asked for: concurrent replacements of the same workout; identical replacement content;
materially different replacement content; a concurrent edit and a replacement; a replacement of a
replacement; missing intermediate ancestors; legacy workouts without ids; conflicting resolution
decisions; offline editing and reconnection; stale clients and older application versions;
repeated sync retries; duplicate and out-of-order events; malformed and cyclic lineage; conflict
retention overflow; large synchronization payloads; import and export round trips; client and
server parity; and the history, volume and progression integrity of the kept session.

The properties proved: the same pair of copies always merges to the same document (idempotency),
the answer does not depend on which copy is merged into which (order independence), three copies
settle on the same one whichever order they arrive in (convergence), and a replaced session does
not come back (no resurrection).

## Related

- [Defect record: cross-tab replacement](DEFECT-CROSS-TAB-REPLACEMENT.md)
- [Design: replacement lineage](DESIGN-REPLACEMENT-LINEAGE.md)
- [Decision packet: replacement lineage](DECISION-PACKET-REPLACEMENT-LINEAGE.md)
- [Validation of the decision packet against the code](VALIDATION-REPLACEMENT-LINEAGE.md)
