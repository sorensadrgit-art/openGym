// A FIT file as health records (N23 step 2, lib/health-records.js). Read with lib/fit-decode.js,
// the field numbers and scales from the FIT profile:
//
//   session (18)            one 'session' record each: start_time 2, sport 5, sub_sport 6,
//                           total_elapsed_time 7 (ms), total_timer_time 8, total_distance 9 (cm),
//                           total_calories 11, avg/max heart rate 16/17. No session: the records
//                           (20: heart rate 3, distance 5) make one.
//   lap (19)                a session's laps, two or more kept on the activity (R12): start_time 2,
//                           total_elapsed_time 7, total_timer_time 8 (ms), total_distance 9 (cm),
//                           total_calories 11, avg_heart_rate 15, total_ascent 21 (m); a lap is
//                           the session's when it starts inside it
//   set (225)               strength sets (O9): a 'workout' record, read the way lib/import-fit.js
//                           always read them (its fitParserShape feeds its parseFit), and no session
//   monitoring (55)         steps: cycles 3 of the walking (6) and running (1) activity types
//                           (activity_type 5, or the low bits of current_activity_type_intensity
//                           24), counted up from midnight, so a day's steps are the highest count
//                           of each; timestamp 253 or timestamp_16 26
//   monitoring_hr_data (211) resting heart rate: current_day_resting_heart_rate 1, else 0
//   hrv_status_summary (370) last_night_average 1 (ms, scale 128): Garmin's HRV is an RMSSD
//   sleep_level (275)       each a level from its timestamp to the next one's: light, deep and REM
//                           are asleep, awake is not (lib/vitals.js sleepByDay)
//   weight_scale (30)       weight 0 (kg, scale 100), percent_fat 1 (scale 100)
//   monitoring_info (103)   local_timestamp 0 against timestamp 253: the watch's own time zone,
//                           so a day is the day on the wrist; without it, this device's
//
// A session's id is the one lib/addon-activity.js gave the same file ('i' + the file's
// fingerprint), so a run imported before N23 is not imported twice.
import { decodeFit } from './fit-decode.js'
import { FIT_EPOCH_OFFSET } from './fit-export.js'
import { parseFit, fitParserShape } from './import-fit.js'
import { fingerprint } from './addon-activity.js'
import { hashId } from './weigh-ins.js'
import { sleepByDay } from './vitals.js'
import { LAPS_MAX, activityTitle } from './activities.js'

const MSG = { session: 18, lap: 19, record: 20, set: 225, monitoring: 55, monitoringInfo: 103, restingHr: 211, hrvStatus: 370, sleep: 275, weight: 30 }
const unix = fitSeconds => (fitSeconds + FIT_EPOCH_OFFSET) * 1000
const p2 = n => String(n).padStart(2, '0')
const num = v => (Array.isArray(v) ? v[0] : v)

// FIT sport (and sub sport) to the app's sports (lib/activities.js SPORTS). A walk stays 'other',
// as the Addons importer had it; gym cardio and strength with no sets are 'other' too.
const SPORT = {
  1: 'run', 2: 'ride', 21: 'ride', 5: 'swim', 17: 'hike', 16: 'hike', 35: 'hike', 15: 'row', 19: 'row', 37: 'row',
  41: 'row', 42: 'row', 88: 'row', 12: 'ski', 13: 'ski', 14: 'ski', 58: 'ski', 7: 'football', 8: 'racket', 64: 'racket',
  6: 'ball', 9: 'ball', 49: 'ball', 70: 'ball', 71: 'ball', 72: 'ball', 73: 'ball', 74: 'ball', 75: 'ball',
  31: 'climb', 47: 'fight', 80: 'fight', 83: 'dance',
}
const SUB_SPORT = { 43: 'yoga', 44: 'yoga', 68: 'climb' }
/** The app's sport for a FIT sport and sub sport. */
export const fitSport = (sport, subSport) => SUB_SPORT[subSport] || SPORT[sport] || 'other'

// Whole seconds since 1970 → this time's day and 'HH:MM', on the watch's clock when it said
// what that is (offset in s), else this device's.
function clock(ms, offset) {
  if (offset == null) {
    const x = new Date(ms)
    return { d: `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`, at: `${p2(x.getHours())}:${p2(x.getMinutes())}` }
  }
  const x = new Date(ms + offset * 1000)
  return { d: `${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())}`, at: `${p2(x.getUTCHours())}:${p2(x.getUTCMinutes())}` }
}

function heartRate(records, from, to) {
  let sum = 0, n = 0, max = 0
  for (const { fields: f } of records) {
    const t = f[253], hr = num(f[3])
    if (!(hr > 0) || (t != null && (t < from || t > to))) continue
    sum += hr; n++; max = Math.max(max, hr)
  }
  return n ? { avg: Math.round(sum / n), max } : null
}

// The laps of the session that started at `start` (FIT seconds) and ran `spanS`, pauses included:
// those starting inside it, as lib/activities.js keeps them (R12), or null for fewer than two or
// more than LAPS_MAX. A lap's length is its moving time, like the session's.
function lapsIn(laps, start, spanS) {
  const own = laps.filter(f => f[2] >= start && f[2] < start + Math.max(1, spanS))
  if (own.length < 2 || own.length > LAPS_MAX) return null
  return own.map(f => {
    const ms = f[8] ?? f[7]
    return {
      o: f[2] - start, s: ms > 0 ? Math.round(ms / 1000) : 0,
      ...(f[9] > 0 ? { m: Math.round(f[9] / 100) } : {}),
      ...(f[15] > 0 ? { hr: f[15] } : {}),
      ...(f[21] > 0 ? { up: f[21] } : {}),
      ...(f[11] > 0 ? { kcal: f[11] } : {}),
    }
  })
}

function sessions(msgs, key, title) {
  const records = msgs.filter(m => m.global === MSG.record)
  const laps = msgs.filter(m => m.global === MSG.lap && m.fields[2] > 0).map(m => m.fields)
  let list = msgs.filter(m => m.global === MSG.session).map(m => m.fields)
  if (!list.length && records.length) {
    // No session message (a file cut short): the records say when, how far.
    const ts = records.map(r => r.fields[253]).filter(t => t > 0)
    const dist = records.map(r => num(r.fields[5])).filter(v => v >= 0)
    // Loops, not a spread: a long recording holds more records than a call can take arguments.
    let first = Infinity, last = -Infinity, far = -Infinity
    for (const t of ts) { if (t < first) first = t; if (t > last) last = t }
    for (const v of dist) if (v > far) far = v
    if (ts.length > 1) list = [{ 2: first, 7: (last - first) * 1000, ...(dist.length ? { 9: far } : {}) }]
  }
  const out = []
  list.forEach((f, i) => {
    const start = f[2] ?? f[253]
    // The moving time (timer) is the length; the elapsed time, pauses included, bounds the heart-rate window.
    const ms = f[8] ?? f[7]
    if (!(start > 0) || !(ms > 0)) return
    const durS = Math.round(ms / 1000)
    const spanS = Math.round((f[7] > ms ? f[7] : ms) / 1000)
    const hr = f[16] > 0 ? { avg: f[16], ...(f[17] > 0 ? { max: f[17] } : {}) } : heartRate(records, start, start + spanS)
    const own = lapsIn(laps, start, spanS)
    out.push({
      kind: 'session', source: 'fit', id: 'i' + hashId(i ? `f|${key}|${i}` : `f|${key}`),
      start: unix(start), durS, sport: fitSport(f[5], f[6]),
      ...(f[9] > 0 ? { km: Math.round(f[9] / 1000) / 100 } : {}),
      ...(hr ? { hr } : {}),
      ...(f[11] > 0 ? { kcal: f[11] } : {}),
      ...(own ? { laps: own } : {}),
      ...(title ? { title } : {}),
    })
  })
  return out
}

function vitals(msgs) {
  const info = msgs.find(m => m.global === MSG.monitoringInfo && m.fields[0] != null && m.fields[253] != null)
  const offset = info ? info.fields[0] - info.fields[253] : null
  const dayOf = fitS => clock(unix(fitS), offset).d
  const days = {}
  const put = (d, k, v) => { (days[d] = days[d] || {})[k] = v }

  // Steps: the highest count of each walking or running counter per day.
  const counts = {}
  let lastFull = null
  for (const { global, fields: f } of msgs) {
    if (global !== MSG.monitoring) continue
    let t = f[253]
    if (t != null) lastFull = t
    else if (f[26] != null && lastFull != null) t = lastFull = lastFull + ((f[26] - (lastFull & 0xFFFF)) & 0xFFFF)
    if (t == null) continue
    const type = f[5] ?? (f[24] != null ? f[24] & 0x1F : null)
    const cycles = num(f[3])
    if ((type !== 6 && type !== 1) || !(cycles > 0)) continue
    const k = dayOf(t) + '|' + type
    counts[k] = Math.max(counts[k] || 0, cycles)
  }
  for (const [k, n] of Object.entries(counts)) { const d = k.split('|')[0]; put(d, 'steps', (days[d]?.steps || 0) + n) }

  for (const { global, fields: f } of msgs) {
    if (f[253] == null) continue
    if (global === MSG.restingHr) {
      const v = f[1] > 0 ? f[1] : f[0]
      if (v > 0) put(dayOf(f[253]), 'rhr', v)
    } else if (global === MSG.hrvStatus && f[1] > 0) {
      put(dayOf(f[253]), 'hrv', Math.round(f[1] / 128))
      put(dayOf(f[253]), 'hrvKind', 'rmssd')
    }
  }

  const levels = msgs.filter(m => m.global === MSG.sleep && m.fields[253] != null && m.fields[0] != null)
    .map(m => [unix(m.fields[253]), m.fields[0]]).sort((a, b) => a[0] - b[0])
  const stretches = []
  for (let i = 0; i + 1 < levels.length; i++) {
    const [s, level] = levels[i]
    if (level >= 1 && level <= 4) stretches.push({ s, e: levels[i + 1][0], a: level === 1 ? 1 : 0 })
  }
  // sleepByDay reads hours on this device's clock: when the watch said its own, move each night
  // so this device reads the watch's time. One shift per unbroken night, taken at its end, so a
  // clock change here in the middle of it neither overlaps its stages nor parts them.
  if (offset != null) {
    for (let i = 0; i < stretches.length;) {
      let j = i
      while (j + 1 < stretches.length && stretches[j + 1].s === stretches[j].e) j++
      const end = stretches[j].e, w = end + offset * 1000
      const shift = w + new Date(w).getTimezoneOffset() * 60000 - end
      for (let k = i; k <= j; k++) stretches[k] = { ...stretches[k], s: stretches[k].s + shift, e: stretches[k].e + shift }
      i = j + 1
    }
  }
  for (const [d, min] of Object.entries(sleepByDay(stretches))) put(d, 'sleepMin', min)

  return Object.keys(days).sort().map(d => ({ kind: 'vital', source: 'fit', d, ...days[d] }))
}

function scale(msgs) {
  const out = []
  for (const { global, fields: f } of msgs) {
    if (global !== MSG.weight || f[253] == null) continue
    const { d, at } = clock(unix(f[253]), null)
    if (f[0] > 0) out.push({ kind: 'weight', source: 'fit', d, at, kg: f[0] / 100 })
    if (f[1] > 0) out.push({ kind: 'bodyFat', source: 'fit', d, pct: Math.round(f[1] / 10) / 10 })
  }
  return out
}

/**
 * The records of a FIT file: { records, skipped, source: 'fit' }, or { error, records: [] } when it
 * cannot be read at all. `name` the file's name (a session's title); `opts` what lib/import-fit.js
 * parseFit takes for the strength sets.
 */
export function fitRecords(bytes, { name = '', opts = {} } = {}) {
  const decoded = decodeFit(bytes)
  if (decoded.error === 'unrecognised') return { error: 'unrecognised', records: [], skipped: 0, source: 'fit' }
  const msgs = decoded.messages
  const records = []
  const hasSets = msgs.some(m => m.global === MSG.set && m.fields[5] !== 0)
  if (hasSets) {
    const parsed = parseFit(fitParserShape(decoded), opts)
    for (const workout of parsed.workouts || []) records.push({ kind: 'workout', source: 'fit', workout, customEx: parsed.customEx || [] })
  } else {
    // A FIT file carries no activity name of its own (the profile has no field for one), so the
    // session keeps the title the file's name gives it, as it always did.
    const title = activityTitle(String(name).replace(/\.fit$/i, ''))
    records.push(...sessions(msgs, fingerprint(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)), title))
  }
  records.push(...vitals(msgs), ...scale(msgs))
  return { records, skipped: 0, source: 'fit', ...(decoded.error ? { partial: decoded.error } : {}) }
}
