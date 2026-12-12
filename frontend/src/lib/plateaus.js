// The plateau view (O13): every lift that has missed its target for a run of sessions at the same
// weight. Read off the log the way the progression engine reads it (progression.js sessionsFor
// and stallCount, under the exercise's own policy), so a lift listed here is one the next session
// is already treating as stalled. Nothing is stored.
import { sessionsFor, stallCount, policyFor, profileRule, planRestarts, DELOAD_AFTER } from './progression.js'
import { modeOf, lastAcrossRoutines } from './history.js'
import { blockOf } from './workout-model.js'
import { allExercises } from './exercises.js'
import { gymSplitView } from './gym-split.js'
import { dbLoadFor, historyAs } from './dumbbells.js'
import { effortReadsOf, risingEffort } from './effort-creep.js'
import { statsS } from './stats-exclude.js'

// Every routine slot the plateau view reads, after the filters both of its lists share: `visit`
// gets the slot, the lift's history as that slot sees it (`view`), its sessions and whether they
// are the routine's own. Returns what the callers need to drop a borrowed duplicate line.
function eachLine(S, visit) {
  const known = new Set(allExercises(S).map(e => e.id))
  const across = lastAcrossRoutines(S)
  // Lifts some routine has sessions of its own for: a routine not trained yet reads the lift's
  // whole history, which is mostly those sessions again, so it adds no line of its own.
  const ownIds = new Set()
  for (const routine of S.routines) {
    for (const cfg of routine?.ex || []) {
      // A mobility or cool-down slot (N19) does not progress, so it cannot stall.
      if (!cfg?.id || !known.has(cfg.id) || blockOf(cfg)) continue
      const mode = modeOf(cfg)
      if (mode !== 'reps') continue
      const policy = policyFor(cfg, routine, mode, profileRule(S))
      if (!DELOAD_AFTER[policy]) continue
      const view = historyAs(gymSplitView(S, cfg.id), cfg.id, dbLoadFor(S, cfg))
      const sessions = sessionsFor(view, cfg.id, cfg, routine.id).filter(s => s.mode === mode)
      const last = sessions.at(-1)
      if (!last) continue
      const own = !across && last.rid === routine.id
      if (own) ownIds.add(cfg.id)
      // A routine taken out of progression builds its next session with progression off
      // (session-start.js buildSessionEntries), so nothing it trains is stalled. Its sessions
      // still count as its own above, so a routine borrowing them does not list the streak.
      if (routine.excludeFromProgression === true) continue
      // Its plan edited since that session: the next one starts from the new target, so the
      // streak against the old one is over (progression.js nextPrescription). A routine reading
      // another's sessions (borrowed) still shows the lift's history, as above.
      const { restart, borrowed } = planRestarts(view, cfg, routine, last)
      if (restart && !borrowed) continue
      visit({ routine, cfg, view, sessions, last, own, policy })
    }
  }
  return { across, ownIds }
}
const keyOf = (rid, id) => (rid || '') + '|' + id
const byLatest = (a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0)

/**
 * `[{ id, rid, routine, weight, stalls, policy, since, last }]`, most stalls first. One entry per
 * exercise and routine that has its own sessions; `rid` and `routine` are null where the lift's
 * whole history is read as one line ("Last time means any workout", or a routine not trained yet,
 * listed only when no routine has sessions of the lift of its own).
 * Reps exercises under a policy that counts stalls only.
 */
export function plateausOf(S, { minStalls = 3 } = {}) {
  // An exercise left out of statistics and records (R10, lib/stats-exclude.js) is not counted.
  S = statsS(S)
  if (!S || !Array.isArray(S.routines)) return []
  const byKey = new Map()
  const { across, ownIds } = eachLine(S, ({ routine, cfg, sessions, last, own, policy }) => {
    const stalls = stallCount(sessions, policy, cfg)
    if (stalls < minStalls) return
    const key = keyOf(own ? routine.id : '', cfg.id)
    const prev = byKey.get(key)
    if (!prev || stalls > prev.stalls || (stalls === prev.stalls && last.d > prev.last)) {
      byKey.set(key, {
        id: cfg.id,
        rid: own ? routine.id : null,
        routine: own ? routine.name || null : null,
        weight: last.weight,
        stalls,
        policy,
        since: sessions[sessions.length - stalls].d,
        last: last.d,
      })
    }
  })
  return [...byKey.values()].filter(p => across || p.rid || !ownIds.has(p.id)).sort((a, b) => b.stalls - a.stalls || byLatest(a, b))
}

/**
 * Rising effort at the same load (R1; the rulings are in lib/effort-creep.js):
 * `[{ id, rid, routine, weight, reps, rirs, since, last }]`, latest first, on the same lines as
 * plateausOf. A line already listed there as stalled is left out: the stall says it already.
 * Empty when nothing was rated, which is every profile that never turned effort logging on.
 */
export function effortCreepOf(S) {
  S = statsS(S)
  if (!S || !Array.isArray(S.routines)) return []
  const stalled = new Set(plateausOf(S).map(p => keyOf(p.rid, p.id)))
  const byKey = new Map()
  const { across, ownIds } = eachLine(S, ({ routine, cfg, view, own }) => {
    const key = keyOf(own ? routine.id : '', cfg.id)
    if (stalled.has(key)) return
    const hit = risingEffort(effortReadsOf(view, cfg.id, own ? routine.id : null))
    if (!hit) return
    const prev = byKey.get(key)
    if (!prev || hit.last > prev.last) {
      byKey.set(key, { id: cfg.id, rid: own ? routine.id : null, routine: own ? routine.name || null : null, ...hit })
    }
  })
  return [...byKey.values()].filter(p => across || p.rid || !ownIds.has(p.id)).sort(byLatest)
}
