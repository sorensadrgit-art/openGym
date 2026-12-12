// N23: one model for everything a watch or a health app hands over (docs/research/N23_HEALTH_WATCH_AUDIT.md).
// Every adapter (a FIT file, GPX or TCX, an Apple Health export, a CSV, Health Connect or
// Gadgetbridge) reads its file into plain records; this module previews them and writes them into
// the stores the app already keeps. No parallel store for anything that has one:
//
//   { kind: 'session', id, source, start (ms), d?, timeless?, min | durS, sport, km?, hr?: { avg, max }, kcal?, laps?, title? }
//       → S.activities (lib/activities.js), its id the adapter's, so a file read twice is one entry
//   { kind: 'workout', source, workout, customEx? }   strength sets (a FIT `set` list, O9)
//       → S.workouts, the way an import from another app goes (lib/import-csv.js mergeImport)
//   { kind: 'weight', source, d, at?, kg }            → S.bodyweight (lib/weigh-ins.js)
//   { kind: 'bodyFat', source, d, pct }               → S.measurements, that day's bodyFat
//   { kind: 'vital', source, d, rhr?, hrv?, hrvKind?, sleepMin?, steps? }
//       → S.vitals, one stamped entry per day (below)
//
// `source` is where it came from (activities.js VIA). Nothing here reads a file or the network.
//
// S.vitals (a STAMPED_MAPS map, synced like S.activities):
//
//   { '2026-12-07': { rhr: 52, hrv: 61, hrvKind: 'rmssd', sleepMin: 431, steps: 9120, src: 'fit', _ts } }
//
// A day the user removed is a stamped empty entry and an import never brings it back. A day moved
// to this device only (S.vitalsLocal, the "Keep vitals on this device only" switch) is cleared the
// same way but marked `local: 1`, so a device that has no local copy can still import it. With the
// switch on, imports write into the caller's local map instead (`opts.local`), which the store keeps
// in this browser's storage and never sends; vitalsStore reads both.
import { readActivity, SPORTS } from './activities.js'
import { mergeImport, importHasWeighIn } from './import-csv.js'
import { convertBodyWeight } from './units.js'
import { RHR_RANGE, HRV_RANGE, STEPS_MAX, SLEEP_MAX_MIN } from './vitals.js'

export const RECORD_KINDS = ['session', 'workout', 'weight', 'bodyFat', 'vital']
const ISO = /^\d{4}-\d{2}-\d{2}$/
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const WEIGHT_KG = [20, 400]
const FAT_PCT = [2, 70]
const VITAL_KEYS = ['rhr', 'hrv', 'sleepMin', 'steps']
const p2 = n => String(n).padStart(2, '0')
const localDay = ms => { const x = new Date(ms); return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}` }
const within = (v, [lo, hi]) => v >= lo && v <= hi

/** The plausible values of one day's vitals, rounded, or null when none is. */
export function cleanVital(v) {
  if (!isMap(v)) return null
  const out = {}
  const n = k => Math.round(Number(v[k]))
  if (within(n('rhr'), RHR_RANGE)) out.rhr = n('rhr')
  if (within(n('hrv'), HRV_RANGE)) {
    out.hrv = n('hrv')
    if (v.hrvKind === 'rmssd' || v.hrvKind === 'sdnn') out.hrvKind = v.hrvKind
  }
  if (n('sleepMin') > 0 && n('sleepMin') <= SLEEP_MAX_MIN) out.sleepMin = n('sleepMin')
  if (n('steps') > 0 && n('steps') <= STEPS_MAX) out.steps = n('steps')
  return Object.keys(out).length ? out : null
}

const hasVitals = e => isMap(e) && VITAL_KEYS.some(k => Number(e[k]) > 0)
// A stamped clear the user made (not one the device-only switch made).
const removed = e => isMap(e) && !hasVitals(e) && !e.local

/** A record checked and put in its stored shape, or null when it is not one. */
function cleanRecord(r) {
  if (!isMap(r) || !RECORD_KINDS.includes(r.kind)) return null
  const source = typeof r.source === 'string' ? r.source : ''
  if (r.kind === 'session') {
    const start = Number(r.start)
    const min = r.min != null ? Number(r.min) : Number(r.durS) / 60
    if (typeof r.id !== 'string' || !r.id || !(start > 0)) return null
    const a = readActivity({
      // The day the source recorded it on when it says (a watch abroad), else this device's day.
      d: ISO.test(String(r.d || '')) ? r.d : localDay(start), sport: SPORTS.includes(r.sport) ? r.sport : 'other', min: Math.round(min), ...(r.timeless ? {} : { at: start }),
      km: r.km, hr: r.hr, kcal: r.kcal, laps: r.laps, title: r.title, via: source, src: 'import',
    })
    return a ? { kind: 'session', id: r.id, d: a.d, activity: a } : null
  }
  if (r.kind === 'workout') {
    const w = r.workout
    if (!isMap(w) || !ISO.test(String(w.d || '')) || !Array.isArray(w.entries)) return null
    return { kind: 'workout', d: w.d, workout: w, customEx: Array.isArray(r.customEx) ? r.customEx : [] }
  }
  if (!ISO.test(String(r.d || ''))) return null
  if (r.kind === 'weight') {
    const kg = Number(r.kg)
    if (!within(kg, WEIGHT_KG)) return null
    const at = /^\d{2}:\d{2}$/.test(String(r.at || '')) ? r.at : null
    return { kind: 'weight', d: r.d, at, kg, source }
  }
  if (r.kind === 'bodyFat') {
    const pct = Math.round(Number(r.pct) * 10) / 10
    return within(pct, FAT_PCT) ? { kind: 'bodyFat', d: r.d, pct, source } : null
  }
  const v = cleanVital(r)
  return v ? { kind: 'vital', d: r.d, values: v, source } : null
}

const weighInOf = (rec, unit, now) => ({ d: rec.d, at: rec.at, w: convertBodyWeight(rec.kg, 'kg', unit === 'lb' ? 'lb' : 'kg'), t: now, src: 'import' })

// What a vital record would make of a day's entry: the new entry, or null when nothing changes.
function nextVital(cur, rec) {
  if (removed(cur)) return null
  const live = hasVitals(cur) ? cur : {}
  const next = { ...live, ...rec.values }
  if (rec.values.hrv && !rec.values.hrvKind) delete next.hrvKind
  const changed = Object.keys(rec.values).some(k => live[k] !== rec.values[k]) || (live.hrvKind && !next.hrvKind)
  if (!changed) return null
  delete next._ts
  delete next.local
  return { ...next, src: rec.source || live.src || 'import' }
}

// The same session read from two places (a Garmin file and Health Connect's copy of it) has two
// ids. It is one session when the starts are at most two minutes apart and the lengths about the
// same; the sport is not compared, since each source names sports its own way. An activity logged
// by hand has no start time and never matches.
const SAME_START_MS = 2 * 60e3
const sameSession = (a, b) => Math.abs(a.at - b.at) <= SAME_START_MS && Math.abs(a.min - b.min) <= Math.max(5, 0.25 * Math.max(a.min, b.min))
function sessionTimes(S) {
  const out = []
  for (const a of Object.values(isMap(S?.activities) ? S.activities : {})) {
    if (isMap(a) && Number(a.at) > 0 && Number(a.min) > 0) out.push({ at: Number(a.at), min: Number(a.min) })
  }
  return out
}
// Whether `r` (a clean session record) adds a session: a new id that matches no session in `seen`,
// which it then joins.
function newSession(S, r, seen) {
  if (Object.hasOwn(S?.activities || {}, r.id)) return false
  const t = { at: r.activity.at, min: r.activity.min }
  // A session with no start time (a CSV row with only a date) is new by its id alone.
  if (!(t.at > 0)) return true
  if (seen.some(s => sameSession(s, t))) return false
  seen.push(t)
  return true
}

const vitalsTarget = (S, local) => (S?.vitalsLocal === true && isMap(local) ? local : isMap(S?.vitals) ? S.vitals : {})

/**
 * What importing `records` would do, writing nothing: per kind { total, fresh }, the date range
 * of the records it can read ({ from, to }), and how many it skipped as unreadable.
 */
export function previewRecords(S, records, { local = null } = {}) {
  const kinds = {}
  let from = null, to = null, skipped = 0
  const vit = { ...vitalsTarget(S, local) }
  const fats = new Set((S?.measurements || []).map(m => m?.d))
  const lifts = new Set((S?.workouts || []).map(w => w?.d))
  const seen = sessionTimes(S)
  for (const raw of Array.isArray(records) ? records : []) {
    const r = cleanRecord(raw)
    if (!r) { skipped++; continue }
    const k = kinds[r.kind] = kinds[r.kind] || { total: 0, fresh: 0 }
    k.total++
    if (!from || r.d < from) from = r.d
    if (!to || r.d > to) to = r.d
    let fresh = false
    if (r.kind === 'session') fresh = newSession(S, r, seen)
    else if (r.kind === 'workout') { fresh = !lifts.has(r.d); lifts.add(r.d) }
    else if (r.kind === 'weight') fresh = !importHasWeighIn(S, weighInOf(r, S?.unit, 0))
    else if (r.kind === 'bodyFat') { fresh = !fats.has(r.d); fats.add(r.d) }
    else { const n = nextVital(vit[r.d], r); if (n) { fresh = true; vit[r.d] = n } }
    if (fresh) k.fresh++
  }
  return { kinds, from, to, skipped }
}

/**
 * The records written into S (mutated). Returns how many of each came in:
 * { activities, workouts, weights, measurements, vitals, local, usable } — `local` the device-only
 * vitals map, with this import's days in it, when S.vitalsLocal is on (else the map passed in);
 * `usable` how many records it could read at all, new or already here. 0 means nothing in it
 * could be kept (a 20-second track is no session), which is not the same as all of it being here
 * already: the upload address (lib/activity-inbox.js) keeps such a file for the person to see.
 */
export function importRecords(S, records, { now = Date.now(), local = null } = {}) {
  const clean = (Array.isArray(records) ? records : []).map(cleanRecord).filter(Boolean)
  const of = kind => clean.filter(r => r.kind === kind)
  const res = { activities: 0, workouts: 0, weights: 0, measurements: 0, vitals: 0, local, usable: clean.length }
  const seen = sessionTimes(S)

  const body = mergeImport(S, {
    kind: 'bodyweight',
    bodyweight: of('weight').map(r => weighInOf(r, S.unit, now)),
    measurements: of('bodyFat').map(r => ({ d: r.d, values: { bodyFat: r.pct }, other: [] })),
    activities: of('session').filter(r => newSession(S, r, seen)).map(r => ({ id: r.id, ...r.activity })),
  })
  res.weights = body.added || 0
  res.measurements = body.measurements || 0
  res.activities = body.activities || 0

  const lifts = of('workout')
  if (lifts.length) {
    if (!Array.isArray(S.workouts)) S.workouts = []
    if (!isMap(S.exWeights)) S.exWeights = {}
    const out = mergeImport(S, { kind: 'workouts', workouts: lifts.map(r => r.workout), customEx: lifts.flatMap(r => r.customEx), unmatchedNames: [] })
    res.workouts = out.added
  }

  const toLocal = S.vitalsLocal === true
  const map = toLocal ? { ...(isMap(local) ? local : {}) } : isMap(S.vitals) ? S.vitals : (S.vitals = {})
  for (const r of of('vital')) {
    const next = nextVital(map[r.d], r)
    if (!next) continue
    map[r.d] = { ...next, _ts: now }
    res.vitals++
  }
  if (toLocal) res.local = map
  return res
}

/**
 * The vitals in the shape lib/vitals.js reads ({ days: { iso: { sleepMin, rhr, hrv, steps } }, hrvKind }),
 * from S.vitals and the device-only map, or null when there are none.
 */
export function vitalsStore(S, local = null) {
  const days = {}
  const kinds = {}   // each day's HRV kind: SDNN and RMSSD are different measures, never averaged
  for (const src of [S?.vitals, local]) {
    if (!isMap(src)) continue
    for (const [d, e] of Object.entries(src)) {
      if (!ISO.test(d) || !hasVitals(e)) continue
      const v = {}
      for (const k of VITAL_KEYS) if (Number(e[k]) > 0) v[k] = Number(e[k])
      days[d] = { ...(days[d] || {}), ...v }
      if (v.hrv) kinds[d] = e.hrvKind === 'rmssd' || e.hrvKind === 'sdnn' ? e.hrvKind : null
    }
  }
  if (!Object.keys(days).length) return null
  // The latest reading's kind is the one shown; readings of another kind (or of none named,
  // against a named one) are left out, so the usual value is of the same measure.
  const last = Object.keys(kinds).sort().pop()
  const hrvKind = last ? kinds[last] : null
  for (const d of Object.keys(kinds)) if (kinds[d] !== hrvKind) delete days[d].hrv
  return { days, hrvKind }
}

/**
 * Turns "Keep vitals on this device only" on or off (S mutated, S.vitalsLocal set). On: every
 * synced day moves into the local map and is cleared in S.vitals with a stamp marked `local`, so
 * the server keeps no values. Off: the local days go back into S.vitals, stamped `now`, unless the
 * synced copy has a newer one or the day was removed since. Returns the new local map.
 */
export function moveVitals(S, local, toLocal, now = Date.now()) {
  const synced = isMap(S.vitals) ? S.vitals : (S.vitals = {})
  const mine = isMap(local) ? { ...local } : {}
  S.vitalsLocal = !!toLocal
  if (toLocal) {
    for (const [d, e] of Object.entries(synced)) {
      if (!hasVitals(e)) continue
      if (!(hasVitals(mine[d]) && Number(mine[d]._ts) > Number(e._ts))) mine[d] = { ...e }
      synced[d] = { _ts: now, local: 1 }
    }
    return mine
  }
  for (const [d, e] of Object.entries(mine)) {
    if (!hasVitals(e)) continue
    const cur = synced[d]
    // A newer synced copy wins, and so does a removal made since (not the clear this switch made).
    if ((hasVitals(cur) || removed(cur)) && Number(cur._ts) >= Number(e._ts)) continue
    const { _ts, local: _l, ...v } = e
    synced[d] = { ...v, _ts: now }
  }
  return {}
}
