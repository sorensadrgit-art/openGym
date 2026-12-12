# N4: Where a session ranks among every session of the lift

Round 2 ranking N4 (score 82). A veteran rarely sets an all-time record, so the trophies go quiet
just when training goes well. Idea from Strength Journeys' "top N" lists, reimplemented from the
description only (no code copied).

## Pure helpers (lib/set-records.js, tests in lib/set-records.test.js)

- `sessionRank(S, w, exId, { as, formula })` -> `{ rank, of, year }` or null. Built on
  `e1rmSeries` (one point per session with an estimate, the session's best set), so it reads the
  same numbers as the 1RM chart. `rank` is 1-based, a tie going to the earlier session. `year`:
  at least one session in the 365 days before it, none higher. Null without an estimate
  (assistance machine, no loaded reps) or when `w` is not in the history.
- `sessionRankText(r)`: 'Best e1RM ever' (rank 1), '#{0} e1RM ever' (rank 2 to 5 and in the
  top half), the same plus ', best in 12 months', or 'Best e1RM in 12 months'. Null with fewer
  than 3 sessions or a rank that says nothing.

Ruling: "#N ever" needs the top half as well as the top 5. Without it "#3 of 3", the worst
session, read as news. Found by the workout-detail test.

## UI

The saved workout's detail (`workoutDetailSheet`) shows the line under each lift's sets, in gold
with a trophy, and only while the record trophies are on (`liveRecordsOn`). It reads the whole
history, so an older session's rank can change as newer sessions are logged; the trophies on its
sets keep reading the history before it.

Not per ticked set live: a ranking per tick would need a cached sorted list (the ranking doc's
performance note) and the trophies already cover the live moment.

## Strings

'Best e1RM ever', '#{0} e1RM ever', '#{0} e1RM ever, best in 12 months', 'Best e1RM in 12
months': all 25 packs.
