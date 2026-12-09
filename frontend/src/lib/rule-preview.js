// N10 (round 2, the LiftLog and Liftosaur idea): what a progression rule does over the next few
// sessions if every rep is done, shown under the rule while it is being picked.
//
// Each session is built the way the app builds one (session-start.js buildSessionEntries), then
// logged as done at its own targets and fed back in, so every rule reads back what it stamped:
// triple's per-set aims, the wave's week, density's rest, sum of reps' total. It starts from the
// lifter's real history and writes nothing: the state it walks is a copy.
import { buildSessionEntries } from './session-start.js'
import { isWarmupRow, isSideSet, syncSideAggregate, blockOf } from './workout-model.js'
import { policyFor, profileRule, sumTargetOf } from './progression.js'
import { modeOf, fmtMetres } from './history.js'
import { mUnitOf } from './distance.js'
import { fmtNum, todayISO } from './format.js'
import { currentGymId, brandAt } from './gym-split.js'
import { storedTarget, shownWeight, exUnitOf } from './ex-unit.js'

export const PREVIEW_SESSIONS = 4
const DAY = 86400000
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)

/**
 * @returns {{ d: string, weight: number, aims: number[], kind: string|null, m?: number }[]} one per
 *   session, empty for a rule that moves nothing (off) and for work that is not sets of reps or a
 *   carry (N18: `m`, the metres its sets go, the first work set's).
 */
export function previewRule(S, cfg, routine, { sessions = PREVIEW_SESSIONS, today = todayISO(), every = 2 } = {}) {
  const mode = modeOf(cfg)
  // A slot in a mobility or cool-down block (N19) opens at its own numbers: nothing moves.
  if (!cfg?.id || (mode !== 'reps' && mode !== 'distance') || blockOf(cfg)) return []
  const policy = policyFor(cfg, routine, mode, profileRule(S))
  if (policy === 'off') return []
  const r = { ...(routine || {}), id: routine?.id || 'preview', ex: [cfg] }
  // The session in progress is not the one being previewed: its day would pin every preview. Its
  // gym stays the one the numbers are read for, and each simulated session is logged there (and on
  // the brand the exercise is done on there), so an exercise kept per gym (lib/gym-split.js) counts
  // them as its own history.
  const gym = currentGymId(S)
  const brand = gym != null ? brandAt(S, cfg.id, gym) : ''
  let st = { ...S, active: undefined, activeEquipId: gym ?? S?.activeEquipId, workouts: [...(S?.workouts || [])] }
  const out = []
  for (let i = 0; i < sessions; i++) {
    const d = addDays(today, i * every)
    const [entry] = buildSessionEntries(st, r, { day: d })
    if (!entry) break
    const work = (entry.sets || []).filter(s => !isWarmupRow(s))
    out.push({ d, weight: Number(work[0]?.w) || 0, aims: work.map(s => Number(s.r) || 0), kind: entry.plan?.kind ?? null,
      ...(mode === 'distance' ? { m: Number(work[0]?.m) || 0 } : {}) })
    // Every row done, a per-side row on both sides: its aggregate is read from them.
    const done = (entry.sets || []).map(s => (isSideSet(s)
      ? syncSideAggregate({ ...s, done: true, sides: { L: { ...s.sides.L, done: true }, R: { ...s.sides.R, done: true } } })
      : { ...s, done: true }))
    // Sum of reps aims at a total, which may be more than its rows' sets × reps: "every rep done"
    // reaches it, the extra reps spread over the work sets from the first. What the plan asks over
    // its own sets × reps rides on top of the reps asked now, as lib/progression.js reads it, so an
    // unloaded total climbs with the reps.
    if (policy === 'sum') {
      const extra = sumTargetOf(cfg) - Math.max(1, Math.round(cfg.sets) || 1) * Math.max(0, Math.round(cfg.reps) || 0)
      topUp(done, Math.max(sumTargetOf(cfg), work.reduce((a, s) => a + (Number(s.r) || 0), 0) + extra))
    }
    const logged = { ...entry, rid: r.id, sets: done, ...(brand ? { brand } : {}) }
    st = { ...st, workouts: [...st.workouts, { id: 'preview' + i, d, routineId: r.id, ...(gym != null ? { gym: { id: gym, name: '' } } : {}), entries: [logged] }] }
  }
  return out
}

const plus = (row, n) => ({ ...row, r: (Number(row?.r) || 0) + n })
const addReps = (row, n) => (isSideSet(row)
  ? syncSideAggregate({ ...row, sides: { L: plus(row.sides.L, n), R: plus(row.sides.R, n) } })
  : plus(row, n))
function topUp(rows, aim) {
  const work = rows.map((s, i) => (isWarmupRow(s) ? -1 : i)).filter(i => i >= 0)
  let short = aim - work.reduce((a, i) => a + (Number(rows[i].r) || 0), 0)
  for (let k = 0; short > 0 && work.length; k++, short--) rows[work[k % work.length]] = addReps(rows[work[k % work.length]], 1)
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

/**
 * The preview line for a slot's settings as the sheet holds them: typed in the exercise's own unit
 * (lib/ex-unit.js, a lift pinned to pounds in a kg profile), so they are read back in the profile's
 * unit the history and the engine use, and every session is shown in the exercise's unit again.
 */
export function previewLine(S, draft, routine, opts) {
  const list = previewRule(S, storedTarget(S, draft?.id, draft), routine, opts)
  // A carry reads as its sets and distance, "2 × 40 m → 2 × 45 m", in the unit it is shown in.
  if (modeOf(draft) === 'distance') return list.map(s => `${s.aims.length} × ${fmtMetres(s.m, mUnitOf(draft))}`).join(' → ')
  const shown = list.map(s => ({ ...s, weight: s.weight > 0 ? shownWeight(S, draft.id, s.weight) : s.weight }))
  return previewText(shown, exUnitOf(S, draft?.id))
}
