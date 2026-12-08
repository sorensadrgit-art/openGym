// N10 (round 2, the LiftLog and Liftosaur idea): what a progression rule does over the next few
// sessions if every rep is done, shown under the rule while it is being picked.
//
// Each session is built the way the app builds one (session-start.js buildSessionEntries), then
// logged as done at its own targets and fed back in, so every rule reads back what it stamped:
// triple's per-set aims, the wave's week, density's rest, sum of reps' total. It starts from the
// lifter's real history and writes nothing: the state it walks is a copy.
import { buildSessionEntries } from './session-start.js'
import { isWarmupRow } from './workout-model.js'
import { policyFor, profileRule } from './progression.js'
import { modeOf } from './history.js'
import { fmtNum, todayISO } from './format.js'

export const PREVIEW_SESSIONS = 4
const DAY = 86400000
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)

/**
 * @returns {{ d: string, weight: number, aims: number[], kind: string|null }[]} one per session,
 *   empty for a rule that moves nothing (off) and for work that is not sets of reps.
 */
export function previewRule(S, cfg, routine, { sessions = PREVIEW_SESSIONS, today = todayISO(), every = 2 } = {}) {
  if (!cfg?.id || modeOf(cfg) !== 'reps') return []
  if (policyFor(cfg, routine, 'reps', profileRule(S)) === 'off') return []
  const r = { ...(routine || {}), id: routine?.id || 'preview', ex: [cfg] }
  // The session in progress is not the one being previewed: its day would pin every preview.
  let st = { ...S, active: undefined, workouts: [...(S?.workouts || [])] }
  const out = []
  for (let i = 0; i < sessions; i++) {
    const d = addDays(today, i * every)
    const [entry] = buildSessionEntries(st, r, { day: d })
    if (!entry) break
    const work = (entry.sets || []).filter(s => !isWarmupRow(s))
    out.push({ d, weight: Number(work[0]?.w) || 0, aims: work.map(s => Number(s.r) || 0), kind: entry.plan?.kind ?? null })
    const done = (entry.sets || []).map(s => ({ ...s, done: true }))
    st = { ...st, workouts: [...st.workouts, { id: 'preview' + i, d, routineId: r.id, entries: [{ ...entry, rid: r.id, sets: done }] }] }
  }
  return out
}

// "3 × 5 @ 100 → 3 × 5 @ 102.5 kg": a session per step, the unit once at the end. Unloaded work
// is its reps alone.
export function previewText(list, unit) {
  if (!list?.length) return ''
  const one = s => {
    const same = s.aims.length > 0 && s.aims.every(a => a === s.aims[0])
    const reps = same ? `${s.aims.length} × ${s.aims[0]}` : s.aims.join('/')
    return s.weight > 0 ? `${reps} @ ${fmtNum(s.weight)}` : reps
  }
  const text = list.map(one).join(' → ')
  return list.some(s => s.weight > 0) ? `${text} ${unit}` : text
}
