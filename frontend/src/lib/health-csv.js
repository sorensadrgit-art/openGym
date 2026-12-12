// Any CSV of sessions, weigh-ins or daily vitals as health records (N23 step 5,
// lib/health-records.js), read through a column mapping: guessed from the header (and, for a
// unit the header does not name, from the numbers), confirmed or changed by the person, and
// remembered per header (headerKey) so the next file from the same app needs no second look.
//
// A mapping is { columns: { field: column index }, units: { duration, distance, weight, sleep, hrv } }.
//   duration  'min' | 's' | 'h'     a clock "1:02:30" or "45:00" (mm:ss) is read whatever the unit
//   distance  'km' | 'mi' | 'm'
//   weight    'kg' | 'lb' | null    null: the profile's unit
//   sleep     'h' | 'min'           a clock "7:30" is h:mm
//   hrv       'rmssd' | 'sdnn' | null
//
// A row with a duration is a session; its id comes from what it says (day, time, sport, minutes,
// km), so the same row in another export of the same history is the same session.
import { parseCSV, parseWhen } from './import-csv.js'
import { sportOf } from './addon-activity.js'
import { sportOfName, SPORT_LABEL } from './activities.js'
import { hashId } from './weigh-ins.js'
import { cleanVital } from './health-records.js'

/** The fields a column can be, in the order the screen offers them. */
export const HEALTH_CSV_FIELDS = ['date', 'time', 'name', 'sport', 'duration', 'distance', 'hrAvg', 'hrMax', 'kcal', 'weight', 'bodyFat', 'rhr', 'hrv', 'sleep', 'steps']
const VALUE_FIELDS = HEALTH_CSV_FIELDS.filter(f => !['date', 'time', 'name', 'sport'].includes(f))

// A header cell without its unit, lower case and without accents: "Durée (min)" → "duree".
const base = h => String(h || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
// The unit a header names, in brackets or as its last word: "Weight (lb)", "Distance mi".
const unitWord = h => {
  const s = String(h || '').toLowerCase().replace(/_/g, ' ')
  const m = /[([]\s*([^)\]]+?)\s*[)\]]/.exec(s)
  return m ? m[1] : (/\b(kg|lbs?|pounds|km|mi|miles|meters|m|hours|hrs|h|minutes|mins|min|sec|secs|seconds|s|rmssd|sdnn)\s*$/.exec(s) || [])[1] || ''
}

// Header names per field, first column to match wins, each column used once. English first,
// then the big European languages.
const NAMES = [
  ['date', ['date', 'day', 'activity date', 'start date', 'date time', 'datetime', 'timestamp', 'datum', 'fecha', 'data', 'jour', 'tag']],
  ['time', ['start time', 'time of day', 'clock time', 'uhrzeit', 'heure', 'hora', 'ora']],
  ['name', ['activity name', 'name', 'title', 'workout name', 'titel', 'nom', 'nombre', 'titre']],
  ['sport', ['activity type', 'sport', 'activity', 'type', 'workout type', 'sport type', 'sportart', 'aktivitat', 'activite', 'actividad', 'deporte']],
  ['duration', ['duration', 'elapsed time', 'moving time', 'time', 'minutes', 'min', 'mins', 'dauer', 'zeit', 'duree', 'duracion', 'durata', 'tiempo']],
  ['distance', ['distance', 'km', 'kilometers', 'kilometres', 'miles', 'distanz', 'strecke', 'entfernung', 'distancia', 'distanza']],
  ['hrAvg', ['average heart rate', 'avg heart rate', 'avg hr', 'average hr', 'heart rate', 'hr', 'avg bpm', 'bpm', 'durchschnittspuls', 'puls', 'frequence cardiaque', 'frecuencia cardiaca']],
  ['hrMax', ['max heart rate', 'maximum heart rate', 'max hr', 'max bpm', 'maximalpuls', 'max puls']],
  ['kcal', ['calories', 'kcal', 'active calories', 'energy', 'active energy', 'kalorien', 'calorias', 'calorie']],
  ['weight', ['weight', 'body weight', 'bodyweight', 'body mass', 'mass', 'gewicht', 'korpergewicht', 'poids', 'peso']],
  ['bodyFat', ['body fat', 'body fat percentage', 'fat', 'bf', 'fat percentage', 'korperfett', 'masse grasse', 'grasa corporal']],
  ['rhr', ['resting heart rate', 'resting hr', 'rhr', 'resting bpm', 'ruhepuls', 'frequence cardiaque au repos', 'frecuencia cardiaca en reposo']],
  ['hrv', ['hrv', 'heart rate variability', 'rmssd', 'sdnn', 'hrv rmssd', 'hrv sdnn', 'herzfrequenzvariabilitat', 'vfc']],
  ['sleep', ['sleep', 'sleep time', 'sleep duration', 'time asleep', 'asleep', 'hours slept', 'sleep hours', 'total sleep', 'schlaf', 'schlafdauer', 'sommeil', 'sueno']],
  ['steps', ['steps', 'step count', 'daily steps', 'schritte', 'pas', 'pasos', 'passi']],
]

const numOf = v => {
  const s = String(v ?? '').trim().replace(/\s/g, '')
  if (!s) return NaN
  // "1.234,5" and "1,234.5": the last separator is the decimal one.
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.')
  const t = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  return /^-?\d*\.?\d+$/.test(t) ? Number(t) : NaN
}
// A whole count: plain ("12345"), grouped in thousands ("12,345", "12.345", "12 345", "12'345"),
// or written with zero decimals ("8000.0", "8000,00"). Anything else (a real fraction) is not one.
const countOf = v => {
  const s = String(v ?? '').trim()
  if (/^\d{1,3}(?:[,.'\u2019\s\u00a0\u202f]\d{3})+$/.test(s)) return Number(s.replace(/\D/g, ''))
  const m = /^(\d+)(?:[.,]0+)?$/.exec(s)
  return m ? Number(m[1]) : NaN
}
// "1:02:30" → [1, 2, 30]; anything else → null.
const clock = v => { const m = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(String(v ?? '').trim()); return m ? m.slice(1).filter(x => x != null).map(Number) : null }
const median = xs => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN }

/** The header and rows of a CSV text, or { error: 'empty' } with no row under the header. */
export function csvTable(text) {
  const rows = parseCSV(String(text || '')).filter(r => r.some(c => String(c).trim()))
  if (rows.length < 2) return { error: 'empty' }
  return { header: rows[0].map(h => String(h)), rows: rows.slice(1) }
}

/** A mapping guessed from the header, and from the numbers where the header names no unit. */
export function guessMapping(header, rows = []) {
  const columns = {}
  const used = new Set()
  const names = (header || []).map(base)
  // The same names with a unit as their last word taken off: "distance_km", "Duration min".
  const bare = (header || []).map(h => (unitWord(h) && !/[([]/.test(h) ? base(h).replace(/\s*\S+$/, '') : ''))
  for (const [field, list] of NAMES) {
    for (const want of list) {
      let i = names.findIndex((n, j) => n === want && !used.has(j))
      if (i < 0) i = bare.findIndex((n, j) => n && n === want && !used.has(j))
      if (i >= 0) { columns[field] = i; used.add(i); break }
    }
  }
  const unitOf = f => (columns[f] === undefined ? '' : unitWord(header[columns[f]]))
  const values = f => (columns[f] === undefined ? [] : rows.map(r => numOf(r[columns[f]])))
  const units = {}
  const du = unitOf('duration')
  units.duration = /^(s|sec|secs|seconds)$/.test(du) ? 's' : /^(h|hrs|hours)$/.test(du) ? 'h' : /^min/.test(du) ? 'min' : median(values('duration')) > 1000 ? 's' : 'min'
  const di = unitOf('distance') || (names[columns.distance] === 'miles' ? 'mi' : '')
  units.distance = /^(mi|miles)$/.test(di) ? 'mi' : /^(m|meters|metres)$/.test(di) ? 'm' : 'km'
  const we = unitOf('weight')
  units.weight = /^(lb|lbs|pounds)$/.test(we) ? 'lb' : we === 'kg' ? 'kg' : null
  const sl = unitOf('sleep')
  units.sleep = /^(h|hrs|hours|std)$/.test(sl) ? 'h' : /^min/.test(sl) ? 'min' : median(values('sleep')) > 24 ? 'min' : 'h'
  const hv = columns.hrv === undefined ? '' : String(header[columns.hrv]).toLowerCase()
  units.hrv = /rmssd/.test(hv) ? 'rmssd' : /sdnn/.test(hv) ? 'sdnn' : null
  return { columns, units }
}

/** Why a mapping cannot be imported: 'date' (no date column), 'nothing' (no value column), or null. */
export function mappingProblem(mapping) {
  const c = mapping?.columns
  if (!c || !Number.isInteger(c.date)) return 'date'
  return VALUE_FIELDS.some(f => Number.isInteger(c[f])) ? null : 'nothing'
}

/** The key a header's mapping is remembered by: the same columns in any case or spacing. */
export const headerKey = header => 'csv:' + hashId((header || []).map(h => String(h).trim().toLowerCase().replace(/\s+/g, ' ')).join('|'))

const fitsHeader = (mapping, header) =>
  !!mapping?.columns && Object.entries(mapping.columns).every(([f, i]) => HEALTH_CSV_FIELDS.includes(f) && Number.isInteger(i) && i >= 0 && i < header.length)

/** The remembered mapping for this header when it still fits it, else a guess. */
export function mappingFor(saved, header, rows = []) {
  const m = saved && typeof saved === 'object' ? saved[headerKey(header)] : null
  return fitsHeader(m, header || []) ? { columns: { ...m.columns }, units: { ...(m.units || {}) } } : guessMapping(header, rows)
}

const KEEP_MAPPINGS = 20
/** The remembered mappings with this header's added (the newest last, twenty at most). */
export function rememberMapping(saved, header, mapping) {
  const out = { ...(saved && typeof saved === 'object' ? saved : {}) }
  const key = headerKey(header)
  delete out[key]
  out[key] = { columns: { ...mapping.columns }, units: { ...(mapping.units || {}) } }
  const keys = Object.keys(out)
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_MAPPINGS))) delete out[k]
  return out
}

const KM = { km: 1, mi: 1.609344, m: 0.001 }
const LB = 0.45359237

function minutesOf(v, unit) {
  const c = clock(v)
  if (c) return c.length === 3 ? c[0] * 60 + c[1] + c[2] / 60 : c[0] + c[1] / 60   // h:mm:ss, mm:ss
  const n = numOf(v)
  return n * (unit === 's' ? 1 / 60 : unit === 'h' ? 60 : 1)
}
function sleepOf(v, unit) {
  const c = clock(v)
  if (c) return c[0] * 60 + c[1]   // h:mm
  const n = numOf(v)
  return unit === 'min' ? n : n * 60
}
// The day and the time in the day (ms, or null) of a row, an "AM"/"PM" read.
// A time column that holds a whole date and time (our own activities CSV, "2026-11-10 07:00")
// is read alone: joined to the date it would read as a day with no time.
function whenOf(row, c) {
  const clockCell = Number.isInteger(c.time) ? String(row[c.time] ?? '').trim() : ''
  const whole = clockCell ? parseWhen(clockCell) : null
  const raw = whole?.t != null ? clockCell : String(row[c.date] ?? '').trim() + (clockCell ? ' ' + clockCell : '')
  const w = parseWhen(raw)
  if (!w) return null
  let t = w.t
  if (t != null) {
    const h = Math.floor(t / 3600000)
    if (/\bpm\b/i.test(raw) && h < 12) t += 12 * 3600000
    if (/\bam\b/i.test(raw) && h === 12) t -= 12 * 3600000
  }
  return { d: w.d, t }
}
// The sport names our own activities CSV writes ("Racket sports", "Ball games"), read back first.
const OWN_SPORT = new Map(Object.entries(SPORT_LABEL).map(([k, v]) => [v.toLowerCase(), k]))
const p2 = n => String(n).padStart(2, '0')

/**
 * The records of a CSV read through `mapping`: { records, skipped, source: 'csv' }. `table` is
 * csvTable's result (or the text); `unit` the profile's weight unit, for a weight column with none.
 */
export function csvRecords(table, mapping, { unit = 'kg' } = {}) {
  const t = typeof table === 'string' ? csvTable(table) : table
  if (!t || t.error || mappingProblem(mapping)) return { records: [], skipped: 0, source: 'csv' }
  const c = mapping.columns, u = mapping.units || {}
  const cell = (row, f) => (Number.isInteger(c[f]) ? row[c[f]] : undefined)
  const out = [], vitals = {}
  let skipped = 0
  for (const row of t.rows) {
    const when = whenOf(row, c)
    if (!when) { skipped++; continue }
    const { d } = when
    const [y, mo, da] = d.split('-').map(Number)
    let got = 0

    const min = minutesOf(cell(row, 'duration'), u.duration)
    if (min > 0) {
      const raw = String(cell(row, 'sport') ?? '').trim()
      const known = raw ? (OWN_SPORT.get(raw.toLowerCase()) || sportOf(raw)) : 'other'
      const sport = known !== 'other' ? known : (raw && sportOfName(raw)) || 'other'
      const km = numOf(cell(row, 'distance')) * (KM[u.distance] ?? 1)
      // The wall-clock time on that day (a day the clocks change is not 24 h long).
      const start = new Date(y, mo - 1, da, 0, 0, 0, when.t ?? 12 * 3600000).getTime()
      const hr = {}
      const avg = numOf(cell(row, 'hrAvg')), max = numOf(cell(row, 'hrMax'))
      if (avg > 0) hr.avg = Math.round(avg)
      if (max > 0) hr.max = Math.round(max)
      const kcal = numOf(cell(row, 'kcal'))
      const title = String(cell(row, 'name') ?? '').trim().slice(0, 80)
      const kmR = km > 0 ? Math.round(km * 1000) / 1000 : null
      out.push({
        kind: 'session', source: 'csv', id: 'i' + hashId(['c', d, when.t ?? '', sport, Math.round(min), kmR ?? ''].join('|')),
        // A row with a date and no time claims no start: noon only orders it within its day.
        d, start, ...(when.t == null ? { timeless: true } : {}), min: Math.round(min), sport,
        ...(kmR ? { km: kmR } : {}), ...(Object.keys(hr).length ? { hr } : {}),
        ...(kcal > 0 ? { kcal: Math.round(kcal) } : {}), ...(title ? { title } : {}),
      })
      got++
    }

    const w = numOf(cell(row, 'weight'))
    if (w > 0) {
      const kg = (u.weight || unit) === 'lb' ? w * LB : w
      const at = when.t != null ? `${p2(Math.floor(when.t / 3600000))}:${p2(Math.floor(when.t / 60000) % 60)}` : null
      out.push({ kind: 'weight', source: 'csv', d, ...(at ? { at } : {}), kg: Math.round(kg * 1000) / 1000 })
      got++
    }
    const bf = numOf(cell(row, 'bodyFat'))
    if (bf > 0) { out.push({ kind: 'bodyFat', source: 'csv', d, pct: Math.round((bf <= 1 ? bf * 100 : bf) * 10) / 10 }); got++ }

    const day = {}
    const rhr = numOf(cell(row, 'rhr')), hrv = numOf(cell(row, 'hrv'))
    const sleep = sleepOf(cell(row, 'sleep'), u.sleep), steps = countOf(cell(row, 'steps'))
    if (rhr > 0) day.rhr = rhr
    if (hrv > 0) { day.hrv = hrv; if (u.hrv === 'rmssd' || u.hrv === 'sdnn') day.hrvKind = u.hrv }
    if (sleep > 0) day.sleepMin = sleep
    if (steps > 0) day.steps = steps
    const v = cleanVital(day)
    if (v) { vitals[d] = { ...(vitals[d] || {}), ...v }; got++ }

    if (!got) skipped++
  }
  for (const d of Object.keys(vitals).sort()) out.push({ kind: 'vital', source: 'csv', d, ...vitals[d] })
  return { records: out, skipped, source: 'csv' }
}
