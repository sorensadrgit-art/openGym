// R9 (D20): the person's own daily step and nightly sleep targets, shown beside the vitals in the
// Daily form card (components/DailyFormCard.jsx). The way the hydration goal works (S.waterGoalMl):
// each is one top-level setting, absent until the person sets one, deleted when cleared, and
// stamped per key by sync-merge.js stampEdits like any other setting, so no merge change.
//
//   S.stepsGoal     whole steps a day, 1 to STEPS_MAX
//   S.sleepGoalMin  minutes asleep a night, 1 to SLEEP_MAX_MIN; entered as hours and minutes
//
// The person's own numbers: no suggested or default value, no colour, no verdict, no advice. The
// bounds are the vitals' own plausible bounds (lib/vitals.js), there to refuse typos, not guidance.
// Rulings: each target is independent and optional; an empty field or 0 clears that one; a night's
// sleep is the one lib/vitals.js already counts for the day it ends on; the "Usually" line under
// each vital is unchanged. The card shows the latest day only, not a range, so there is no count of
// days a target was reached (and so no day without data can be read as a miss).
import { STEPS_MAX, SLEEP_MAX_MIN } from './vitals.js'

export const STEPS_TARGET_MAX = STEPS_MAX
export const SLEEP_TARGET_MAX_MIN = SLEEP_MAX_MIN

const within = (v, max) => Number.isInteger(v) && v > 0 && v <= max

/** The targets set, each a number or null. */
export function vitalTargets(S) {
  return {
    steps: within(S?.stepsGoal, STEPS_TARGET_MAX) ? S.stepsGoal : null,
    sleepMin: within(S?.sleepGoalMin, SLEEP_TARGET_MAX_MIN) ? S.sleepGoalMin : null,
  }
}

// A field's text as a whole number from 0 up, or NaN.
const whole = text => {
  const s = String(text ?? '').trim()
  return /^\d+$/.test(s) ? Number(s) : NaN
}

/** The steps field read: { ok, value } with value null to clear it (empty or 0), or { ok: false }. */
export function readStepsTarget(text) {
  if (String(text ?? '').trim() === '') return { ok: true, value: null }
  const n = whole(text)
  if (n === 0) return { ok: true, value: null }
  return within(n, STEPS_TARGET_MAX) ? { ok: true, value: n } : { ok: false }
}

/** The sleep fields read as minutes: an empty field counts as 0; both empty or 0 h 0 min clears it. */
export function readSleepTarget(hours, minutes) {
  const h = String(hours ?? '').trim() === '' ? 0 : whole(hours)
  const m = String(minutes ?? '').trim() === '' ? 0 : whole(minutes)
  if (!(h >= 0) || !(m >= 0 && m < 60)) return { ok: false }
  const total = h * 60 + m
  if (total === 0) return { ok: true, value: null }
  return within(total, SLEEP_TARGET_MAX_MIN) ? { ok: true, value: total } : { ok: false }
}

/** Sets or clears both targets on the state `s` (inside a store update); an unchanged one is left alone. */
export function setVitalTargets(s, { steps, sleepMin }) {
  for (const [key, v, max] of [['stepsGoal', steps, STEPS_TARGET_MAX], ['sleepGoalMin', sleepMin, SLEEP_TARGET_MAX_MIN]]) {
    if (within(v, max)) { if (s[key] !== v) s[key] = v }
    else if (key in s) delete s[key]
  }
}
