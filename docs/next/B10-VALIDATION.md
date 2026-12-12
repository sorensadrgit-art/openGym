# B10 validation: programme weeks counted by sessions

The design approved for B10 — a sessions-counted week requires **each planned session**, with legacy
programmes keeping any-N unless migrated — checked against the repository before any
implementation. No code is changed by this note.

## What the code does today

| Piece | Where | Behaviour |
|---|---|---|
| Mode | `frontend/src/lib/programmes.js:153` (`advanceOf`) | `'sessions'` when the programme says so, else `'calendar'` |
| Requirement | `:159-165` (`sessionsPerWeek`) | Counts schedule **slots** whose routine still exists: every routine of every weekday, or each loop session once round. A rest day is not a session. Repeats count (A, A, B asks for 3). |
| Counting | `:246-258` (`sessionsSince`) | For each finished workout in the window, the number of **distinct** programme routines in it, summed. |
| Week maths | `:266-300` (`programmeStatus`) | `week = from.week + floor(n / of)`, `sessions = { done: n % of, of }` |

So any `of` sessions advance the week, whatever they were — the behaviour the decision changes.

## What the new rule needs, and where it lands

1. **Per-routine requirements.** `sessionsPerWeek` already enumerates the slots; the new rule needs
   the same enumeration as a multiset (`{ A: 2, B: 1 }`) rather than a total. Same source, no new
   data.
2. **Per-routine counting with a cap.** `sessionsSince` must count, per routine, how many of its
   sessions were logged in the window, and a routine's surplus must not advance anything. This is
   the core change.
3. **Week walk instead of division.** `floor(n / of)` cannot express "every routine has met its
   requirement", so the week must be computed by walking: consume logged sessions in chronological
   order, complete a week when every requirement is met, reset, continue. The result stays a pure
   function of the mark, the workouts and the schedule, which is what keeps it deterministic and
   idempotent.
4. **A new mode value.** Legacy `'sessions'` programmes must keep any-N, so the rule needs its own
   value (for example `advance: 'sessions-each'`) that `advanceOf` understands; nothing existing
   changes meaning.

## The cases the implementation must cover

| Case | What must hold |
|---|---|
| Completed sessions | A week advances only when every scheduled routine has been done its scheduled number of times |
| Skipped sessions | A skipped slot waits; the week does not advance |
| Repeated sessions | Repeats of A cover A's own slots only and never spill into B's |
| Workout edits | An edit that changes a workout's routines changes what it counts for, and the week follows |
| Replacements | A replacement is a new workout and the old one is gone; the window is by day, so the net count is unchanged when the day and routines are the same |
| Deletions | A deleted workout stops counting, so a completed week can step back — the behaviour today, preserved |
| Programme restarts | `repeatWeek` must reset the per-routine requirements along with the mark |
| Offline synchronisation | A workout arriving late falls into the window by day; the computation is pure, so the week moves the same way whenever it runs |
| Legacy programmes | Keep any-N; only an explicit migration or setting moves them to the new rule |

## What must not happen

- **No silent reinterpretation of historical progression.** A programme on the legacy rule must
  compute exactly what it computes today, for the same stored data.
- **No change to calendar mode, to progression numbers, or to a running programme's current week**
  when the mode is switched (`setProgrammeAdvance` already keeps it).
- **The Coach's hand copy** (`api/coach/core/programme-week.js`) changes in the same commit as the
  frontend, or not at all; the parity test pins the agreement.

## Open items before implementation

- The mode's name (`sessions-each` is the working value) and whether the Coach supports it or
  explicitly declines it.
- The week-line copy that names what is missing ("B ×1 to go") — new strings in all 25 locale
  packs, so it needs the copy review the packet asked for.
- Whether a migration is offered, and what it recomputes.