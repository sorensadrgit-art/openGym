// An Android Health Connect export as health records (N23 step 7, lib/health-records.js).
// Settings, Health Connect, Export data writes a zip holding health_connect_export.db: a copy of
// the phone's Health Connect database (AOSP packages/modules/HealthFitness, ExportManager), read
// here with lib/sqlite-read.js. Its layout, from the AOSP storage helpers:
//
//   every record table   row_id, uuid (16 bytes), app_info_id → application_info_table.package_name,
//                        client_record_id; an interval adds start_time, end_time (epoch ms) and
//                        start_zone_offset, end_zone_offset (seconds); an instant time, zone_offset
//   exercise_session_record_table  exercise_type (ExerciseSessionType), title
//   exercise_laps_table            parent_key → the session's row_id, lap_start_time, lap_end_time
//                                  (epoch ms), lap_length (metres, optional): ExerciseLap (R12).
//                                  The table and column names follow AOSP's pattern for a
//                                  session's child rows (sleep_stages_table, stage_start_time…)
//                                  and are not yet checked against a real export (D17): a
//                                  database without this table reads as before, with no laps.
//   heart_rate_record_series_table beats_per_minute, epoch_millis (samples, under a parent record)
//   distance_record_table          distance in metres
//   active_ / total_calories_burned_record_table  energy in small calories (1000 to a kcal)
//   steps_record_table             count
//   resting_heart_rate_record_table beats_per_minute
//   heart_rate_variability_rmssd_record_table heart_rate_variability_millis
//   sleep_session_record_table + sleep_stages_table (stage_type, stage_start_time, stage_end_time)
//   weight_record_table            weight in grams
//   body_fat_record_table          percentage, 0 to 100
//
// A session gets the id the phone's Health Connect sync gave it before the native app was removed
// (lib/activities.js healthActivityId, source 'hc', the record's uuid), so a run read both ways
// is one entry. Kept out, as that sync kept them out: openGym's own records, strength, gym
// machines, walks, anything under five minutes. A day is the date where the record was made (its
// zone offset), not this device's.
import { NOT_ACTIVITY, healthActivityId, isOwnRecord, LAPS_MAX } from './activities.js'
import { sleepByDay } from './vitals.js'
import { cleanVital } from './health-records.js'

// Health Connect's exercise types (android.health.connect.datatypes.ExerciseSessionType, the
// values stored in the database) to the sports lib/activities.js knows, as the phone sync mapped
// them, plus 'strength', 'gym' and 'walk', which stay out. Anything else is 'other'.
const HC_SPORT = {}
const sport = (name, ...types) => { for (const t of types) HC_SPORT[t] = name }
sport('run', 33)
sport('ride', 4)
sport('swim', 48, 49)
sport('hike', 21, 40)
sport('row', 31, 25)
sport('ski', 38, 39, 23, 37)
sport('football', 41)
sport('racket', 51, 1, 43, 50, 28)
sport('ball', 3, 52, 19, 32, 22, 30, 2, 42, 9, 13, 14, 54, 15)
sport('climb', 29)
sport('fight', 7, 24, 12)
sport('yoga', 57, 27)
sport('dance', 10)
sport('walk', 53, 56)
sport('strength', 45, 55, 8)
sport('gym', 34, 5, 60, 61, 59, 44, 20, 6, 11, 46, 17)

// Sleep stage types (SleepSessionRecord.StageType): asleep in any stage, or awake in any way.
const ASLEEP = new Set([2, 4, 5, 6])
const AWAKE = new Set([1, 3, 7])

const RECORD_TABLES = ['exercise_session_record_table', 'steps_record_table', 'weight_record_table', 'sleep_session_record_table', 'resting_heart_rate_record_table']

/** Whether an opened database is a Health Connect one. */
export const isHealthConnectDb = db => db.has('application_info_table') && RECORD_TABLES.some(t => db.has(t))

const p2 = n => String(n).padStart(2, '0')
// The date and time where the record was made: the instant moved by its zone offset, read as UTC.
const wall = (ms, off) => {
  const x = new Date(ms + (Number(off) || 0) * 1000)
  return { d: `${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())}`, hm: `${p2(x.getUTCHours())}:${p2(x.getUTCMinutes())}` }
}
// An instant this device's clock reads as the record's own wall time (lib/vitals.js sleepByDay
// reads hours on this device's clock).
const asLocal = (ms, off) => { const w = ms + (Number(off) || 0) * 1000; return w + new Date(w).getTimezoneOffset() * 60000 }
const uuidText = u => {
  if (!(u instanceof Uint8Array) || u.length !== 16) return ''
  const h = Array.from(u, b => b.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : NaN)

/** The records of an opened Health Connect database: { records, skipped, source }. */
export function healthConnectRecords(db) {
  const rows = (table, cols) => (db.has(table) ? db.rows(table, cols) : [])
  const apps = new Map()
  for (const r of rows('application_info_table', ['row_id', 'package_name'])) apps.set(r.row_id, r.package_name)
  let skipped = 0

  // Sessions.
  const sessions = []
  const rowOf = new Map()
  for (const r of rows('exercise_session_record_table', ['row_id', 'uuid', 'app_info_id', 'client_record_id', 'start_time', 'start_zone_offset', 'end_time', 'exercise_type', 'title'])) {
    const start = num(r.start_time), end = num(r.end_time)
    const sp = HC_SPORT[r.exercise_type] || 'other'
    const min = Math.round((end - start) / 60000)
    if (isOwnRecord({ clientId: r.client_record_id, origin: apps.get(r.app_info_id) }) || NOT_ACTIVITY.has(sp)
      || !(start > 0) || !(end > start) || !(min >= 5)) { skipped++; continue }
    const s = { kind: 'session', source: 'healthconnect', id: healthActivityId({ id: uuidText(r.uuid) || `${start}|${sp}` }, 'hc'), start, end, min, sport: sp }
    // Its day where it was recorded, not on this device's clock.
    if (r.start_zone_offset != null) s.d = wall(start, r.start_zone_offset).d
    if (typeof r.title === 'string' && r.title.trim()) s.title = r.title.trim()
    sessions.push(s)
    rowOf.set(r.row_id, s)
  }
  // Laps (R12, lib/activities.js `laps`): those inside their session, by start, two or more and at
  // most LAPS_MAX; a lap's distance only where Health Connect has its length.
  const lapsBy = new Map()
  for (const r of rows('exercise_laps_table', ['parent_key', 'lap_start_time', 'lap_end_time', 'lap_length'])) {
    const s = rowOf.get(r.parent_key), a = num(r.lap_start_time), b = num(r.lap_end_time)
    if (!s || !(a >= s.start) || !(b <= s.end) || !(b - a >= 1000)) continue
    if (!lapsBy.has(s)) lapsBy.set(s, [])
    lapsBy.get(s).push({ a, b, m: num(r.lap_length) })
  }
  for (const [s, list] of lapsBy) {
    if (list.length < 2 || list.length > LAPS_MAX) continue
    s.laps = list.sort((x, y) => x.a - y.a).map(l => ({
      o: Math.round((l.a - s.start) / 1000), s: Math.round((l.b - l.a) / 1000), ...(l.m >= 1 ? { m: Math.round(l.m) } : {}),
    }))
  }
  if (sessions.length) {
    // Distance and calories: the records inside the session, added up per app; the app with the
    // most wins, so the watch and the phone app writing the same run do not count it twice.
    const within = (table, col, scale) => {
      const by = sessions.map(() => new Map())
      for (const r of rows(table, ['app_info_id', 'start_time', 'end_time', col])) {
        const a = num(r.start_time), b = num(r.end_time), v = num(r[col])
        if (!(v > 0)) continue
        sessions.forEach((s, i) => {
          if (a >= s.start - 60e3 && b <= s.end + 60e3) by[i].set(r.app_info_id, (by[i].get(r.app_info_id) || 0) + v)
        })
      }
      return by.map(m => (m.size ? Math.max(...m.values()) * scale : 0))
    }
    const km = within('distance_record_table', 'distance', 0.001)
    // Active calories where a run has them, else its total, run by run.
    const active = within('active_calories_burned_record_table', 'energy', 0.001)
    const total = within('total_calories_burned_record_table', 'energy', 0.001)
    const kcal = active.map((v, i) => (v > 0 ? v : total[i]))
    // Heart rate: the samples over the session.
    const hr = []
    for (const r of rows('heart_rate_record_series_table', ['beats_per_minute', 'epoch_millis'])) {
      const t = num(r.epoch_millis), v = num(r.beats_per_minute)
      if (t > 0 && v >= 25 && v <= 250) hr.push([t, v])
    }
    hr.sort((a, b) => a[0] - b[0])
    const first = t => { let lo = 0, hi = hr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (hr[m][0] < t) lo = m + 1; else hi = m } return lo }
    sessions.forEach((s, i) => {
      if (km[i] > 0) s.km = Math.round(km[i] * 1000) / 1000
      if (kcal[i] > 0) s.kcal = Math.round(kcal[i])
      let sum = 0, n = 0, max = 0
      for (let j = first(s.start); j < hr.length && hr[j][0] <= s.end; j++) { sum += hr[j][1]; n++; if (hr[j][1] > max) max = hr[j][1] }
      if (n) s.hr = { avg: Math.round(sum / n), max }
    })
  }

  // Vitals, per day where they were recorded.
  const days = {}
  const put = (d, k, v) => { (days[d] = days[d] || {})[k] = v }
  const steps = {}
  for (const r of rows('steps_record_table', ['app_info_id', 'start_time', 'start_zone_offset', 'count'])) {
    const n = num(r.count)
    if (!(n > 0) || !(num(r.start_time) > 0)) continue
    const { d } = wall(r.start_time, r.start_zone_offset)
    const day = steps[d] = steps[d] || new Map()
    day.set(r.app_info_id, (day.get(r.app_info_id) || 0) + n)
  }
  for (const [d, by] of Object.entries(steps)) put(d, 'steps', Math.max(...by.values()))
  const rhr = {}
  for (const r of rows('resting_heart_rate_record_table', ['time', 'zone_offset', 'beats_per_minute'])) {
    const t = num(r.time), v = num(r.beats_per_minute)
    if (!(t > 0) || !(v > 0)) continue
    const { d } = wall(t, r.zone_offset)
    if (!rhr[d] || t >= rhr[d].t) rhr[d] = { t, v }
  }
  for (const [d, { v }] of Object.entries(rhr)) put(d, 'rhr', v)
  const hrv = {}
  for (const r of rows('heart_rate_variability_rmssd_record_table', ['time', 'zone_offset', 'heart_rate_variability_millis'])) {
    const t = num(r.time), v = num(r.heart_rate_variability_millis)
    if (!(t > 0) || !(v > 0)) continue
    const x = hrv[wall(t, r.zone_offset).d] = hrv[wall(t, r.zone_offset).d] || { sum: 0, n: 0 }
    x.sum += v; x.n++
  }
  for (const [d, { sum, n }] of Object.entries(hrv)) { put(d, 'hrv', sum / n); put(d, 'hrvKind', 'rmssd') }
  // Sleep: each session is time in bed; its stages say asleep or awake (lib/vitals.js sleepByDay).
  const nights = new Map()
  const sleep = []
  for (const r of rows('sleep_session_record_table', ['row_id', 'start_time', 'end_time', 'end_zone_offset'])) {
    const s = num(r.start_time), e = num(r.end_time)
    if (!(s > 0) || !(e > s)) continue
    // One shift for the whole night, read at its end: the stretches keep their real lengths even
    // when this device's clock changes during the night.
    const shift = asLocal(e, r.end_zone_offset) - e
    nights.set(r.row_id, shift)
    sleep.push({ s: s + shift, e: e + shift, a: 2 })
  }
  for (const r of rows('sleep_stages_table', ['parent_key', 'stage_start_time', 'stage_end_time', 'stage_type'])) {
    if (!nights.has(r.parent_key)) continue
    const a = ASLEEP.has(r.stage_type) ? 0 : AWAKE.has(r.stage_type) ? 1 : -1
    const s = num(r.stage_start_time), e = num(r.stage_end_time)
    if (a >= 0 && s > 0 && e > s) { const shift = nights.get(r.parent_key); sleep.push({ s: s + shift, e: e + shift, a }) }
  }
  for (const [d, min] of Object.entries(sleepByDay(sleep))) put(d, 'sleepMin', min)
  const vitals = []
  for (const d of Object.keys(days).sort()) {
    const v = cleanVital(days[d])
    if (v) vitals.push({ kind: 'vital', source: 'healthconnect', d, ...v })
  }

  // Weigh-ins and body fat.
  const weights = []
  for (const r of rows('weight_record_table', ['time', 'zone_offset', 'weight'])) {
    const t = num(r.time), g = num(r.weight)
    if (!(t > 0) || !(g > 0)) continue
    const { d, hm } = wall(t, r.zone_offset)
    weights.push({ kind: 'weight', source: 'healthconnect', d, at: hm, kg: Math.round(g) / 1000 })
  }
  weights.sort((a, b) => (a.d + a.at < b.d + b.at ? -1 : 1))
  const fat = {}
  for (const r of rows('body_fat_record_table', ['time', 'zone_offset', 'percentage'])) {
    const t = num(r.time), pct = num(r.percentage)
    if (!(t > 0) || !(pct > 0)) continue
    const { d } = wall(t, r.zone_offset)
    if (!fat[d] || t >= fat[d].t) fat[d] = { t, pct: Math.round(pct * 10) / 10 }
  }
  const fats = Object.keys(fat).sort().map(d => ({ kind: 'bodyFat', source: 'healthconnect', d, pct: fat[d].pct }))

  sessions.sort((a, b) => a.start - b.start)
  const out = sessions.map(({ end, ...s }) => s)
  return { records: [...out, ...vitals, ...weights, ...fats], skipped, source: 'healthconnect' }
}
