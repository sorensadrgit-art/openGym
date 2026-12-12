// A Gadgetbridge database export as health records (N23 step 7, lib/health-records.js).
// Gadgetbridge (the open Android companion for Xiaomi, Amazfit, Huawei, Garmin, PineTime,
// Bangle.js, Fossil and more) writes its whole database with Data management, Export DB; it is
// read here with lib/sqlite-read.js. The tables come from greenDAO (GBDaoGenerator.java): an
// entity MiBandActivitySample is the table MI_BAND_ACTIVITY_SAMPLE, a property heartRate the
// column HEART_RATE, and every sample table is keyed on (TIMESTAMP, DEVICE_ID), WITHOUT ROWID.
//
//   BASE_ACTIVITY_SUMMARY   one session each: START_TIME, END_TIME (ms), ACTIVITY_KIND or the
//                           user's OVERRIDE_ACTIVITY_KIND (ActivityKind.java), NAME; distance,
//                           heart rate and calories from SUMMARY_DATA (JSON) when it has them.
//                           The shape of SUMMARY_DATA's entries is read leniently (a number, or an
//                           object with a numeric `value`): unconfirmed against a real export, so a
//                           different shape loses only those extras, never the session.
//   *_ACTIVITY_SAMPLE       STEPS per minute: a day's total per table and device, the largest
//                           (the band and the watch both counting the same walk is one walk)
//   GARMIN_HEART_RATE_RESTING_SAMPLE, HUAMI_HEART_RATE_RESTING_SAMPLE  HEART_RATE, the day's last
//   GARMIN_HRV_SUMMARY_SAMPLE  LAST_NIGHT_AVERAGE (ms; Garmin's HRV is RMSSD)
//   GARMIN_SLEEP_STAGE_SAMPLE  STAGE (1 awake, 2 light, 3 deep, 4 REM), each timestamp the end of
//                           its stage (GarminSleepSessionProvider)
//   GENERIC_ / MI_SCALE_ / F8_WEIGHT_SAMPLE  WEIGHT_KG
//
// Kept out, as the other adapters keep them out: strength, gym machines, walks, sleep, anything
// under five minutes. Gadgetbridge stores instants without a zone, so a day is this device's.
// Some timestamps are seconds and some milliseconds; anything below 10^11 is taken as seconds.
import { NOT_ACTIVITY, readActivity } from './activities.js'
import { hashId } from './weigh-ins.js'
import { sleepByDay } from './vitals.js'
import { cleanVital } from './health-records.js'

// ActivityKind codes to sports; 'strength', 'gym' and 'walk' stay out, sleep and "not worn" too.
const GB_SPORT = new Map([
  [0x10, 'run'], [0x040000b1, 'run'], [0x040000f2, 'run'],
  [0x100, 'gym'], [0x040000b0, 'gym'], [0x800, 'gym'], [0x10000, 'gym'], [0x04000045, 'gym'], [0x1000, 'gym'],
  [0x20, 'walk'], [0x04000012, 'walk'], [0x040000b2, 'walk'],
  [0x80, 'ride'], [0x040000b3, 'ride'],
  [0x40, 'swim'], [0x400, 'swim'],
  [0x400000, 'hike'],
  [0x04000016, 'row'],
  [0x200000, 'strength'], [0x04000109, 'strength'],
])
const SLEEP_KINDS = new Set([0x2, 0x4, 0x01000000, 0x02000000, 0x8])
const WEIGHT_TABLES = ['GENERIC_WEIGHT_SAMPLE', 'MI_SCALE_WEIGHT_SAMPLE', 'F8_WEIGHT_SAMPLE']
const RESTING_TABLES = ['GARMIN_HEART_RATE_RESTING_SAMPLE', 'HUAMI_HEART_RATE_RESTING_SAMPLE']

/** Whether an opened database is a Gadgetbridge one. */
export const isGadgetbridgeDb = db => db.has('DEVICE') && (db.has('BASE_ACTIVITY_SUMMARY') || db.tableNames().some(t => /_ACTIVITY_SAMPLE$/.test(t)))

const p2 = n => String(n).padStart(2, '0')
const ms = t => (t < 1e11 ? t * 1000 : t)
const local = t => { const x = new Date(t); return { d: `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`, hm: `${p2(x.getHours())}:${p2(x.getMinutes())}` } }
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : NaN)

// A number from a SUMMARY_DATA entry: the entry itself, or its `value`.
const entry = (data, key) => {
  const e = data?.[key]
  const v = typeof e === 'number' ? e : Number(e?.value)
  return Number.isFinite(v) ? { v, unit: typeof e?.unit === 'string' ? e.unit : '' } : null
}

/** The records of an opened Gadgetbridge database: { records, skipped, source }. */
export function gadgetbridgeRecords(db) {
  const rows = (table, cols) => (db.has(table) ? db.rows(table, cols) : [])
  const cols = table => (db.has(table) ? db.columns(table) : [])
  let skipped = 0

  const sessions = []
  for (const r of rows('BASE_ACTIVITY_SUMMARY', ['NAME', 'START_TIME', 'END_TIME', 'ACTIVITY_KIND', 'OVERRIDE_ACTIVITY_KIND', 'SUMMARY_DATA'])) {
    const start = ms(num(r.START_TIME)), end = ms(num(r.END_TIME))
    const kind = num(r.OVERRIDE_ACTIVITY_KIND) > 0 ? r.OVERRIDE_ACTIVITY_KIND : num(r.ACTIVITY_KIND)
    const sport = GB_SPORT.get(kind) || 'other'
    const min = Math.round((end - start) / 60000)
    if (SLEEP_KINDS.has(kind) || NOT_ACTIVITY.has(sport) || !(start > 0) || !(end > start) || !(min >= 5)) { skipped++; continue }
    const a = readActivity({ d: local(start).d, sport, min, at: start, km: 0, src: 'import' })
    if (!a) { skipped++; continue }
    const s = { kind: 'session', source: 'gadgetbridge', id: 'i' + hashId(`gb|${start}|${end}`), start, min, sport }
    let data = null
    try { data = typeof r.SUMMARY_DATA === 'string' ? JSON.parse(r.SUMMARY_DATA) : null } catch { data = null }
    if (data && typeof data === 'object') {
      const dist = entry(data, 'distanceMeters')
      const km = dist ? dist.v * (dist.unit === 'km' ? 1 : 0.001) : 0
      if (km > 0) s.km = Math.round(km * 1000) / 1000
      const avg = entry(data, 'averageHR'), max = entry(data, 'maxHR')
      if (avg?.v > 0) s.hr = { avg: Math.round(avg.v), max: Math.round(max?.v > 0 ? max.v : avg.v) }
      const kcal = entry(data, 'active_calories')
      if (kcal?.v > 0) s.kcal = Math.round(kcal.v)
    }
    if (typeof r.NAME === 'string' && r.NAME.trim()) s.title = r.NAME.trim()
    sessions.push(s)
  }
  sessions.sort((a, b) => a.start - b.start)

  const days = {}
  const put = (d, k, v) => { (days[d] = days[d] || {})[k] = v }

  // Steps: per day, per table and device; the largest.
  const steps = {}
  for (const table of db.tableNames()) {
    if (!/_ACTIVITY_SAMPLE$/.test(table) || !cols(table).includes('STEPS')) continue
    for (const r of rows(table, ['TIMESTAMP', 'DEVICE_ID', 'STEPS'])) {
      const n = num(r.STEPS), t = num(r.TIMESTAMP)
      if (!(n > 0) || !(t > 0)) continue
      const { d } = local(ms(t))
      const key = table + '|' + r.DEVICE_ID
      const day = steps[d] = steps[d] || new Map()
      day.set(key, (day.get(key) || 0) + n)
    }
  }
  for (const [d, by] of Object.entries(steps)) put(d, 'steps', Math.max(...by.values()))

  const rhr = {}
  for (const table of RESTING_TABLES) {
    for (const r of rows(table, ['TIMESTAMP', 'HEART_RATE'])) {
      const t = ms(num(r.TIMESTAMP)), v = num(r.HEART_RATE)
      if (!(t > 0) || !(v > 0) || v >= 255) continue
      const { d } = local(t)
      if (!rhr[d] || t >= rhr[d].t) rhr[d] = { t, v }
    }
  }
  for (const [d, { v }] of Object.entries(rhr)) put(d, 'rhr', v)

  for (const r of rows('GARMIN_HRV_SUMMARY_SAMPLE', ['TIMESTAMP', 'LAST_NIGHT_AVERAGE'])) {
    const t = ms(num(r.TIMESTAMP)), v = num(r.LAST_NIGHT_AVERAGE)
    if (t > 0 && v > 0) { const { d } = local(t); put(d, 'hrv', v); put(d, 'hrvKind', 'rmssd') }
  }

  // Garmin sleep: a stage runs from the sample before it to its own timestamp. A gap of over six
  // hours is the day between two nights, not a stage.
  const stages = []
  for (const r of rows('GARMIN_SLEEP_STAGE_SAMPLE', ['TIMESTAMP', 'STAGE'])) {
    const t = ms(num(r.TIMESTAMP))
    if (t > 0) stages.push([t, num(r.STAGE)])
  }
  stages.sort((a, b) => a[0] - b[0])
  const sleep = []
  for (let i = 1; i < stages.length; i++) {
    const [s] = stages[i - 1], [e, stage] = stages[i]
    if (e - s > 6 * 3600e3) continue
    const a = stage >= 2 && stage <= 4 ? 0 : stage === 1 ? 1 : -1
    if (a >= 0) sleep.push({ s, e, a })
  }
  for (const [d, min] of Object.entries(sleepByDay(sleep))) put(d, 'sleepMin', min)

  const vitals = []
  for (const d of Object.keys(days).sort()) {
    const v = cleanVital(days[d])
    if (v) vitals.push({ kind: 'vital', source: 'gadgetbridge', d, ...v })
  }

  const weights = []
  for (const table of WEIGHT_TABLES) {
    for (const r of rows(table, ['TIMESTAMP', 'WEIGHT_KG'])) {
      const t = ms(num(r.TIMESTAMP)), kg = num(r.WEIGHT_KG)
      if (!(t > 0) || !(kg > 0)) continue
      const { d, hm } = local(t)
      weights.push({ kind: 'weight', source: 'gadgetbridge', d, at: hm, kg: Math.round(kg * 1000) / 1000 })
    }
  }
  weights.sort((a, b) => (a.d + a.at < b.d + b.at ? -1 : 1))

  return { records: [...sessions, ...vitals, ...weights], skipped, source: 'gadgetbridge' }
}
