# Decision packet: replacement lineage

The four product-policy questions the replacement-lineage design needs answered before any
implementation. Each states the precise decision, the options, a recommended default, the
consequences for user data, the offline and synchronisation implications, backward compatibility,
and a concrete example.

Background: [the defect record](DEFECT-CROSS-TAB-REPLACEMENT.md) and
[the design](DESIGN-REPLACEMENT-LINEAGE.md). No schema change has been made, and none will be
until these are answered.

## What the fix does, in one paragraph

A workout that replaces another records which workout it replaced. When two copies of the profile
merge, competing replacements of the same original resolve to one deterministic winner, the loser is
suppressed so a later sync cannot bring it back, and the replaced original cannot be resurrected by
a later edit. When the competing versions carry materially different data, a bounded conflict
record keeps the losing data inspectable so nothing is silently deleted.

## Two concrete conflicts this is about

**Example 1 — two replacements (A-1).** `w-old` is a bench session from 3 March. On the phone the
person re-logs that day as 3 × 5 @ 100 kg and chooses *Replace*. On the laptop, still holding the
stale copy, they re-log the same day as 5 × 3 @ 80 kg and also choose *Replace*. After the two
copies sync, the history holds **both** new sessions and neither is the other's — one training day,
two records, double volume.

**Example 2 — an edit after a replacement (A-2).** The same re-log lands on the phone. Later, on the
laptop, the person corrects a set weight on the **old** record. Because the edit is stamped after
the removal, the merge keeps it: the history now holds the old session *and* the replacement.

## Q1 — What counts as "materially different"?

**Decision required:** the threshold at which two competing versions are recorded as a conflict
rather than silently resolved to the winner.

| Option | What it means |
|---|---|
| A — Any difference | Any difference in sets, weights, reps, duration, note or media writes a conflict record |
| B — Numeric difference above a size | Differences below a threshold (for example one set, or under 5 % of volume) resolve silently |
| C — Never | No conflict record; the winner always wins |

**Recommended default: A.** It is the only option that satisfies "no silent loss". A person who
re-logged a day on two devices has two intentions; the app should not decide which one mattered.

- **User data:** A keeps everything; B and C lose the losing version's detail with no trace.
- **Offline and sync:** A writes a bounded record on every real conflict, so an offline-heavy
  profile accumulates entries; the cap (Q3) bounds it.
- **Backward compatibility:** none affected; conflict records are new.

## Q2 — What does the reconciliation surface offer?

**Decision required:** what a person can do with a recorded conflict.

| Option | What it means |
|---|---|
| A — Read-only record | The conflict is listed; the person resolves it by editing or deleting a workout themselves |
| B — Keep one | "Keep this version" / "keep the other", which deletes the loser once chosen |
| C — Merge the sets | A combined session is offered (union of exercises, per-exercise choice) |

**Recommended default: B.** A read-only record leaves the duplicate in history until someone acts
manually; C is a new editing surface with its own correctness questions. B resolves the duplicate,
which is the actual defect, and the choice is explicit.

- **User data:** A leaves duplicates visible; B removes one only on an explicit choice; C creates a
  third record.
- **Offline and sync:** B's deletion is a stamped removal, which the merge already understands, so it
  converges across devices. A needs no write at all.
- **Backward compatibility:** none affected.

## Q3 — How long does a conflict record live, and what happens at the cap?

**Decision required:** retention and overflow behaviour.

| Option | What it means |
|---|---|
| A — Keep until resolved, drop oldest at the cap | Like `DELETED_MAX`, the oldest goes first |
| B — Keep for a fixed period | Conflicts older than N days are dropped |
| C — Refuse new conflicts at the cap | The newest conflict is not recorded |

**Recommended default: A.** It matches the existing deletion map's behaviour and never refuses to
record a new conflict, which would be a silent loss.

- **User data:** A and B eventually lose old conflicts; C loses the newest, which is the worst case.
- **Offline and sync:** a cap makes the record set order-dependent unless the drop rule is a pure
  function of the entries — A's "oldest first" is, B's clock is not.
- **Backward compatibility:** none affected.

## Q4 — Does a replacement of a replacement inherit the lineage?

**Decision required:** whether the marker records only the immediate predecessor (Option 1) or a
chain of predecessors (Option 2 in the design).

| Option | What it means |
|---|---|
| A — Immediate predecessor only | `replaces` names one workout; a replacement of a replacement starts a new lineage |
| B — Full chain | `supersedes` names every predecessor, so a chain resolves to its terminal node |

**Recommended default: A.** Nothing in the two defects needs a chain, and B makes the merge harder
to keep idempotent and bounded. A is a strict subset: B can be adopted later without a migration.

- **User data:** under A, a replacement of a replacement is a separate lineage, so two devices
  doing that can still produce two records — a narrower version of A-1 that B would close.
- **Offline and sync:** B's terminal-node computation must be order-independent; A's single-marker
  resolution already is.
- **Backward compatibility:** both are additive; existing records carry neither.

## What happens if these are not answered

The defect stays open: a re-logged day can still appear twice after a sync, and an edit to a
replaced workout can still bring it back. Neither loses data; both distort history, volume,
recovery and progression. No schema change will be made in the meantime.