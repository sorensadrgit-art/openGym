// Records for holds, carries and cardio (round 3, R4), beside the rep records of set-records.js.
// A plank or a 5 km run earned no trophy before: the rep records read weight and reps only.
//
// Which kind of set it is comes from the app's own mode reader (workout-model.js modeForSet: the
// set's mode, else its target's, else its own fields), never from a new rule:
//   time      a hold, `{ sec, w }`                 longest hold
//   distance  a carry or a sled, `{ m, w }`         longest distance
//   cardio    a run, a ride, a row, `{ min, speed, km? }`
//                                                   longest distance, longest duration, best pace
// Every value is kept in one unit, whatever the profile shows: seconds, metres, and pace as
// seconds per kilometre (lower is better). The profile's km or miles only change how a pace is
// shown (fmtPaceSec), never which one is better.
//
// The rulings, the same as for rep records where there is one:
// - Warm-ups, open sets and a mobility or cool-down block (N19) never count, on either side of
//   the comparison. A missed attempt (isMissedAttempt) is rep work only; here a set needs a value
//   above zero to say anything, so an empty row is never a record.
// - Each kind needs something before it to beat: the first session of a mode sets nothing (as an
//   exercise's first session sets no rep records), and the first of each kind is a baseline on
//   its own too: a run that only ever had minutes sets no pace record with its first distance.
// - A tie is not a record. Values are rounded to a tenth (of a second, a metre) before they are
//   compared, so the same pace read from a distance or from a speed is the same pace.
// - A cardio set's distance is what the rest of the app reads (distance.js distanceKmOf): its own
//   km when logged by distance, else speed × time. Pace needs that distance and the minutes.
// - Each mode keeps its own bests, so a carry's metres never stand against a run's.
// - Best pace over a fixed distance inside a run (the fastest 5 km of a 10 km) is out: a set has
//   no track points. Imported activities (S.activities, lib/activities.js) are not sets and are
//   not read; anything imported as workout sets counts like any other set.
import { metricRowsForEntry, workoutAt, fmtSec, fmtMetres } from './history.js'
import { modeForSet, isWarmupRow, isSideSet, isRecoveryBlockEntry } from './workout-model.js'
import { distanceKmOf, distUnitOf, fmtDist, mUnitOf } from './distance.js'
import { KMH_PER_MPH } from './speed.js'

export const MOTION_KINDS = ['hold', 'distance', 'duration', 'pace']
const MODES = ['time', 'distance', 'cardio']
const KINDS_OF = { time: ['hold'], distance: ['distance'], cardio: ['distance', 'duration', 'pace'] }
// Lower is better for pace alone.
const LOWER = { pace: true }

const num = v => Number(v) || 0
const tenth = v => Math.round(v * 10) / 10
const objectOf = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

/** The set's mode when it is a hold, a carry or cardio; null for rep work. */
export function motionModeOf(row, target = {}) {
  const m = modeForSet(row, objectOf(target))
  return MODES.includes(m) ? m : null
}

/**
 * The record values of one set in `mode`, in seconds and metres: `{ hold }`, `{ distance }` or
 * `{ distance, duration, pace }`, each only when it is above zero.
 */
export function motionValuesOf(row, mode) {
  const out = {}
  if (mode === 'time') {
    const sec = tenth(num(row?.sec))
    if (sec > 0) out.hold = sec
  } else if (mode === 'distance') {
    const m = tenth(num(row?.m))
    if (m > 0) out.distance = m
  } else if (mode === 'cardio') {
    const km = distanceKmOf(row), min = num(row?.min)
    if (km > 0) out.distance = tenth(km * 1000)
    if (min > 0) out.duration = tenth(min * 60)
    if (km > 0 && min > 0) out.pace = tenth(min * 60 / km)
  }
  return out
}

const emptyMotion = () => ({ time: { hold: 0 }, distance: { distance: 0 }, cardio: { distance: 0, duration: 0, pace: null } })

const beats = (kind, v, best) => (LOWER[kind] ? best != null && v < best : best > 0 && v > best)
const better = (kind, v, best) => (LOWER[kind] ? best == null || v < best : v > best)

/** The baseline with one more done set in `mode` folded in, for the sets after it. */
export function foldMotion(base, row, mode) {
  if (!base || !KINDS_OF[mode]) return base
  const vals = motionValuesOf(row, mode)
  const cur = base[mode]
  let next = null
  for (const k of KINDS_OF[mode]) {
    if (vals[k] != null && better(k, vals[k], cur[k])) (next ??= { ...cur })[k] = vals[k]
  }
  return next ? { ...base, [mode]: next } : base
}

// Every done work row (no warm-ups, no open sets) of a mode in one entry, a mobility or cool-down
// block left out, through the same reader the exercise history uses.
function doneRows(en, mode) {
  if (isRecoveryBlockEntry(en)) return []
  return metricRowsForEntry(en, mode).filter(s => !isSideSet(s) && s?.done === true)
}

// Read on every render of an exercise card while a session runs: one scan per history array and
// exercise, kept until the history changes (as set-records.js recordBaseline does).
const cache = new WeakMap()

/**
 * The bests the history `H` holds for `exId`, per mode: `{ time: { hold }, distance: { distance },
 * cardio: { distance, duration, pace } }`, 0 (pace null) where there is none yet.
 */
export function motionBaseline(H, exId) {
  const ws = H?.workouts
  if (!Array.isArray(ws) || exId == null) return emptyMotion()
  let byEx = cache.get(ws)
  if (!byEx) { byEx = new Map(); cache.set(ws, byEx) }
  if (byEx.has(exId)) return byEx.get(exId)
  let base = emptyMotion()
  for (const w of ws) {
    for (const en of w?.entries || []) {
      if (en?.id !== exId) continue
      for (const mode of MODES) for (const s of doneRows(en, mode)) base = foldMotion(base, s, mode)
    }
  }
  byEx.set(exId, base)
  return base
}

/**
 * Whether `base` holds anything at all in `mode`. A session of a mode never logged before sets no
 * records, not even its second set over its first, as an exercise's first session sets no rep
 * records (set-records.js): everything would be one, which says nothing.
 */
export function motionAny(base, mode) {
  const cur = base?.[mode]
  return !!cur && (KINDS_OF[mode] || []).some(k => (LOWER[k] ? cur[k] != null : cur[k] > 0))
}

/** The motion kinds one done set in `mode` sets against `base`, in MOTION_KINDS order. */
export function motionKindsOf(row, mode, base) {
  if (!base || !KINDS_OF[mode] || !row) return []
  const vals = motionValuesOf(row, mode)
  const cur = base[mode]
  return MOTION_KINDS.filter(k => KINDS_OF[mode].includes(k) && vals[k] != null && beats(k, vals[k], cur[k]))
}

/** Whether a row of `entry` is a done hold, carry or cardio set that can be held against the rest. */
export function motionRowMode(row, entry) {
  if (!row || isWarmupRow(row) || isSideSet(row) || row.done !== true) return null
  const src = objectOf(entry)
  return motionModeOf(row, src.target || src)
}

/**
 * The records list of an exercise (its history sheet): the best of each kind with the day it
 * was first reached, `[{ mode, kind, value, d }]`, by mode (hold, carry, cardio) and kind. Empty
 * for rep work. A tie keeps the earlier day, as the PR marker does.
 */
export function motionRecordList(S, exId) {
  const best = {}
  for (const w of S?.workouts || []) {
    const t = workoutAt(w)
    for (const en of w?.entries || []) {
      if (en?.id !== exId) continue
      for (const mode of MODES) {
        for (const s of doneRows(en, mode)) {
          const vals = motionValuesOf(s, mode)
          for (const k of KINDS_OF[mode]) {
            const v = vals[k]
            if (v == null) continue
            const key = mode + '|' + k, cur = best[key]
            if (!cur || better(k, v, cur.value) || (v === cur.value && t < cur.t)) best[key] = { mode, kind: k, value: v, d: w.d, t }
          }
        }
      }
    }
  }
  const out = []
  for (const mode of MODES) for (const k of MOTION_KINDS) {
    const r = best[mode + '|' + k]
    if (r) out.push({ mode: r.mode, kind: r.kind, value: r.value, d: r.d })
  }
  return out
}

/** A pace kept in seconds per kilometre, shown per kilometre or per mile: "5:00 /km". */
export function fmtPaceSec(secPerKm, unit) {
  if (!(Number(secPerKm) > 0)) return ''
  const sec = Math.round(Number(secPerKm) * (unit === 'mi' ? KMH_PER_MPH : 1))
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} /${unit === 'mi' ? 'mi' : 'km'}`
}

/**
 * One entry of the records list as shown, in the profile's units: a hold or a duration as m:ss, a
 * run's distance in km or mi and its pace per km or mi (distUnitOf), a carry's in metres or yards
 * as the exercise `cfg` says (mUnitOf).
 */
export function motionRecordValue(rec, S, cfg) {
  if (!rec) return ''
  if (rec.kind === 'hold' || rec.kind === 'duration') return fmtSec(rec.value)
  if (rec.kind === 'pace') return fmtPaceSec(rec.value, distUnitOf(S))
  if (rec.kind === 'distance') return rec.mode === 'cardio' ? fmtDist(rec.value / 1000, distUnitOf(S)) : fmtMetres(rec.value, mUnitOf(cfg))
  return ''
}
