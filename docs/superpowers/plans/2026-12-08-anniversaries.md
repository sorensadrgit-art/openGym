# N6: Anniversaries on Home

Round 2 ranking N6 (score 81): real moments from the user's own history. Idea from Strength
Journeys, reimplemented from the description only (no code copied).

## Pure helper (lib/anniversaries.js, tests in lib/anniversaries.test.js)

`anniversaries(workouts, { now, days = ANNIVERSARY_DAYS })`, `ANNIVERSARY_DAYS = 7`:
`[{ kind: 'first' | 'pr', years, ago, d, id, exId?, w? }]`.

- Only what the log says: the first workout, and each exercise in a workout's saved `prs` (the
  weight records the History trophy reads), named with that entry's heaviest done work set.
- Days are calendar days back from today's local noon (DST-safe), today and the six before it,
  in an earlier year. 29 February counts on the 28th in a year without one. The window crosses
  the new year.
- Nearest day first, then the first workout before records, then the longest ago.

## UI

`components/Anniversary.jsx`: one line on the streak card (the Motivation module), the first
moment that can be named (a record on an exercise no longer in the library is skipped), with its
date. Tapping it opens that workout (`workoutDetailSheet`, passed lazily from Home so tests that
mock the sheets are not affected). Nothing this week, no line.

## Strings

Two plural pairs (`tn`), object forms in cs, lt, pl, ru and uk as those packs already use:
'A year ago: your first workout' / '{0} years ago: your first workout',
'A year ago: {1} {2}, a record then' / '{0} years ago: {1} {2}, a record then'.
