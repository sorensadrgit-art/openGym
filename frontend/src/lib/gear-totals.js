// Gear (R13, lib/gear.js): how far and how long each piece has gone. Pure, from the profile.
//
// What counts, per gear, from every session linked to it (`gear: '<id>'`):
//   - an activity (lib/activities.js): its distance and its minutes. A removed one is a stamped
//     empty entry, no session, so it counts nothing.
//   - a workout: the distance of its finished cardio sets (lib/cardio-goals.js entryCardio, the
//     treadmill run in the same shoes) and the length of the session, the kit being worn for all
//     of it. A session longer than six hours adds no time, as a timer left running
//     (lib/lifetime.js); a removed workout is no longer in the list at all.
//   - the distance already on the gear when it was added (startKm).
// The wear is the wear: an exercise left out of statistics (lib/stats-exclude.js) still counts.
import { activitiesOf } from './activities.js'
import { entryCardio } from './cardio-goals.js'
import { workoutDuration } from './history.js'
import { LONGEST_MS } from './lifetime.js'
import { gearOf, gearIdOf } from './gear.js'

const round3 = v => Math.round(v * 1000) / 1000

/** A workout's link to gear, or null. */
export const workoutGear = w => gearIdOf(w?.gear)

/** `{ [gearId]: { km, min, n } }` over the linked sessions, without the distance gear came with. */
export function gearTotals(S) {
  const out = {}
  const add = (id, km, min) => {
    const o = out[id] || (out[id] = { km: 0, min: 0, n: 0 })
    o.km += km; o.min += min; o.n++
  }
  for (const a of activitiesOf(S)) {
    const id = gearIdOf(a.gear)
    if (id) add(id, a.km || 0, a.min)
  }
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    const id = workoutGear(w)
    if (!id) continue
    let km = 0
    for (const e of Array.isArray(w.entries) ? w.entries : []) km += entryCardio(e).km || 0
    const ms = workoutDuration(w)
    add(id, km, ms >= 60000 && ms <= LONGEST_MS ? Math.round(ms / 60000) : 0)
  }
  for (const o of Object.values(out)) o.km = round3(o.km)
  return out
}

/**
 * The gear list with its sums, in lib/gear.js gearOf's order: each `{ id, …gear, km, min, n }`,
 * `km` including the distance it came with, `min` the time it came with.
 */
export function gearSummary(S) {
  const list = gearOf(S)
  if (!list.length) return []
  const T = gearTotals(S)
  return list.map(g => {
    const t = T[g.id] || { km: 0, min: 0, n: 0 }
    return { ...g, km: round3((g.startKm || 0) + t.km), min: t.min + (g.startMin || 0), n: t.n }
  })
}
