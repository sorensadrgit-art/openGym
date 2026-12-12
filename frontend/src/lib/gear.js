// Gear (round 3, R13): running shoes, a bike, a wetsuit, with how far and how long they have gone
// and an expected life of your own ("612 of 700 km"). Ideas from Endurain's and Workout Tracker's
// gear lists, reimplemented from their descriptions; no code copied. Gear sync from Strava or
// Garmin is out of scope.
//
//   S.gear = { '<id>': { name, kind: 'shoes' | 'bike' | 'other', startKm?, lifeKm?, startMin?,
//                        lifeMin?, from?, sport?, retired?, _ts }, … }
//
// A stamped map like S.periodGoals (lib/sync-merge.js STAMPED_MAPS, api/sync-stamps.js the same):
// gear added on two devices both stays, and a removal, written as a stamped empty entry `{ _ts }`,
// wins over an older copy that still had it.
//
// Rulings:
//  - The link lives on the session, as `gear: '<id>'` on an activity (lib/activities.js) or a
//    workout: it travels with the session through every merge the session already has, and a
//    session without it is exactly what it was. Removing gear leaves the sessions alone: their
//    link then names nothing and counts nowhere.
//  - Distances are stored in km (startKm, the distance already on it when it was added; lifeKm,
//    the expected life), so a kg/lb or km/mi switch converts nothing. Screens show the profile's
//    distance unit. The expected life is the person's own number: no default, no verdict.
//  - A lifespan in hours rides beside the km one (startMin, lifeMin, in minutes), for the gear
//    whose wear is counted in hours rather than in distance. The minutes are what is stored, like
//    the sums in lib/gear-totals.js; the screens show hours. Both are optional, and an app from
//    before reads neither: it drops the fields it does not know, as it always did.
//  - A default per sport (`sport`): new activities of that sport get the gear, from the day it is
//    in use (`from`), so an import of last year's runs does not land on this year's shoes. One
//    default per sport: setting one takes it from the gear that had it. Retired gear is never a
//    default and is not offered for new links, but keeps its sessions and totals.
//  - The sums are lib/gear-totals.js; this module reads nothing but the map, so lib/activities.js
//    can fill in the default on import without an import cycle.
// Pure.

export const GEAR_KINDS = ['shoes', 'bike', 'other']
export const GEAR_LABEL = { shoes: 'Shoes', bike: 'Bike', other: 'Other gear' }
export const GEAR_ICON = { shoes: 'figureRun', bike: 'bike', other: 'kettlebell' }
export const GEAR_NAME_MAX = 40
export const GEAR_KM_MAX = 100000 // exclusive
export const GEAR_MIN_MAX = 10000000 // exclusive, minutes
export const GEAR_MAX = 40

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/
const realDay = v => {
  if (typeof v !== 'string' || !ISO.test(v)) return false
  const d = new Date(v + 'T12:00:00')
  return d.getFullYear() === +v.slice(0, 4) && d.getMonth() + 1 === +v.slice(5, 7) && d.getDate() === +v.slice(8, 10)
}
const kmOf = v => {
  const n = Number(v)
  return n > 0 && n < GEAR_KM_MAX ? Math.round(n * 1000) / 1000 : 0
}
// Minutes, whole ones: the hours life is stored as minutes, as the sums in lib/gear-totals.js
// count them.
const minOf = v => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 && n < GEAR_MIN_MAX ? Math.round(n) : 0
}

/** A link to gear: a plain id (letters, digits, `.`, `_`, `-`), or null. */
export const gearIdOf = v => (typeof v === 'string' && /^[\w.-]{1,40}$/.test(v) && !(v in Object.prototype) ? v : null)

/** One stored entry read back, `{ name, kind, startKm?, lifeKm?, startMin?, lifeMin?, from?, sport?, retired? }`, or null. */
export function readGear(e) {
  if (!isMap(e)) return null
  const name = typeof e.name === 'string' ? e.name.trim().slice(0, GEAR_NAME_MAX).trim() : ''
  if (!name) return null
  const startKm = kmOf(e.startKm), lifeKm = kmOf(e.lifeKm)
  const startMin = minOf(e.startMin), lifeMin = minOf(e.lifeMin)
  // A sport is one of lib/activities.js SPORTS; checked by shape here (no import, see above), so an
  // unknown one simply never matches a session.
  const sport = typeof e.sport === 'string' && /^[a-z]{2,16}$/.test(e.sport) ? e.sport : null
  return {
    name, kind: GEAR_KINDS.includes(e.kind) ? e.kind : 'other',
    ...(startKm ? { startKm } : {}),
    ...(lifeKm ? { lifeKm } : {}),
    ...(startMin ? { startMin } : {}),
    ...(lifeMin ? { lifeMin } : {}),
    ...(realDay(e.from) ? { from: e.from } : {}),
    ...(sport ? { sport } : {}),
    ...(e.retired === true ? { retired: true } : {}),
  }
}

/** The profile's gear, `[{ id, … }]`: in use first, then retired, the newest first within each. */
export function gearOf(S) {
  const map = isMap(S?.gear) ? S.gear : {}
  const out = []
  for (const [id, e] of Object.entries(map)) {
    const g = gearIdOf(id) && readGear(e)
    if (g) out.push({ id, ...g })
  }
  return out.sort((a, b) => (a.retired ? 1 : 0) - (b.retired ? 1 : 0) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
}

/** The gear a session may be linked to: what is in use, and `current` when it is linked already. */
export const gearChoices = (S, current = null) => gearOf(S).filter(g => !g.retired || g.id === current)

/**
 * `map` with gear `id` set, or cleared with `gear` null (a stamped empty entry). A default sport
 * is taken from any other gear that had it, stamped too, so the change syncs.
 */
export function withGear(map, id, gear, now = Date.now()) {
  const base = isMap(map) ? map : {}
  const g = gear ? readGear(gear) : null
  const out = { ...base }
  if (g?.sport) {
    for (const [k, e] of Object.entries(base)) {
      const other = k !== id && readGear(e)
      if (other && other.sport === g.sport) { const { sport, ...rest } = other; out[k] = { ...rest, _ts: now } }
    }
  }
  out[id] = g ? { ...g, _ts: now } : { _ts: now }
  return out
}

let seq = 0
/** A new id: the time it was made, so the list keeps the newest first. */
export const newGearId = (now = Date.now()) => 'g' + Math.max(0, Math.round(now)).toString(36).padStart(9, '0') + (seq++ % 1296).toString(36).padStart(2, '0')

/**
 * The gear a new session of `sport` on day `d` gets: in use, that sport's default, and in use by
 * then. Two devices can each pick one before they sync; the one set last wins.
 */
export function defaultGearFor(S, sport, d) {
  if (!sport) return null
  let best = null, bestTs = -1
  for (const [id, e] of Object.entries(isMap(S?.gear) ? S.gear : {})) {
    const g = gearIdOf(id) && readGear(e)
    if (!g || g.retired || g.sport !== sport || (g.from && d && d < g.from)) continue
    const ts = Number(e._ts) || 0
    if (ts > bestTs || (ts === bestTs && id > best)) { best = id; bestTs = ts }
  }
  return best
}

/** `a` (a new activity, `{ d, sport, … }`) with its sport's default gear when it names none. */
export function withDefaultGear(S, a) {
  if (!a || gearIdOf(a.gear)) return a
  const id = defaultGearFor(S, a.sport, a.d)
  return id ? { ...a, gear: id } : a
}
