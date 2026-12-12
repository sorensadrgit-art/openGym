import { metricEntriesForExercise, metricRowsForEntry, bestWeightForEntry, completedRepsOf, modeOf, workoutAt, countsWarmups } from './history.js'
import { completedVolumeOf, isWarmupRow, isRecoveryBlockEntry, blockOf, isMissedAttempt } from './workout-model.js'
import { bestSetOf } from './onerm.js'
import { beatsWeight } from './exercises.js'
import { currentDbLoad, historyAs, volumeFactor, workoutAs } from './dumbbells.js'

// One exercise's past, read back for the history sheet (issue #43): a chart series and the
// last few sessions, derived in a single pass over the log so the sheet can memoise the
// result and never rescan on a re-render.
//
// The chart plots ONE number per session, chosen the way Stats does it:
//   reps   — the heaviest completed work set (metric 'weight'); an exercise never loaded
//            (pull-ups, push-ups) plots its best rep count instead (metric 'reps'), because
//            that is the thing improving
//   time   — the longest completed hold, in seconds (metric 'sec')
//   cardio — the minutes logged that session (metric 'min')
// The mode is the one the exercise was logged in most recently; a session logged in another
// mode still appears in the list (its sets are labelled by their own target) but gets no point
// and no value, so the curve never mixes seconds with kilos.
//
// Warm-up rows are excluded from every number here, as everywhere else, except a session's
// volume when the profile counts warm-ups in it (#719).

export const HISTORY_SESSIONS = 10

// Volume of the exercise in one session: main set plus its drops/bursts, reps mode only —
// there is no honest tonnage for a hold or a run.
// A dumbbell entry logged per bell counts both bells (lib/dumbbells.js volumeFactor).
const entryVolume = (rows, en) => rows.reduce((v, s) => v + completedVolumeOf(s), 0) * volumeFactor(en)

export function exerciseHistory(S, exId, { limit = HISTORY_SESSIONS } = {}) {
  // Dumbbell weights are read in the exercise's current meaning (lib/dumbbells.js), so the curve,
  // the best and the sessions compare like with like after a switch between each and total.
  const workouts = historyAs(S, exId, currentDbLoad(S, exId))?.workouts || []
  // Chronological pairs of (workout, entry); the sort covers backfilled sessions, which are
  // inserted by date rather than appended.
  const logged = []
  workouts.forEach(w => {
    // A combined session can contain the same exercise more than once. Keep one dated
    // snapshot, but read every completed occurrence that shares the session's latest mode.
    const entries = metricEntriesForExercise(w, exId)
    if (!entries.length) return
    // A mobility or cool-down block (N19) is no best, no point on the curve and no volume, as a
    // warm-up is none of them. Beside main work in the same session only the main work is read,
    // its mode too (a timed cool-down after rep work leaves the session a rep session); done only
    // in a block, the session is listed as it was, with none of those numbers.
    const mainAll = entries.filter(item => !isRecoveryBlockEntry(item.entry))
    const prep = !mainAll.length
    const pool = prep ? entries : mainAll
    const mode = pool.at(-1).mode
    const read = pool.filter(item => item.mode === mode)
    const rows = read.flatMap(item => item.rows)
    const en = { ...read.at(-1).entry, sets: rows }
    // Its done warm-ups, only ever added to the session's volume and only when the profile
    // counts them (#719): the sets, the best and the curve stay work sets.
    const warm = countsWarmups(S) ? read.flatMap(item => (item.entry.sets || []).filter(isWarmupRow)) : []
    if (rows.length) logged.push({ w, en, mode, rows, warm, prep })
  })
  logged.sort((a, b) => workoutAt(a.w) - workoutAt(b.w))

  const empty = { mode: modeOf({ id: exId }), metric: 'weight', best: 0, prId: null, total: 0, sessions: [], points: [], e1rmPoints: [] }
  if (!logged.length) return empty

  // The mode and the metric are main work's: a session that had the exercise only in a block
  // (N19) is listed, but a timed cool-down after rep work does not turn the history into seconds.
  const main = logged.filter(l => !l.prep)
  const mode = (main.length ? main : logged).at(-1).mode
  const repsOnly = mode === 'reps' && !logged.some(l => l.mode === 'reps' && bestWeightForEntry(l.en) > 0)
  const metric = mode === 'cardio' ? 'min' : mode === 'time' ? 'sec' : mode === 'distance' ? 'm' : repsOnly ? 'reps' : 'weight'
  const valueOf = ({ en, rows }) => {
    if (metric === 'min') return rows.reduce((a, s) => a + (Number(s.min) || 0), 0)
    if (metric === 'sec') return Math.max(0, ...rows.map(s => Number(s.sec) || 0))
    if (metric === 'm') return Math.max(0, ...rows.map(s => Number(s.m) || 0))
    if (metric === 'reps') return Math.max(0, ...rows.map(completedRepsOf))
    return bestWeightForEntry(en)
  }

  let best = 0, prId = null
  const sessions = [], points = [], e1rmPoints = []
  logged.forEach(({ w, en, mode: m, rows, warm, prep }) => {
    const same = m === mode
    const value = same ? valueOf({ en, rows }) : null
    const counts = value != null && !prep
    const e1rm = m === 'reps' ? (bestSetOf(en)?.est ?? null) : null
    const t = workoutAt(w)
    // "PR" goes on the session that first reached the all-time best, not on every session
    // that later matched it — one marker says where the record was set.
    if (counts && (metric === 'weight' ? beatsWeight(exId, value, best) : value > best)) { best = value; prId = w.id }
    if (counts && value > 0) points.push({ t, d: w.d, y: value, e1rm })
    if (e1rm != null) e1rmPoints.push({ t, d: w.d, y: e1rm })
    sessions.push({
      id: w.id, d: w.d, t, mode: m, target: en.target || null, sets: rows, value, e1rm,
      volume: m === 'reps' && !prep ? entryVolume(warm.length ? [...warm, ...rows] : rows, en) : null,
      ...(prep ? { block: blockOf(en) || blockOf(en.target) } : {}),
    })
  })
  // The "first reached" rule only holds for records above zero: a bodyweight session with
  // no weight logged is not a PR of anything.
  if (best <= 0) prId = null

  return {
    mode, metric, best, prId, total: sessions.length,
    sessions: sessions.slice(-limit).reverse().map(s => ({ ...s, pr: s.id === prId })),
    points, e1rmPoints,
  }
}

/**
 * The best set ever logged of an exercise, for the "Best set" reference on the workout card
 * (#173) — the answer to "last time was a bad day, what can I actually do". It is the heaviest
 * completed work set, and of equally heavy ones the one with the most reps: the same "heaviest"
 * the Best chip and a PR mean, which on an assistance machine is the least help. A timed exercise
 * compares holds, then their load; cardio compares minutes, then speed. An exercise never loaded
 * (pull-ups) comes down to its reps that way.
 *
 * Unlike "Last time" this looks across every routine: a record belongs to the exercise, not to
 * the slot it was set in. Only sets logged in `mode` count, so a hold is never measured against
 * a rep set. A tie keeps the first time it was reached, as the PR marker does.
 * `as` reads dumbbell weights in that meaning (lib/dumbbells.js): the session's own, so a past
 * "40 total" is held against today's sets as the "20 each" it was.
 * Returns { d, set, target } or null.
 */
export function bestSetFor(S, exId, mode = modeOf({ id: exId }), as) {
  const better = betterSet(exId, mode)
  // One pass over the history as it is stored, with no copy and no sort: this runs on every
  // render of every exercise card while the line shows the best set, and every stepper tap
  // re-renders them all, so sorting a long imported history each time was the cost of a tap.
  // Stored order is not always the order things happened in (a moved session keeps its place
  // until it is filed again), so a tie is settled by the start time, not by which came first
  // in the array; within one session the set logged first keeps it.
  let best = null
  for (const stored of S?.workouts || []) {
    const w = as ? workoutAs(stored, exId, as) : stored
    let t = null
    for (const en of w.entries || []) {
      // A mobility or cool-down block (N19) is no best set to measure against.
      if (en.id !== exId || isRecoveryBlockEntry(en)) continue
      for (const set of metricRowsForEntry(en, mode)) {
        t ??= workoutAt(w)
        if (!best || better(set, best.set) || (!better(best.set, set) && t < best.t)) best = { d: w.d, set, target: en.target || null, t }
      }
    }
  }
  return best && { d: best.d, set: best.set, target: best.target }
}

// Is set `a` better than set `b` of this exercise, in `mode`? The one "best" of bestSetFor and
// bestSetIn: the heavier load (the least help on an assistance machine), then the more reps; a
// hold by its seconds, then its load; cardio by its minutes, then its speed; a carry by its load,
// then its metres. An exercise never loaded comes down to its reps.
function betterSet(exId, mode) {
  const keys = s => mode === 'cardio' ? [Number(s.min) || 0, Number(s.speed) || 0]
    : mode === 'time' ? [Number(s.sec) || 0, Number(s.w) || 0]
      : mode === 'distance' ? [Number(s.w) || 0, Number(s.m) || 0]
      : [Number(s.w) || 0, Number(s.r) || 0]
  return (a, b) => {
    const [a1, a2] = keys(a), [b1, b2] = keys(b)
    if (a1 !== b1) return mode === 'reps' ? beatsWeight(exId, a1, b1) : a1 > b1
    return a2 > b2
  }
}

/**
 * The best set done in one entry of the workout, for its folded card (R6): "4 sets · 100×5".
 * The same "best" as the Best set line (bestSetFor), over today's sets instead of the log, so
 * the two never disagree about which set is the better one. Only done work sets count: no
 * warm-up, and no missed attempt (0 reps), which the working weight leaves out as well
 * (finish-workout.js). A back-off set is a work set and simply loses to the heavier top set; a
 * drop-set counts by its main set, its drops following it in the label. A per-side set is
 * compared by its row (the heavier side, the reps of both), and read back as the card writes it.
 * A tie keeps the set done first. A mobility or cool-down block (N19) has none, as it has no
 * Best set line. Returns the set row itself (for setLabel), or null when nothing is done yet.
 */
export function bestSetIn(entry, mode = modeOf({ ...(entry?.target || {}), id: entry?.id })) {
  if (!entry || isRecoveryBlockEntry(entry)) return null
  const better = betterSet(entry.id, mode)
  let best = null
  for (const set of metricRowsForEntry(entry, mode)) {
    if (isMissedAttempt(set, entry.target) || (best && !better(set, best))) continue
    best = set
  }
  return best
}
