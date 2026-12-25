// What the record banner (kinetic/TrainingRecord.jsx) shows for the set that was just ticked.
import { recordBaseline, entryRecords, liveRecordsOn, slotsBefore } from './set-records.js'
import { sessionHistory } from './backfill.js'
import { formulaOf } from './onerm.js'
import { entryDbLoad } from './dumbbells.js'
import { exView, exUnitTag } from './ex-unit.js'
import { exOr } from './exercises.js'
import { sessionGymView } from './gym-inventory.js'
import { setLabel, modeOf } from './history.js'
import { isSideSet } from './workout-model.js'
import { baseWeightFor, inventoryFor, loadKindFor, rowLoad } from './plates.js'
import { speedUnitOf } from './speed.js'
import { isOn } from './modules.js'

// The numbers of a set alone: no effort, drops or bursts.
const plain = ({ rir, rpe, drops, clusters, ...set }) => set

/**
 * Null when set `i` of entry `idx` in the running session is no record, or trophies are off.
 * Else `{ kinds, assisted, first, label, iron }`:
 *   first  no other set of this exercise holds a record in this session, so the bar bends once
 *   label  the set in short ("82.5×8"), without the effort or the drops; both sides of a
 *          left/right set, since either can hold the record
 *   iron   `{ kind, eq, plates, max }` as it was loaded, in the exercise's own unit; null for work that
 *          is not reps, with plates switched off, and on an assistance machine, where load is help
 */
export function recordMoment(S, idx, i) {
  const entry = S?.active?.entries?.[idx]
  if (!entry?.sets?.[i] || !liveRecordsOn(S)) return null
  const formula = formulaOf(S)
  const base = recordBaseline(sessionHistory(S), entry.id, { as: entryDbLoad(entry), formula })
  const recordsOf = e => entryRecords(e, base, formula, slotsBefore(S.active.entries, e))
  const records = recordsOf(entry)
  const kinds = records[i] || []
  if (!kinds.length) return null

  const V = exView(sessionGymView(S), entry.id)
  const shown = V.active.entries[idx]
  const cfg = { ...(shown.target || {}), id: entry.id }
  const row = shown.sets[i]
  const both = isSideSet(row)
  const set = both ? { ...plain(row), sides: { L: plain(row.sides.L), R: plain(row.sides.R) } } : plain(row)
  // Two sides at different weights are two loads, so no one bar stands for them.
  const w = !both ? row.w : row.sides.L.w === row.sides.R.w ? row.sides.L.w : 0

  let iron = null
  if (modeOf(cfg) === 'reps' && !base.assisted && isOn(S, 'plates')) {
    const inv = inventoryFor(V)
    const own = loadKindFor(V, cfg)
    const load = rowLoad(own, w, baseWeightFor(V, entry.id), inv)
    if (load || own === 'none') iron = { kind: own, eq: exOr(entry.id).eq, plates: load?.plates || [], max: inv[0]?.w }
  }
  return {
    kinds, assisted: base.assisted,
    first: records.filter(k => k.length).length === 1 && !S.active.entries.some(e =>
      e !== entry && e?.id === entry.id && recordsOf(e).some(k => k.length)),
    label: setLabel(entry.id, set, cfg, speedUnitOf(S)) + exUnitTag(S, entry.id),
    iron,
  }
}
