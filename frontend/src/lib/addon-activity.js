// Imports a user's activity file entirely in this browser. Preview first; an explicit confirm
// saves a cardio activity into S.activities through the existing mergeImportedActivities path
// (ADR 0001/0002: activity imports write upstream S.activities, never a parallel store, never
// S.workouts). It never uploads the file. Strength sets/reps are not converted here.
import { readActivity, SPORTS } from './activities.js'
import { hashId } from './weigh-ins.js'
import { localDay } from './nutrition/entry.js'

const LIMIT = 15 * 1024 * 1024
const KINDS = new Set(['gpx', 'tcx', 'fit'])

export function fileProblem(file) {
  const name = String(file?.name || '')
  const extension = name.split('.').pop().toLowerCase()
  if (!KINDS.has(extension)) return 'Choose a GPX, TCX or FIT activity file'
  if (!Number.isFinite(file?.size) || file.size === 0) return 'The activity file is empty'
  if (file.size > LIMIT) return 'Choose a file no larger than 15 MB'
  return null
}

const metric = value => {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}
const amount = (activity, method) => {
  try { return metric(activity?.[method]?.()?.getValue?.()) } catch { return null }
}
const round = (v, places) => v == null ? null : +v.toFixed(places)

// sports-lib sport names → the app's sport vocabulary (lib/activities.js SPORTS). Unknown is
// 'other', shown honestly in the preview; never a silent guess at a specific sport.
const SPORT_MAP = {
  running: 'run', run: 'run', jogging: 'run', trail_running: 'run',
  cycling: 'ride', ride: 'ride', bike: 'ride', biking: 'ride', mountain_biking: 'ride', gravel_cycling: 'ride',
  swimming: 'swim', swim: 'swim', open_water_swimming: 'swim',
  hiking: 'hike', hike: 'hike',   // walking maps to 'other': the health import path drops walks, so we do not guess it into hike
  rowing: 'row', row: 'row', indoor_rowing: 'row',
  skiing: 'ski', ski: 'ski', alpine_skiing: 'ski', cross_country_skiing: 'ski', snowboarding: 'ski',
  football: 'football', soccer: 'football', american_football: 'football',
  tennis: 'racket', racket: 'racket', badminton: 'racket', squash: 'racket', table_tennis: 'racket',
  basketball: 'ball', ball: 'ball', volleyball: 'ball', handball: 'ball', cricket: 'ball', baseball: 'ball',
  climbing: 'climb', climb: 'climb', rock_climbing: 'climb',
  boxing: 'fight', fight: 'fight', martial_arts: 'fight',
  yoga: 'yoga', pilates: 'yoga',
  dancing: 'dance', dance: 'dance',
}
const sportOf = raw => {
  const k = String(raw || '').toLowerCase().replace(/[\s-]+/g, '_').trim()
  return SPORT_MAP[k] || (SPORTS.includes(k) ? k : 'other')
}
const startDateOf = activity => {
  try {
    const sd = activity?.getStartDate?.()
    const value = sd instanceof Date ? sd : (sd?.getValue?.() ?? sd)
    const ms = value instanceof Date ? value.getTime() : new Date(value).getTime()
    return Number.isFinite(ms) && ms > 0 ? ms : null
  } catch { return null }
}
// sports-lib's GPX/TCX activities carry no getStartDate; the earliest trackpoint timestamp is the
// activity's start. Read it straight from the XML text (GPX <time>, TCX <Time>), chronological.
const firstXmlTime = text => {
  const m = String(text).match(/<(?:time|Time)>\s*([^<]+?)\s*<\/(?:time|Time)>/)
  if (!m) return null
  const ms = new Date(m[1].trim()).getTime()
  return Number.isFinite(ms) && ms > 0 ? ms : null
}

export async function previewActivityFile(file, {
  loadLibrary = () => import('@sports-alliance/sports-lib'),
  DOMParserCtor = globalThis.DOMParser
} = {}) {
  const problem = fileProblem(file)
  if (problem) throw new Error(problem)
  if (!DOMParserCtor) throw new Error('XML parser unavailable on this device')
  const { SportsLib } = await loadLibrary()
  const kind = file.name.split('.').pop().toUpperCase()
  let event, text = null
  if (kind === 'GPX') { text = await file.text(); event = await SportsLib.importFromGPX(text, DOMParserCtor) }
  else if (kind === 'TCX') {
    text = await file.text()
    const doc = new DOMParserCtor().parseFromString(text, 'application/xml')
    if (doc.querySelector?.('parsererror')) throw new Error('Invalid activity XML')
    event = await SportsLib.importFromTCX(doc)
  } else event = await SportsLib.importFromFit(await file.arrayBuffer())
  const activity = event?.getFirstActivity?.()
  if (!activity) throw new Error('No completed activity found in this file')
  const distanceM = amount(activity, 'getDistance')
  const seconds = amount(activity, 'getDuration')
  if (distanceM == null && seconds == null) throw new Error('No usable distance or duration in this activity')
  let sportRaw = ''
  try { const sp = activity.getSport?.(); sportRaw = String(sp?.getValue?.() ?? sp ?? '') } catch { /* sport stays other */ }
  return {
    kind, filename: String(file.name).slice(0, 120),
    distanceKm: round(distanceM == null ? null : distanceM / 1000, 2),
    durationMinutes: round(seconds == null ? null : seconds / 60, 1),
    distanceM, durationS: seconds, startedAt: startDateOf(activity) ?? (text ? firstXmlTime(text) : null), sport: sportOf(sportRaw),
    localOnly: true
  }
}

// A previewed activity as a stored S.activities candidate, or null when it has no usable duration.
// The id is stable (day|start|sport|minutes) so re-importing the same file never makes a second one;
// mergeImportedActivities also skips an id already present or removed. readActivity validates it.
export function activityFromPreview(result, { now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  if (!result || !(result.durationS > 0)) return null
  const at = result.startedAt > 0 ? result.startedAt : null
  const d = localDay(at ? new Date(at) : now, timeZone)
  const min = Math.round(result.durationS / 60)
  const sport = SPORTS.includes(result.sport) ? result.sport : 'other'
  const candidate = {
    d, sport, min,
    ...(result.distanceM > 0 ? { km: result.distanceM / 1000 } : {}),
    ...(at ? { at } : {}),
    title: String(result.filename || '').replace(/\.(gpx|tcx|fit)$/i, '').slice(0, 80),
    src: 'import',
  }
  const clean = readActivity(candidate)
  if (!clean) return null
  return { id: 'i' + hashId(`${d}|${at || ''}|${sport}|${clean.min}`), ...clean }
}
