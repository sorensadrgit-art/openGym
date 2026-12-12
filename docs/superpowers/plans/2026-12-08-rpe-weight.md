# Weight for a reps-and-RPE target (N1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A programme week that sets an RPE without a %1RM says what weight those reps at that RPE come to.

**Architecture:** `lib/onerm.js` already holds an RTS %1RM table (`RIR_PCT`) and reads it one way: a logged set to a 1RM estimate. `rpePct(reps, rpe)` reads it the other way. `lib/programmes.js` `rpeWeight` loads that share of the best estimate the way `pctWeight` loads a %1RM. `lib/session-start.js` `programmePlan` puts the result on `plan.prog.rpeW`; the workout's progression line shows it after "aim for RPE 8". Nothing is stored and the opening weight does not change.

**Tech Stack:** Plain JS, Vitest, React 19 (one line of the workout screen).

**Spec:** [ROUND2_OPPORTUNITY_RANKING.md](../../research/ROUND2_OPPORTUNITY_RANKING.md), N1; roadmap phase 7, approved 2026-12-08. The idea is Liftosaur's (AGPL-3.0, idea only); the table is openGym's own.

## Global Constraints

- No new dependency, no new stored field. Logic in `frontend/src/lib/` with tests beside it.
- A suggestion only: the session opens at the policy's weight, as before (roadmap: off until chosen).
- Reps plus 10 − RPE is the reps to failure; a half point is the midpoint of its two whole neighbours; null outside 1 to 15 reps to failure.
- Loaded like a %1RM: the exercise's step or the owned weights, never under the bar.
- Not on a deload week, a %1RM target, a bodyweight or assisted exercise, or without an estimate.
- The new `t()` string goes into all 25 locale packs; no em dashes.

## Tasks

- [x] `rpePct` in `lib/onerm.js`, tests in `onerm.test.js`: 1 at 10 is 100; 5 at 8 is 81.1; 3 at 9 is 89.2; 5 at 7.5 is the midpoint of 81.1 and 78.6; null past the table and for bad input.
- [x] `rpeWeight(S, exId, reps, rpe, opts)` in `lib/programmes.js`, test in `programmes.test.js`: 100 × 5 logged (Epley 116.7), 5 at RPE 8 gives 95; 1 at 10 with step 5 gives 115; owned [90, 96] gives 96; null past the table or without history.
- [x] `programmePlan` sets `prog.rpeW` from the routine's reps; the session test across the seven clock edges expects `{ week: 1, weeks: 3, rpe: 7, rpeW: 110 }` for a squat logged at 120 × 5, with the squat's weights unchanged.
- [x] `views/Workout.jsx` progression line: "aim for RPE 8, about 95 kg" when `rpeW` is set, "aim for RPE 8" otherwise; test in `Workout.test.jsx`.
- [x] String "aim for {0}, about {1}" in 25 packs; `check-locales.mjs`, `check-source-strings.mjs --strict` and `pt-br-locale.test.js` pass.
