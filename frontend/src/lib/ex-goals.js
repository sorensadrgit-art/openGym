// Goals per exercise (round 2, N3): "100 kg for 5, by 1 March". Stored in S.exGoals, a stamped
// map like S.exUnit (lib/sync-merge.js STAMPED_MAPS, api/sync-stamps.js the same): one entry per
// exercise, `{ w, r, by?, as?, _ts }`, the weight in the profile's unit as every stored weight is,
// `as` the dumbbell meaning it was set in (lib/dumbbells.js) when that is not "as logged". A clear
// is written as `{ w: null, _ts }`, so it wins over an older copy that still had the goal.
// Progress reads the rep records (lib/set-records.js repRecordTable): the best done for that many reps,
// and what the best estimated 1RM says is possible for them. Dated goals are an idea from
// openScale, reimplemented from the description; no code copied.
import { formulaOf, REP_CAP, WEIGHTED_REP_CAP } from './onerm.js'
import { repRecordTable } from './set-records.js'
import { isAssisted } from './exercises.js'

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86400000

/** The exercise's goal `{ w, r, by?, as? }`, or null when there is none or it was cleared. */
export function goalOf(S, exId) {
  const g = isMap(S?.exGoals) ? S.exGoals[exId] : null
  if (!isMap(g) || !(Number(g.w) > 0) || !(Number(g.r) >= 1)) return null
  return {
    w: Number(g.w), r: Math.round(Number(g.r)),
    ...(typeof g.by === 'string' && ISO.test(g.by) ? { by: g.by } : {}),
    ...(typeof g.as === 'string' && g.as !== 'as' ? { as: g.as } : {}),
  }
}

/** `map` with the exercise's goal set, or cleared with `goal` null. */
export function withExGoal(map, exId, goal, now = Date.now()) {
  const base = isMap(map) ? map : {}
  if (!goal) return { ...base, [exId]: { w: null, _ts: now } }
  return {
    ...base,
    [exId]: {
      w: Number(goal.w), r: Math.round(Number(goal.r)),
      ...(typeof goal.by === 'string' && ISO.test(goal.by) ? { by: goal.by } : {}),
      ...(typeof goal.as === 'string' && goal.as !== 'as' ? { as: goal.as } : {}),
      _ts: now,
    },
  }
}

// Whole calendar days from today to `iso`, both at local noon (a DST change moves neither).
function daysUntil(iso, now) {
  const a = new Date(now); a.setHours(12, 0, 0, 0)
  const b = new Date(iso + 'T12:00:00')
  return Math.round((b - a) / DAY_MS)
}

/**
 * How far along the goal is, or null with no goal: `{ goal, best, possible, done, pct, daysLeft }`.
 * `best` the best set done for at least the goal's reps (`{ w, r, d }`) or null; `possible` what
 * the best estimated 1RM says for that many reps (null past the estimate's rep cap, and on an
 * assistance machine); `done` once a set meets it (less help counts on an assistance machine);
 * `pct` 0 to 1, the nearer of the two to the goal, or null on an assistance machine; `daysLeft`
 * to the date, negative once past it, or null without one.
 */
export function goalProgress(S, exId, { now = Date.now(), formula = formulaOf(S) } = {}) {
  const goal = goalOf(S, exId)
  if (!goal) return null
  const assisted = isAssisted(exId)
  // A goal with no meaning of its own was set as entered (withExGoal drops 'as'), and stays that:
  // a later switch of the exercise's dumbbell meaning does not reread the history for it.
  const rows = repRecordTable(S, exId, { as: goal.as ?? 'as', formula, max: goal.r })
  const row = rows[goal.r - 1] || null
  const best = row?.best || null
  // Each formula says what is possible as far as its own estimate reaches: the weighted blend to
  // 15 reps, one formula alone to 12.
  const cap = formula === 'weighted' ? WEIGHTED_REP_CAP : REP_CAP
  const possible = !assisted && goal.r <= cap && row?.possible > 0 ? row.possible : null
  const done = !!best && (assisted ? best.w <= goal.w : best.w >= goal.w)
  const pct = assisted ? null : done ? 1 : Math.min(1, Math.max(best?.w || 0, possible || 0) / goal.w)
  return { goal, best, possible, done, pct, daysLeft: goal.by ? daysUntil(goal.by, now) : null }
}
