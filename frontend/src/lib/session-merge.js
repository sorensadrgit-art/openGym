// Building one session's entries from more than one routine (the "combine routines" feature).
//
// A combined session is just the concatenation of the entries each routine would have built on
// its own, with `entry.rid` stamped so a saved workout can be read back per routine. There is
// no composite-routine object: nothing is stored that a single-routine session did not already
// store, only widened. Every start path routes through here, including a single-routine start
// (a one-element list) and freestyle (an empty list → no entries, no rid).
//
// Imported only by sheets.jsx and views/Workout.jsx; imports session-start.js (which pulls in
// history.js + progression.js). Nothing in that chain imports this file, so there is no cycle.
import { buildSessionEntries } from './session-start.js'
import { routineAs, sessionVariants } from './routine-variants.js'

/**
 * Build a session's entries from an ordered list of routine ids.
 * - resolves + filters to still-existing routines, de-duplicates by id (first wins)
 * - concatenates each routine's entries in list order
 * - stamps `entry.rid` = that routine's id on every entry
 *
 * - `day`: the session's date when it is not today (a backfill builds before `S.active` exists),
 *   so a layoff is measured to that day (progression.js withLayoff)
 *
 * - `variants`: `{ [routineId]: variantId }` picked for a routine with variants; the rest train
 *   the variant up next (lib/routine-variants.js)
 *
 * Returns `{ entries, routineIds, routines, variants }` — `routineIds` / `routines` are the resolved,
 * de-duplicated list (each routine as the variant it trains), so a caller stores exactly what was
 * built; `variants` goes on the session as it is.
 */
export function buildCombinedEntries(st, routineIds, { day, variants: picked } = {}) {
  const seen = new Set()
  const stored = [].concat(routineIds ?? [])
    .filter(id => id && !seen.has(id) && seen.add(id))
    .map(id => (st.routines || []).find(r => r.id === id))
    .filter(Boolean)
  // A routine with variants (lib/routine-variants.js) trains the one picked, else the one up next.
  // `variants` is what the session stores: the routines that train one other than A.
  const variants = sessionVariants(st, stored.map(r => r.id), picked)
  const routines = stored.map(r => routineAs(r, variants[r.id]))
  const entries = routines.flatMap(r =>
    buildSessionEntries(st, r, { day }).map(e => ({ ...e, rid: r.id }))
  )
  return { entries, routineIds: routines.map(r => r.id), routines, variants }
}

/**
 * The session name for a combined workout, from routine names in merge order (ENG-12 rule):
 *   1–3 routines → join with " + "          → "Rehab + Core"
 *   4+ routines  → first two, then "+ N more" → "Rehab + Core + 2 more"
 * An empty list returns null — not a reachable state for a saved or active session.
 */
export function deriveSessionName(names) {
  if (!names.length) return null
  if (names.length <= 3) return names.join(' + ')
  return `${names[0]} + ${names[1]} + ${names.length - 2} more`
}
