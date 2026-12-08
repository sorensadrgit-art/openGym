# AMRAP "5+" set (N7) and choosing which session edits reach the routine (N8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Round 2 phase 9: write a last-set-to-failure slot the way programmes do ("3 × 5+"), and
let the user pick which of a session's changes go back into the routine.

**Architecture:** N7 builds on the existing `lastToFailure` slot flag (history.js applyFailurePlan,
workout-model isFailureSet); it adds the "+" notation and no new stored state. N8 builds on the
existing write-backs (routines.js routineChangesFromEntry / updateRoutineFromEntry, session-routines.js
routineAdditions / addToRoutine), which are all-or-nothing today; it adds a per-change choice and one
new change, the work-set count.

**Spec:** docs/research/ROUND2_OPPORTUNITY_RANKING.md (N7, N8), ROADMAP #154, LiftLog idea (description only).

## Global Constraints

- No new dependency, no new synced field, no migration.
- Progression is unchanged: N7 is notation; Greyskull keeps its double jump (progression.js 1097).
- Sets, reps and weight stay out of "Update routine" (the progression engine moves them); the work-set
  count is offered only when the user added or removed sets in the session against an unchanged plan.
- New t() strings in all 25 packs, no em dashes; pt-BR fingerprint test passes.

## Review Focus

1. A slot with a rep range and the flag ("3 × 8–12+"); a timed slot ("3 × 0:45+"); a cardio or distance slot gets no "+".
2. A pyramid with the flag reads as the pyramid (no "+").
3. A set count change on a wave/deload session (target.sets differs from the slot) is not offered.
4. A per-side timed hold: two rows are one set (setsFromRows).
5. Unticking every change leaves the routine untouched and shows no toast.

### Task 1: N7 notation

- `lib/history.js` setsRepsText: append "+" to the per-set amount when `cfg.lastToFailure === true` and mode is reps or time, not a pyramid.
- `views/FocusView.jsx` Prescription: the reps badge reads "5+ Reps" on a failure set.
- `sheets.jsx` Last set to failure subtitle when on names the amount: "The last set is {0}: ...".
- Tests: `lib/history.amrap.test.js` (reps, range, time, cardio, distance, pyramid, flag off).

### Task 2: N8 choose changes

- `lib/routines.js`: `routineChangesFromEntry` adds `{ key: 'sets', from, to }` when the session's work rows
  (setsFromRows of non-warm-up rows) differ from `entry.target.sets` and `target.sets === slot.sets`, reps/time mode,
  no pyramid, no set range (setsMax). `updateRoutineFromEntry(routine, entries, idx, floor, keys)` applies only `keys` when given.
- `views/Workout.jsx`: the Update routine sheet lists each change with a switch, all on; Update applies the chosen keys.
- `sheets.jsx` KeepInRoutine: one switch per added exercise, all on; the button adds the chosen ones.
- Tests: `lib/routines.choose.test.js`; `views/Workout.test.jsx` / `sheets.finish-keep-routine.test.jsx` additions.
