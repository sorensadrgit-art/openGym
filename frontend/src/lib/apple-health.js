// An Apple Health export (export.xml from the Health app's "Export All Health Data") as health
// records (N23 step 4, lib/health-records.js). The file reaches hundreds of MB, so it is a scan
// of its tags, never a DOM, and it can be fed in pieces (appleScanner) as the file is read.
//
//   Workout                 one 'session' each: workoutActivityType, duration, start; distance and
//                           energy from the tag (iOS 15) or its WorkoutStatistics (iOS 16 on, where
//                           the workout and each of its activities list them: the largest sum
//                           counts, so nothing is added twice); heart rate from the HeartRate
//                           statistics, else from the HeartRate samples over the workout. Strength,
//                           gym cardio, walks, openGym's own and anything under five minutes stay
//                           out, as lib/activities.js activitiesFromHealthExport always left them,
//                           and the id is the one it gave, so a run imported before N23 stays one.
//   WorkoutEvent            a workout's laps (R12, lib/activities.js `laps`): HKWorkoutEventTypeLap
//                           events, each a date and a duration, no distance (the export has none
//                           per lap, so none is made up). Without lap events, Segment events are
//                           the laps when they follow one another; segments that overlap (the
//                           watch's kilometre and mile splits side by side) are none. The same
//                           event under the workout and its WorkoutActivity (iOS 16 on) counts once.
//   RestingHeartRate       a day's last reading
//   HeartRateVariabilitySDNN a day's mean, kind 'sdnn' (Apple's HRV is SDNN, Garmin's RMSSD)
//   StepCount               a day's total per source, the largest source: the phone and the watch
//                           both count the same steps, and adding them would double a day
//   SleepAnalysis           asleep (any stage) less awake, "in bed" only where nothing says asleep
//                           (lib/vitals.js sleepByDay), on the day the night ends
//   BodyMass                each a weigh-in, in kg; BodyFatPercentage a day's last, in percent
//
// A day is the date the Health app wrote (its local time), not this device's.
import { hkSportName, NOT_ACTIVITY, readActivity, LAPS_MAX } from './activities.js'
import { hashId } from './weigh-ins.js'
import { sleepByDay } from './vitals.js'
import { cleanVital } from './health-records.js'

const TAG = /<(\/?)(Workout|WorkoutStatistics|WorkoutEvent|Record)\b([^>]*)>/g
const HK = 'HKQuantityTypeIdentifier'
const UNIT_MIN = { min: 1, s: 1 / 60, sec: 1 / 60, hr: 60, h: 60 }
const UNIT_KM = { km: 1, m: 0.001, mi: 1.609344, ft: 0.0003048, yd: 0.0009144 }
const UNIT_KCAL = { kcal: 1, Cal: 1, cal: 0.001, kJ: 1 / 4.184 }
const LB = 0.45359237

const attr = (tag, name) => { const m = new RegExp('\\s' + name + '="([^"]*)"').exec(tag); return m ? m[1] : null }
const numAttr = (tag, name) => { const v = attr(tag, name); return v == null || v === '' ? NaN : Number(v) }

// "2026-11-10 07:00:00 +0100": the instant, and the date and time as the Health app wrote them.
function when(s) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?\s*(?:([+-])(\d{2}):?(\d{2})|Z)?$/.exec(String(s || '').trim())
  if (!m) return null
  const [y, mo, d] = m[1].split('-').map(Number)
  const off = m[5] ? (m[5] === '-' ? -1 : 1) * (Number(m[6]) * 60 + Number(m[7])) : 0
  const t = Date.UTC(y, mo - 1, d, Number(m[2]), Number(m[3]), Number(m[4] || 0)) - off * 60000
  // w: the same wall-clock time on this device's clock, for what is read by the hour (sleep).
  const w = new Date(y, mo - 1, d, Number(m[2]), Number(m[3]), Number(m[4] || 0)).getTime()
  return Number.isFinite(t) ? { t, w, d: m[1], hm: `${m[2]}:${m[3]}` } : null
}

// The laps of a workout from `start` to `end` (ms) out of its events ({ type, t, ms }), as
// lib/activities.js keeps them: those starting inside it, two or more and at most LAPS_MAX, else
// null. Lap events first; segments only without any, and only when none overlaps the next.
function lapsOf(events, start, end) {
  const of = type => events.filter(e => e.type === type && e.t >= start && e.t < end && e.ms >= 1000).sort((a, b) => a.t - b.t)
  let laps = of('Lap')
  if (!laps.length) {
    laps = of('Segment')
    if (laps.some((e, i) => i && e.t < laps[i - 1].t + laps[i - 1].ms - 1000)) return null
  }
  if (laps.length < 2 || laps.length > LAPS_MAX) return null
  return laps.map(e => ({ o: Math.round((e.t - start) / 1000), s: Math.round(e.ms / 1000) }))
}

/** Whether a text is (the start of) an Apple Health export. */
export const isAppleExport = text => /<HealthData[\s>]/.test(String(text || '').slice(0, 1 << 18))

/**
 * A scanner fed an export in pieces: push(text) as it is read, then finish() for
 * { records, skipped, source: 'apple' }, or { error: 'unrecognised', records: [] } when it was not one.
 */
export function appleScanner() {
  let buf = '', seen = false, skipped = 0
  let workout = null
  const sessions = []
  let hrT = new Float64Array(1024), hrV = new Uint8Array(1024), hrN = 0
  const rhr = {}, hrv = {}, steps = {}, sleep = [], weights = [], fat = {}

  const sample = (t, v) => {
    if (hrN === hrT.length) {
      const t2 = new Float64Array(hrN * 2); t2.set(hrT); hrT = t2
      const v2 = new Uint8Array(hrN * 2); v2.set(hrV); hrV = v2
    }
    hrT[hrN] = t; hrV[hrN] = v; hrN++
  }

  function record(tag) {
    const type = attr(tag, 'type') || ''
    const at = when(attr(tag, 'startDate'))
    if (!at) return
    if (type === 'HKCategoryTypeIdentifierSleepAnalysis') {
      const end = when(attr(tag, 'endDate'))
      const v = attr(tag, 'value') || ''
      const a = /InBed$/.test(v) ? 2 : /Awake$/.test(v) ? 1 : /Asleep/.test(v) ? 0 : -1
      // On the clock it was recorded on: the night ends on that day, at that hour, wherever this is read.
      if (end && a >= 0) sleep.push({ s: end.w - (end.t - at.t), e: end.w, a })
      return
    }
    if (!type.startsWith(HK)) return
    const v = numAttr(tag, 'value')
    if (!Number.isFinite(v)) return
    switch (type.slice(HK.length)) {
      case 'HeartRate': if (v >= 25 && v <= 250) sample(at.t, Math.round(v)); break
      case 'RestingHeartRate': if (!rhr[at.d] || at.t >= rhr[at.d].t) rhr[at.d] = { t: at.t, v }; break
      case 'HeartRateVariabilitySDNN': { const x = hrv[at.d] = hrv[at.d] || { sum: 0, n: 0 }; x.sum += v; x.n++; break }
      case 'StepCount': { const day = steps[at.d] = steps[at.d] || {}; const src = attr(tag, 'sourceName') || ''; day[src] = (day[src] || 0) + v; break }
      case 'BodyMass': {
        const unit = attr(tag, 'unit') || 'kg'
        const kg = unit === 'lb' ? v * LB : unit === 'kg' ? v : unit === 'g' ? v / 1000 : NaN
        if (kg > 0) weights.push({ kind: 'weight', source: 'apple', d: at.d, at: at.hm, kg: Math.round(kg * 1000) / 1000 })
        break
      }
      case 'BodyFatPercentage': {
        const pct = v <= 1 ? v * 100 : v
        if (!fat[at.d] || at.t >= fat[at.d].t) fat[at.d] = { t: at.t, pct: Math.round(pct * 10) / 10 }
        break
      }
    }
  }

  function stat(tag) {
    const type = attr(tag, 'type') || ''
    const s = workout.stats
    if (type === HK + 'HeartRate') {
      const avg = numAttr(tag, 'average'), max = numAttr(tag, 'maximum')
      if (s.hrAvg == null && avg > 0) s.hrAvg = avg
      if (max > (s.hrMax || 0)) s.hrMax = max
    } else if (type.startsWith(HK + 'Distance')) {
      const km = numAttr(tag, 'sum') * (UNIT_KM[attr(tag, 'unit')] ?? NaN)
      if (km > (s.km || 0)) s.km = km
    } else if (type === HK + 'ActiveEnergyBurned') {
      const kcal = numAttr(tag, 'sum') * (UNIT_KCAL[attr(tag, 'unit')] ?? NaN)
      if (kcal > (s.kcal || 0)) s.kcal = kcal
    }
  }

  // A lap or segment event, once each (iOS 16 on lists them under the WorkoutActivity too).
  function event(tag) {
    const type = /^HKWorkoutEventType(Lap|Segment)$/.exec(attr(tag, 'type') || '')
    const at = when(attr(tag, 'date'))
    const ms = numAttr(tag, 'duration') * (UNIT_MIN[attr(tag, 'durationUnit') || 'min'] ?? NaN) * 60000
    if (!type || !at || !(ms > 0)) return
    const key = `${type[1]}|${at.t}|${Math.round(ms)}`
    if (workout.seen.has(key)) return
    workout.seen.add(key)
    workout.events.push({ type: type[1], t: at.t, ms })
  }

  function closeWorkout() {
    const { tag, stats, events } = workout
    workout = null
    if (/opengym/i.test(attr(tag, 'sourceName') || '')) { skipped++; return }
    const sport = hkSportName(attr(tag, 'workoutActivityType'))
    const start = when(attr(tag, 'startDate')), end = when(attr(tag, 'endDate'))
    if (NOT_ACTIVITY.has(sport) || !start) { skipped++; return }
    const dur = numAttr(tag, 'duration')
    const min = Number.isFinite(dur) ? dur * (UNIT_MIN[attr(tag, 'durationUnit') || 'min'] ?? 1) : end ? (end.t - start.t) / 60000 : NaN
    const a = readActivity({ d: start.d, sport, min: Math.round(min), at: start.t, km: 0, src: 'import' })
    if (!a || a.min < 5) { skipped++; return }
    const dist = numAttr(tag, 'totalDistance') * (UNIT_KM[attr(tag, 'totalDistanceUnit') || 'km'] ?? NaN)
    const energy = numAttr(tag, 'totalEnergyBurned') * (UNIT_KCAL[attr(tag, 'totalEnergyBurnedUnit') || 'kcal'] ?? NaN)
    const km = dist > 0 ? dist : stats.km
    const kcal = energy > 0 ? energy : stats.kcal
    const endT = end ? end.t : start.t + a.min * 60000
    const laps = lapsOf(events, start.t, endT)
    sessions.push({
      kind: 'session', source: 'apple', id: 'i' + hashId(`${start.t}|${sport}|${a.min}`),
      d: start.d, start: start.t, end: endT, min: a.min, sport,
      ...(km > 0 ? { km: Math.round(km * 1000) / 1000 } : {}),
      ...(kcal > 0 ? { kcal: Math.round(kcal) } : {}),
      ...(stats.hrAvg > 0 ? { hr: { avg: Math.round(stats.hrAvg), max: Math.round(stats.hrMax || stats.hrAvg) } } : {}),
      ...(laps ? { laps } : {}),
    })
  }

  function scan(text) {
    if (!seen && /<HealthData[\s>]/.test(text)) seen = true
    TAG.lastIndex = 0
    let m
    while ((m = TAG.exec(text))) {
      const [, close, name, rest] = m
      if (name === 'Workout') {
        if (close) { if (workout) closeWorkout() } else {
          if (workout) closeWorkout()
          workout = { tag: m[0], stats: {}, events: [], seen: new Set() }
          if (rest.endsWith('/')) closeWorkout()
        }
      } else if (!close) {
        if (name === 'WorkoutStatistics') { if (workout) stat(m[0]) } else if (name === 'WorkoutEvent') { if (workout) event(m[0]) } else record(m[0])
      }
    }
  }

  // The heart rate samples over each session that brought no heart rate statistics.
  function samplesHr() {
    if (!hrN || sessions.every(s => s.hr)) return
    const idx = Array.from({ length: hrN }, (_, i) => i).sort((a, b) => hrT[a] - hrT[b])
    const first = t => { let lo = 0, hi = idx.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (hrT[idx[mid]] < t) lo = mid + 1; else hi = mid } return lo }
    for (const s of sessions) {
      if (s.hr) continue
      let sum = 0, n = 0, max = 0
      for (let i = first(s.start); i < idx.length && hrT[idx[i]] <= s.end; i++) { const v = hrV[idx[i]]; sum += v; n++; if (v > max) max = v }
      if (n) s.hr = { avg: Math.round(sum / n), max }
    }
  }

  return {
    push(text) {
      buf += String(text || '')
      const cut = buf.lastIndexOf('>')
      if (cut < 0) return
      scan(buf.slice(0, cut + 1))
      buf = buf.slice(cut + 1)
    },
    finish() {
      if (buf) { scan(buf); buf = '' }
      if (workout) closeWorkout()
      if (!seen) return { error: 'unrecognised', records: [], skipped: 0, source: 'apple' }
      samplesHr()
      const days = {}
      const put = (d, k, v) => { (days[d] = days[d] || {})[k] = v }
      for (const [d, { v }] of Object.entries(rhr)) put(d, 'rhr', v)
      for (const [d, { sum, n }] of Object.entries(hrv)) { put(d, 'hrv', sum / n); put(d, 'hrvKind', 'sdnn') }
      for (const [d, bySource] of Object.entries(steps)) put(d, 'steps', Math.max(...Object.values(bySource)))
      for (const [d, min] of Object.entries(sleepByDay(sleep))) put(d, 'sleepMin', min)
      const vitals = []
      for (const d of Object.keys(days).sort()) {
        const v = cleanVital(days[d])
        if (v) vitals.push({ kind: 'vital', source: 'apple', d, ...v })
      }
      const fats = Object.keys(fat).sort().map(d => ({ kind: 'bodyFat', source: 'apple', d, pct: fat[d].pct }))
      const out = sessions.map(({ end, ...s }) => s)
      return { records: [...out, ...vitals, ...weights, ...fats], skipped, source: 'apple' }
    },
  }
}

/** The records of a whole export text: appleScanner's finish() for it. */
export function appleRecords(text) {
  const scan = appleScanner()
  scan.push(text)
  return scan.finish()
}
