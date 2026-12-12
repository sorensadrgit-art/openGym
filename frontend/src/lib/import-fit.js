// Strength workouts from a Garmin .fit activity file (O9): the "set" messages a watch records
// in a strength activity, each with its reps, its weight in kilograms, when it started, how long
// it lasted, and an exercise category with a subtype (FIT profile, message 225). Rests are sets
// too, of type "rest", and are left out. The file is decoded with lib/fit-decode.js (N23, written
// from the FIT protocol; it replaced fit-file-parser, whose output fitParserShape still gives, so
// parseFit reads the sets the same way: lib/fit-health.test.js compares the two on the same
// files); the sets become the rows lib/import-csv.js reads (via lib/import-apps.js), so matching,
// units, the summary and "Check and choose" are the same as for every other app.
//
// One file is one workout: it starts when the session started and lasts as long as the session.
// The category is a number named by lib/fit-exercise-names.js FIT_CATEGORY_NAMES ("bench_press")
// and the subtype an index into the same file's names, generated from the same FIT profile: subtype 1 of
// bench_press is "Barbell bench press", which the catalogue matcher then finds. A subtype the
// table does not know falls back to the category's own name; a set with no category at all is
// an "Unknown exercise", for you to name in "Check and choose".
import { FIT_EXERCISE_NAMES, FIT_CATEGORY_NAMES } from './fit-exercise-names.js'
import { workouts, localStamp } from './import-apps.js'
import { decodeFit } from './fit-decode.js'
import { FIT_EPOCH_OFFSET } from './fit-export.js'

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

const unix = fitSeconds => (fitSeconds + FIT_EPOCH_OFFSET) * 1000

/**
 * The sets and sessions parseFit reads, from decoded messages (lib/fit-decode.js), in the shape
 * fit-file-parser's list mode gave them: set_type, category names, category_subtype numbers,
 * repetitions, weight in kg, start_time as a Date, duration in s; a session's start_time and
 * total_elapsed_time.
 */
export function fitParserShape(decoded) {
  const msgs = decoded?.messages || []
  const sets = msgs.filter(m => m.global === 225).map(({ fields: f }) => {
    const s = {}
    if (f[5] != null) s.set_type = f[5] === 0 ? 'rest' : 'active'
    if (f[7] != null) s.category = [].concat(f[7]).map(c => FIT_CATEGORY_NAMES[c] || 'unknown')
    if (f[8] != null) s.category_subtype = [].concat(f[8])
    if (f[3] != null) s.repetitions = f[3]
    if (f[4] != null) s.weight = f[4] / 16
    if (f[6] != null) s.start_time = new Date(unix(f[6]))
    if (f[0] != null) s.duration = f[0] / 1000
    return s
  })
  const sessions = msgs.filter(m => m.global === 18).map(({ fields: f }) => ({
    ...(f[2] != null ? { start_time: new Date(unix(f[2])) } : {}),
    ...(f[7] != null ? { total_elapsed_time: f[7] / 1000 } : {}),
  }))
  return { sets, sessions }
}

/**
 * Decode the bytes of a .fit file, or { error } when they are not one ('unrecognised') or it is
 * damaged ('truncated', 'corrupt'). A damaged file is not imported in part: the sets before the
 * cut would land as that day's workout, and the whole file imported later would then be skipped.
 */
export async function readFitFile(buffer) {
  if (!isFitBytes(buffer)) return { error: 'unrecognised' }
  const decoded = decodeFit(buffer)
  return decoded.error ? { error: decoded.error } : fitParserShape(decoded)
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
