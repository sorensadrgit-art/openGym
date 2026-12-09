// Routine variants (#1022): "Push" trained as A one time and B the next, B swapping some
// exercises or their sets and reps, the two taking turns on their own.
//
//   routine.variants = [{ id, name, ex: [...] }]      (absent on a routine without variants)
//
// The routine's own `ex` is variant A, so a routine without variants, and every reader that knows
// nothing of them (an older app, the Coach, a plan file, the MCP), sees the routine it always saw.
// A variant is only another list of exercises: the routine's name, icon, progression rule and
// place in the week and the rotation stay one, and a session of B is a session of that routine
// (`routineIds`, each entry's `rid`), credited and planned the way any other is.
//
// Which variant a session trained is kept on it, `variants: { [routineId]: variantId }`, written
// only for a variant other than A. Nothing counts the turns: the next variant is the one after the
// variant of the routine's latest workout (nextVariant), so a workout deleted, edited or synced in
// from another device moves the turn with it.
//
// Progress stays per exercise (progression.js sessionsFor, per routine #216). An exercise the
// variants plan the same way is one line, whichever variant trained it last. Planned another way
// (5 x 5 in A, 3 x 8 in B) each plan keeps its own line (variantLine), or every session would
// read as an edited plan and start over from the routine's numbers.
import { uid } from './format.js'
import { entryRoutineId } from './history.js'
import { planChanged } from './progression.js'

/** The id that stands for the routine's own exercises, variant A. Never stored on a workout. */
export const BASE_VARIANT = 'base'
/** A, B, C and D: enough for a rotation of rep schemes, few enough to keep apart on a phone. */
export const MAX_VARIANTS = 4

const isMap = x => !!x && typeof x === 'object' && !Array.isArray(x)
const valid = v => isMap(v) && typeof v.id === 'string' && !!v.id && v.id !== BASE_VARIANT && Array.isArray(v.ex)
const letter = i => String.fromCharCode(65 + i)

/** The routine's variants other than A, malformed ones left out. */
export const extraVariants = r => (Array.isArray(r?.variants) ? r.variants.filter(valid) : [])
export const hasVariants = r => extraVariants(r).length > 0

/** Every variant of `r`, A first: `{ id, name, ex }`. A routine without variants has only A. */
export function variantsOf(r) {
  return [{ id: BASE_VARIANT, name: 'A', ex: Array.isArray(r?.ex) ? r.ex : [] },
    ...extraVariants(r).map((v, i) => ({ id: v.id, name: typeof v.name === 'string' && v.name.trim() ? v.name.trim() : letter(i + 1), ex: v.ex }))]
}

/**
 * The routine as variant `vid` trains it: the same routine with that variant's exercises. `r`
 * itself for A, for a routine without variants and for a variant that is gone. The view's `ex`
 * is the variant's own list, so a store draft edited through it edits the variant.
 */
export function routineAs(r, vid) {
  if (!r || !vid || vid === BASE_VARIANT) return r
  const v = extraVariants(r).find(x => x.id === vid)
  return v ? { ...r, ex: v.ex } : r
}

/** The variant a session or saved workout trained of routine `rid`: A unless it says otherwise. */
export function variantOf(w, rid) {
  const v = isMap(w?.variants) ? w.variants[rid] : null
  return typeof v === 'string' && v ? v : BASE_VARIANT
}

const idsOf = w => (Array.isArray(w?.routineIds) ? w.routineIds : w?.routineId ? [w.routineId] : [])
const later = (a, b) => (a.d === b.d ? (Number(a.start) || 0) > (Number(b.start) || 0) : String(a.d || '') > String(b.d || ''))

/** The variant the routine's latest workout trained, or null when it has none. */
export function lastVariant(S, rid) {
  let last = null
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    if (w && idsOf(w).includes(rid) && (!last || later(w, last))) last = w
  }
  return last ? variantOf(last, rid) : null
}

/** The variant up next for routine `r`: the one after the last one trained, round to A again. */
export function nextVariant(S, r) {
  if (!hasVariants(r)) return BASE_VARIANT
  const order = variantsOf(r).map(v => v.id)
  const last = lastVariant(S, r.id)
  if (last == null) return BASE_VARIANT
  const at = order.indexOf(last)
  return at < 0 ? BASE_VARIANT : order[(at + 1) % order.length]
}

/**
 * The variants a session of `routineIds` trains, as it is stored on the session: the one picked
 * for a routine (`picked[id]`, when the routine has it), else the next one, and only those other
 * than A.
 */
export function sessionVariants(S, routineIds, picked = {}) {
  const out = {}
  for (const id of [].concat(routineIds ?? [])) {
    const r = (S?.routines || []).find(x => x?.id === id)
    if (!hasVariants(r)) continue
    const want = isMap(picked) ? picked[id] : null
    const vid = want && variantsOf(r).some(v => v.id === want) ? want : nextVariant(S, r)
    if (vid !== BASE_VARIANT) out[id] = vid
  }
  return out
}

/**
 * A new variant of `r` (mutated, a store draft), a copy of the exercises of variant `fromVid` (A
 * when not given) to change from there. Named with the first letter no variant has. Returns its
 * id, or null when `r` has the most variants already.
 */
export function addVariant(r, fromVid = BASE_VARIANT) {
  if (!r) return null
  const all = variantsOf(r)
  if (all.length >= MAX_VARIANTS) return null
  const from = all.find(v => v.id === fromVid) || all[0]
  const taken = new Set(all.map(v => v.name))
  let i = 1
  while (taken.has(letter(i))) i++
  const id = 'v' + uid()
  r.variants = [...extraVariants(r), { id, name: letter(i), ex: structuredClone(from.ex) }]
  return id
}

/** Variant `vid` taken out of `r` (mutated). A cannot be. False when there was nothing to remove. */
export function removeVariant(r, vid) {
  if (!r || vid === BASE_VARIANT || !extraVariants(r).some(v => v.id === vid)) return false
  const left = extraVariants(r).filter(v => v.id !== vid)
  if (left.length) r.variants = left
  else delete r.variants
  return true
}

/**
 * The history an exercise of a routine with variants progresses from (session-start.js
 * buildPlannedEntry): `S` without this routine's sessions of the exercise that were planned
 * another way (other sets or reps), as long as one planned this way exists. The variants of a
 * routine plan a lift alike or not: alike, it is one line; not, each plan goes on from its own last
 * session. With no session of this plan yet, the whole line counts, and the first one starts from
 * the routine's numbers the way an edited plan does (#275). `S` itself when nothing is hidden.
 */
export function variantLine(S, cfg, routine) {
  if (!hasVariants(routine) || !cfg?.id || !Array.isArray(S?.workouts)) return S
  const mine = (w, e) => !!e && e.id === cfg.id && entryRoutineId(w, e) === routine.id
  const other = (w, e) => mine(w, e) && planChanged(e.planned, cfg)
  const some = test => S.workouts.some(w => Array.isArray(w?.entries) && w.entries.some(e => test(w, e)))
  if (!some(other)) return S
  if (!some((w, e) => mine(w, e) && !planChanged(e.planned, cfg) && Array.isArray(e.sets) && e.sets.some(s => s?.done))) return S
  return {
    ...S,
    workouts: S.workouts.map(w => (Array.isArray(w?.entries) && w.entries.some(e => other(w, e))
      ? { ...w, entries: w.entries.filter(e => !other(w, e)) } : w)),
  }
}
