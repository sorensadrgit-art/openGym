# Phase 8: Exercise goals (N3) and favourite lifts on Home (N5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A weight-for-reps goal per exercise, optionally by a date, with its progress in the
exercise history sheet; and a Home card listing the favourite lifts with their best estimated 1RM,
recent gain and goal progress.

**Architecture:** One new stamped map `S.exGoals` (`{ [exId]: { w, r, by?, as?, _ts } }`, a clear
is `{ w: null, _ts }`), merged like `exUnit` on both sync sides. Progress is read from
`repRecordTable` (best done for the goal's reps, and what the best e1RM says is possible). The
Home card reads `S.favEx` through a pure helper. No dependency, no migration.

**Tech Stack:** React 19, Zustand, vitest.

**Spec:** docs/research/ROUND2_OPPORTUNITY_RANKING.md (N3, N5) and the roadmap's phase 8 row.

## Global Constraints

- Weights stored in the profile unit; shown with `shownWeight`/`exUnitOf`, typed back with `storedWeight`.
- `api/sync-stamps.js` STAMPED_MAPS and OWN_MERGE change with `lib/sync-merge.js` (parity test).
- New `t()` strings in all 25 packs; no em dashes in user text.
- Pure helpers in `src/lib` with a test beside them.

## Review Focus

1. A profile unit switch converts goal weights (convertStateUnit, also the sync unit merge).
2. An assisted exercise: the goal is met by less help; no percentage.
3. A goal on a pounds-pinned exercise is typed and shown in pounds, stored in kg.
4. A cleared goal stays cleared after a merge with an older copy that still had it.
5. Merging two exercises moves the goal with the others (exercise-merge MOVE_MAPS).

## Tasks

### Task 1: `lib/ex-goals.js`
- `goalOf(S, exId)` → `{ w, r, by?, as? }` or null.
- `withExGoal(map, exId, goal | null, now)` → stamped map.
- `goalProgress(S, exId, { now, formula })` → `{ goal, best, possible, done, pct, daysLeft }`.
- Registration: STAMPED_MAPS and OWN_MERGE both sides, store default, convertStateUnit, MOVE_MAPS.
- Tests: `lib/ex-goals.test.js`.

### Task 2: goal UI
- `components/ExGoalLine.jsx` (the progress line), the editor `exGoalSheet(exId)` in sheets.jsx,
  and a Goal row in the exercise history sheet.

### Task 3: `lib/fav-lifts.js` and the Home card
- `favLiftRows(S, { now, max = 5, formula })` → `[{ id, best, gain }]`, favourites with an e1RM.
- `components/FavLifts.jsx` on Home behind `S.homeFavLifts !== false` (Settings, On Home).
