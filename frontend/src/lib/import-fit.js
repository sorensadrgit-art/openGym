// Strength workouts from a Garmin .fit activity file (O9): the "set" messages a watch records
// in a strength activity, each with its reps, its weight in kilograms, when it started, how long
// it lasted, and an exercise category with a subtype (FIT profile, message 225). Rests are sets
// too, of type "rest", and are left out. The file is decoded with fit-file-parser (MIT), loaded
// only when a .fit file is picked, the way lib/addon-activity.js loads its reader; the sets
// become the rows lib/import-csv.js reads (via lib/import-apps.js), so matching, units, the
// summary and "Check and choose" are the same as for every other app.
//
// One file is one workout: it starts when the session started and lasts as long as the session.
// fit-file-parser names the category ("bench_press") but leaves the subtype a number, so the
// name comes from lib/fit-exercise-names.js, generated from the same FIT profile: subtype 1 of
// bench_press is "Barbell bench press", which the catalogue matcher then finds. A subtype the
// table does not know falls back to the category's own name; a set with no category at all is
// an "Unknown exercise", for you to name in "Check and choose".
import { FIT_EXERCISE_NAMES } from './fit-exercise-names.js'
import { workouts, localStamp } from './import-apps.js'

export const loadFitParser = () => import('fit-file-parser')

/** A FIT file starts with a 12- or 14-byte header that says ".FIT" at bytes 8 to 11. */
export function isFitBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
  return b.length >= 12 && (b[0] === 12 || b[0] === 14) && String.fromCharCode(b[8], b[9], b[10], b[11]) === '.FIT'
}

const human = s => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ')
const first = v => (Array.isArray(v) ? v[0] : v)

/** The name of a FIT set's exercise from its category (names) and category_subtype (numbers). */
export function fitExerciseName(category, subtype) {
  const cat = first(category)
  if (typeof cat !== 'string' || !cat || cat === 'unknown') return 'Unknown exercise'
  const n = first(subtype)
  const name = Number.isInteger(n) && n >= 0 ? (FIT_EXERCISE_NAMES[cat]?.split(' ')[n] || '') : ''
  return human(name || cat)
}

/** Decode the bytes of a .fit file, or { error: 'unrecognised' } when they are not one. */
export async function readFitFile(buffer) {
  if (!isFitBytes(buffer)) return { error: 'unrecognised' }
  const { default: FitParser } = await loadFitParser()
  try { return await new FitParser({ force: true, mode: 'list' }).parseAsync(buffer) } catch { return { error: 'unrecognised' } }
}

const ms = v => { const t = v instanceof Date ? v.getTime() : new Date(v ?? NaN).getTime(); return Number.isFinite(t) ? t : NaN }

/**
 * A decoded file (readFitFile) as an import: what parseImportFile returns for the other apps,
 * source 'Garmin'. `opts` as for parseImportFile.
 */
export function parseFit(fit, opts = {}) {
  if (!fit || fit.error) return { error: fit?.error || 'unrecognised' }
  const active = (fit.sets || []).filter(s => s && s.set_type !== 'rest')
  const session = (fit.sessions || [])[0]
  const startMs = Number.isFinite(ms(session?.start_time)) ? ms(session.start_time)
    : Math.min(...active.map(s => ms(s.start_time)).filter(Number.isFinite))
  const lenS = Number(session?.total_elapsed_time) || 0
  const date = localStamp(startMs)
  const endTime = date && lenS > 0 ? localStamp(startMs + lenS * 1000) : ''
  const rows = []
  for (const s of active) {
    const reps = Math.round(Number(s.repetitions) || 0)
    rows.push({
      date, endTime, session: date, exercise: fitExerciseName(s.category, s.category_subtype),
      reps: reps || '', weight: Number(s.weight) > 0 ? Number(s.weight) : 0, weightUnit: 'kg',
      // Every set has a duration; it is the set itself only for a hold, which has no reps.
      seconds: reps ? '' : Math.round(Number(s.duration) || 0) || '',
    })
  }
  if (!date) return workouts([], 'Garmin', opts)
  return workouts(rows, 'Garmin', opts)
}
