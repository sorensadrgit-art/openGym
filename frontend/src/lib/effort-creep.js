// Rising effort at the same load (R1). A lift can keep "progressing" while each session costs more:
// the same weight and reps logged at RIR 3, then 2, then 0. A stall count sees nothing until the
// miss; the effort already logged per set says it sooner. Read-only, nothing is stored.
//
// Rulings, each tested beside this file:
// - Sessions: the last CREEP_SESSIONS (3) sessions of the lift in a row, on the same line the
//   progression engine reads (a routine's own sessions, else the whole history; plateaus.js).
// - Rising: RIR never goes back up from one session to the next, falls by CREEP_DROP (2) or more
//   from the first to the last, and the last ends at CREEP_END (RIR 1) or harder. 3, 2, 0 and
//   2, 2, 0 count; 2, 1.5, 1 (too small a drop) and 5, 4, 2 (reps still in reserve) do not.
// - Same work: the working load and the reps at it never go up across the run. More weight or
//   more reps explains the extra effort (that is progression), so it is not creep. Less of either
//   at the same or more effort still is.
// - Sets: work sets only. Warm-ups, missed attempts (workout-model isMissedAttempt), undone sets
//   and sets lighter than the session's heaviest (back-off sets) are left out, and so are
//   mobility and cool-down entries and excluded sessions (history.js entryExcluded).
// - Effort per session: the mean RIR of the rated sets at the working load (effort.js rirOf, so an
//   RPE rating and a set marked as taken to failure read on the same scale).
// - Unrated: a session with no rated set at its working load has no reading and breaks the run.
//   Nothing is estimated; effort logging is off by default, and then nothing is ever shown.
// - Units: weights are compared as stored, in the profile's unit (ex-unit.js), after the caller's
//   dumbbell and gym views, within LOAD_TOL so a converted weight kept to four places is the same.
// - Rep work only: holds, distance and cardio sets have no reading. Assisted lifts are left out,
//   since less weight there is more work.
import { rirOf } from './effort.js'
import { isWarmupRow, isMissedAttempt, modeForSet } from './workout-model.js'
import { entryExcluded, entryRoutineId } from './history.js'
import { isAssisted } from './exercises.js'

export const CREEP_SESSIONS = 3
export const CREEP_DROP = 2
export const CREEP_END = 1
const LOAD_TOL = 0.05
const EPS = 1e-9

/** One session at its working load: `{ weight, reps, rir }`, or null when it has no rated rep work there. */
export function effortAtLoad(entry) {
  const target = (entry && entry.target) || {}
  const work = ((entry && entry.sets) || []).filter(s =>
    s && s.done === true && !isWarmupRow(s) && !isMissedAttempt(s, target) && modeForSet(s, target) === 'reps')
  if (!work.length) return null
  const weight = Math.max(...work.map(s => Number(s.w) || 0))
  const atLoad = work.filter(s => Math.abs((Number(s.w) || 0) - weight) <= LOAD_TOL)
  const rated = atLoad.map(rirOf).filter(r => r != null)
  if (!rated.length) return null
  return {
    weight,
    reps: Math.max(...atLoad.map(s => Number(s.r) || 0)),
    rir: rated.reduce((a, b) => a + b, 0) / rated.length,
  }
}

/**
 * Each counted session of `exId`, oldest first, as `{ d, weight, reps, rir }` or null when unrated.
 * With `rid`, only that routine's own entries; without, the whole history. The same sessions
 * progression.js sessionsFor reads: excluded entries and ones with no done work set are skipped.
 */
export function effortReadsOf(S, exId, rid) {
  if (!S || !Array.isArray(S.workouts) || isAssisted(exId)) return []
  const out = []
  for (const w of S.workouts) {
    const entry = (w?.entries || []).find(e => e && e.id === exId && (!rid || entryRoutineId(w, e) === rid))
    if (!entry || entryExcluded(w, entry)) continue
    if (!(entry.sets || []).some(s => s && s.done && !isWarmupRow(s))) continue
    const read = isAssisted(entry) ? null : effortAtLoad(entry)
    out.push(read ? { d: w.d, ...read } : null)
  }
  return out
}

/**
 * The rule over a lift's reads (oldest first): `{ weight, reps, rirs, since, last }` for the last
 * CREEP_SESSIONS sessions when effort rose at the same or less work, else null.
 */
export function risingEffort(reads) {
  const run = Array.isArray(reads) ? reads.slice(-CREEP_SESSIONS) : []
  if (run.length < CREEP_SESSIONS || run.some(r => !r)) return null
  for (let i = 1; i < run.length; i++) {
    const a = run[i - 1], b = run[i]
    if (b.weight > a.weight + LOAD_TOL || b.reps > a.reps || b.rir > a.rir + EPS) return null
  }
  const first = run[0], end = run[run.length - 1]
  if (first.rir - end.rir < CREEP_DROP - EPS || end.rir > CREEP_END + EPS) return null
  return { weight: end.weight, reps: end.reps, rirs: run.map(r => r.rir), since: first.d, last: end.d }
}
