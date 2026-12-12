// Mobility and cool-down blocks in a routine (N19, upstream backlog #57).
//
// A routine slot's optional `block` says which part of the session it is: 'mobility' before the
// main work, 'cooldown' after it, absent for the main work. The workout keeps it on the entry
// (workout-model.js isRecoveryBlockEntry), and every reader that keeps warm-ups out of volume,
// records, 1RM, progression and plateaus keeps that entry out too. This file is the editor's side:
// marking a slot and keeping the list in session order, and the headings over each run.
import { ROUTINE_BLOCKS, blockOf } from './workout-model.js'
import { supersetUnits } from './history.js'

export const BLOCKS = ROUTINE_BLOCKS
// The heading each block shows, in the editor and in the workout (existing strings).
export const BLOCK_NAME = { mobility: 'Mobility', main: 'Main work', cooldown: 'Cool-down' }
export const BLOCK_ICON = { mobility: 'stretch', main: 'dumbbell', cooldown: 'snowflake' }

const rank = block => (block === 'mobility' ? 0 : block === 'cooldown' ? 2 : 1)

/**
 * Puts slot `i` of `ex` (a routine's exercises, changed in place) into `block`, or back into the
 * main work for anything else. A superset or circuit is done as one, so the whole group moves with
 * it. The list is then put in session order, mobility first and cool-down last, each part keeping
 * its own order. Returns the slot's new index.
 */
export function setUnitBlock(ex, i, block) {
  if (!Array.isArray(ex) || !ex[i]) return -1
  const want = blockOf({ block })
  const units = supersetUnits(ex)
  const unit = units.find(u => u.includes(i)) || [i]
  const moved = ex[i]
  for (const k of unit) {
    if (want) ex[k].block = want
    else delete ex[k].block
  }
  // A stable sort of whole units by their part of the session; a unit's part is its first slot's.
  const ordered = units
    .map((u, at) => ({ u, at, r: rank(blockOf(ex[u[0]])) }))
    .sort((a, b) => a.r - b.r || a.at - b.at)
    .flatMap(({ u }) => u.map(k => ex[k]))
  ex.splice(0, ex.length, ...ordered)
  return ex.indexOf(moved)
}

/**
 * Where a heading goes: index -> 'mobility' | 'main' | 'cooldown', for the first item of each run
 * of one part in `list` (routine slots or a session's entries). A list with no block has no
 * headings at all, so a routine without blocks looks as it always did.
 */
export function blockRuns(list) {
  const items = Array.isArray(list) ? list : []
  const out = new Map()
  if (!items.some(item => blockOf(item))) return out
  let prev
  items.forEach((item, i) => {
    const b = blockOf(item) || 'main'
    if (b !== prev) out.set(i, b)
    prev = b
  })
  return out
}
