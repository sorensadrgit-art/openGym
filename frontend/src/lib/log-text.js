// A workout written down as text, read back so it can be logged into the past (R5): after the
// fact, or a log moved in from a notes app. One exercise per line ("Squat 140x5x3", "Bench 80x8,
// 80x7, 75x8", a bodyweight "Pull-up 10, 8, 7"), the app's own "Copy as text" (lib/workout-text.js:
// the name on a line, its sets on the next), and the simple part of Traindown (traindown.com:
// "Squat:" then "225 5r 3s" performances, "bw" for bodyweight, "# unit: lbs", "* note").
//
// Pure, and nothing is guessed: every line comes back with what was made of it, an exercise and
// its sets or plainly why it was left out, for the review sheet to show before anything is
// logged. Names go through openGym's own matching: the other names you gave an exercise, every
// exercise's shown name (your own, and the translated one), then log-workout.js resolveExercise,
// the importer's match. A set is read by lib/set-shorthand.js, the "Type sets" field's reader.
//
// Also read: cardio ("Run 5 km 25:00", "30 min @ 8 km/h"), carries ("Farmer's walk 40 m · 32"),
// rest-pause bursts ("60x10+4+2"), sets per side ("20x10x3 per side", "L 20×10 · R 20×8"), holds
// per side ("Side plank, 30 seconds per side", "L 0:30 · R 0:45"), bands by the names given them
// ("15 × Red + Yellow"), and a heading that is only a date (Copy as text of a workout with no
// name), which is the date and not the name.
//
// Not read (the line says so instead): a band that is not one of yours, which is named so it can
// be added in Resistance bands; Traindown's dates (the date is the one picked for the session)
// and its metadata other than the unit. A second session in one text (a second dated heading) is
// its own session (`sessions`), never merged into the first; each is reviewed and continued on
// its own.
import { parseShorthand, applyShorthand, SHORTHAND_MAX_SETS } from './set-shorthand.js'
import { resolveExercise, LOG_LIMITS } from './log-workout.js'
import { exerciseCandidates } from './import-csv.js'
import { aliasMatches, nameKey } from './import-choices.js'
import { allExercises, canonicalExId, EXIDX, isAssisted, isCardio } from './exercises.js'
import { exerciseAliases } from './exercise-aliases.js'
import { dateLocale, exerciseNameFor, t } from './i18n-core.js'
import { isBw, isPerSide, modeOf, pickedExerciseConfig, freestyleConfig, bestWeightForEntry, EFFORT } from './history.js'
import { buildSessionEntry } from './session-start.js'
import { latinDigits } from './number-input.js'
import { convertExact, EXACT_STORE } from './units.js'
import { bandsOf, MAX_SET_BANDS } from './bands.js'
import { KMH_PER_MPH } from './speed.js'
import { M_PER_YD } from './distance.js'
import { clampIncline, clampLevel } from './incline.js'
import { syncSideAggregate } from './workout-model.js'
import { isoOf, todayISO } from './format.js'

export const LOG_TEXT_MAX_LINES = 300
const MAX_W = 2000
const MAX_R = 999
// The longest carry or sled push read, in metres.
const MAX_M = 10000
const NUM = '(\\d+(?:[.,]\\d+)?)'
// The direction marks Copy as text puts around a set label in Arabic and Persian (lib/bidi.js).
const BIDI = /[‎‏⁦-⁩]/g
const numOf = s => Number(String(s).replace(',', '.'))
const unitWord = u => (/^k/i.test(u) ? 'kg' : 'lb')
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Spaces, hyphens and case do not make two names different: "Pull up" is "Pull-up".
const looseKey = s => String(s || '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const toStore = (w, from, to) => (from === to ? w : convertExact(w, from, to, EXACT_STORE))
// A line that tried to be a set ("140x", "3x5 @") is not taken for a note.
const triedSets = s => /\d\s*[x×*]|[x×*]\s*\d|^\d/i.test(s)
// What a shorthand reader is told: the unit typed in, the one stored, and bodyweight.
const sh = ctx => ({ unit: ctx.unit, to: ctx.to, bodyweight: ctx.bodyweight })
// A list of sets: a comma with a space after it, or a semicolon, between them.
const splitSets = text => {
  const parts = text.trim().split(/\s*;\s*|,\s+/).map(p => p.trim())
  while (parts.length && !parts.at(-1)) parts.pop()
  return parts
}
// A template ("{0}% incline") as a pattern for its number, at the start of the text.
const templateRe = tmpl => new RegExp('^' + esc(tmpl).replace('\\{0\\}', NUM), 'i')

/* ------------------------------------------------------------------- dates -- */

// Copy as text dates its heading the way fmtDate(d, true, true) shows a day, in the app's
// language: "Thu, 3 Sep 2026". Read back by writing every day of the year it names the same way,
// in the language the app is in now and in English, so nothing about a format is guessed. A
// Thai year is the Buddhist one, 543 ahead.
const DATE_OPTIONS = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
const dateFormats = new Map()
const dateFormat = locale => {
  if (!dateFormats.has(locale)) dateFormats.set(locale, new Intl.DateTimeFormat(locale, DATE_OPTIONS))
  return dateFormats.get(locale)
}
const plainDate = s => latinDigits(String(s).replace(BIDI, '')).replace(/\s+/g, ' ').trim().toLocaleLowerCase()
// Every day of year `y` as `locale` writes it, to its ISO date; kept, since a text has one year or two.
const yearDays = new Map()
function daysOf(locale, y) {
  const key = locale + '|' + y
  if (!yearDays.has(key)) {
    if (yearDays.size > 60) yearDays.clear()
    const days = new Map()
    const f = dateFormat(locale)
    for (let d = new Date(y, 0, 1, 12); d.getFullYear() === y; d.setDate(d.getDate() + 1)) days.set(plainDate(f.format(d)), isoOf(d))
    yearDays.set(key, days)
  }
  return yearDays.get(key)
}

/** The day `text` is, as an ISO date, when the whole of it is a date; else null. */
function dateOf(text) {
  const s = plainDate(text)
  if (!/\d{4}/.test(s) || s.length > 48) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(s + 'T12:00:00')
    return !Number.isNaN(d.getTime()) && isoOf(d) === s ? s : null
  }
  // A day of the month beside the year, or it is not a date this reads.
  if (!/(^|\D)\d{1,2}(\D|$)/.test(s)) return null
  const years = new Set([...s.matchAll(/\d{4}/g)].flatMap(m => [Number(m[0]), Number(m[0]) - 543]))
  for (const y of years) {
    if (y < 1970 || y > 2200) continue
    for (const locale of new Set([dateLocale(), 'en-GB', 'en-US'])) {
      const iso = daysOf(locale, y).get(s)
      if (iso) return iso
    }
  }
  return null
}

/* ------------------------------------------------------------------ one set -- */

// "20 each × 8", "40 total × 8": the dumbbell meaning Copy as text writes (lib/dumbbells.js), in
// English or the language the app is in.
const meaningTemplates = () => [['each', '{0} each'], ['each', t('{0} each')], ['total', '{0} total'], ['total', t('{0} total')]]

function stripMeaning(part) {
  for (const [meaning, tmpl] of meaningTemplates()) {
    if (!tmpl.includes('{0}')) continue
    const m = new RegExp('^' + esc(tmpl).replace('\\{0\\}', NUM) + '(?=\\s*[x×*])', 'i').exec(part)
    if (m) return { part: m[1] + part.slice(m[0].length), meaning }
  }
  return { part, meaning: null }
}

// "per side", "each side", "/side" after a set: the reps are each side's (history.js isPerSide).
const sideMark = () => new RegExp('\\s*(?:/\\s*side|\\s(?:per|each|a)\\s+side|\\s' + esc(t('per side')) + ')$', 'i')

// Rest-pause bursts: "60x10+4+2" (bodyweight "8+3+2"), the activation set and then each burst. The
// row's `r` is the total and its `clusters` the bursts after the first, the way a set given its
// bursts on the workout screen is stored (workout-model.js clustersOf); `ctx.restSec` is the
// rest the screen puts between them.
function readBursts(part, ctx) {
  const m = /^(.*?)(\d+)((?:\s*\+\s*\d+)+)$/.exec(part)
  if (!m || (m[1] && !/[x×*]\s*$/i.test(m[1]))) return null
  const first = Number(m[2])
  const bursts = m[3].split('+').slice(1).map(Number)
  if (!(first >= 1) || bursts.some(r => !(r >= 1))) return null
  const one = parseShorthand(m[1] + (first + bursts.reduce((a, b) => a + b, 0)), sh(ctx))
  if (!one || one.length !== 1) return null
  return [{ ...one[0], type: 'restpause', clusters: bursts.map(r => ({ r, restSec: ctx.restSec })) }]
}

// Bands by the names they were given (lib/bands.js), "Red + Yellow"; null when one is not yours.
function bandIds(text, ctx) {
  const key = s => s.toLocaleLowerCase().replace(/\s+/g, ' ').trim()
  const names = text.split('+').map(key)
  if (!names.length || names.length > MAX_SET_BANDS || names.some(n => !n)) return null
  const ids = names.map(n => (ctx.bands || []).find(b => key(b.name) === n)?.id)
  return ids.every(Boolean) ? [...new Set(ids)] : null
}

// A set with bands, as Copy as text writes one (history.js setLabel): "15 × Red + Yellow" with
// the band alone, "20×15 + Red" with a weight as well.
function readBanded(part, ctx) {
  if (!ctx.bands?.length) return null
  let m = /^(\d+(?:\s*\+\s*\d+)*)\s*[x×*]\s*(\p{L}.*)$/u.exec(part)
  if (m) {
    const ids = bandIds(m[2], ctx)
    const reps = m[1].split('+').map(Number)
    if (!ids || reps.some(r => !(r >= 1)) || !(reps.reduce((a, b) => a + b, 0) <= MAX_R)) return null
    const r = reps.reduce((a, b) => a + b, 0)
    const bursts = reps.length > 1 ? { type: 'restpause', clusters: reps.slice(1).map(x => ({ r: x, restSec: ctx.restSec })) } : {}
    return [{ w: 0, r, ...bursts, bands: ids }]
  }
  m = /^(.*?\d)\s*\+\s*(\p{L}.*)$/u.exec(part)
  const ids = m && bandIds(m[2], ctx)
  const rows = ids && (parseShorthand(m[1], sh(ctx)) || readBursts(m[1], ctx))
  return rows ? rows.map(row => ({ ...row, bands: ids })) : null
}

const readOne = (part, ctx) => parseShorthand(part, sh(ctx)) || readBursts(part, ctx) || readBanded(part, ctx)

// A set with a band that is not one of yours ("15 × Purple", "60×10 + Purple"): the names as
// typed, or null when the text is not band-shaped or every name is yours. The set part must read
// on its own; nothing is invented, the names only.
function readBandedUnknown(part, ctx) {
  const unknown = text => {
    const key = s => s.toLocaleLowerCase().replace(/\s+/g, ' ').trim()
    const names = text.split('+').map(s => s.trim()).filter(Boolean)
    if (!names.length || names.length > MAX_SET_BANDS) return null
    const bad = names.filter(n => !(ctx.bands || []).some(b => key(b.name) === key(n)))
    return bad.length ? bad : null
  }
  let m = /^(\d+(?:\s*\+\s*\d+)*)\s*[x×*]\s*(\p{L}.*)$/u.exec(part)
  if (m) {
    const reps = m[1].split('+').map(Number)
    if (reps.some(r => !(r >= 1)) || !(reps.reduce((a, b) => a + b, 0) <= MAX_R)) return null
    return unknown(m[2])
  }
  m = /^(.*?\d)\s*\+\s*(\p{L}.*)$/u.exec(part)
  if (!m) return null
  return (parseShorthand(m[1], sh(ctx)) || readBursts(m[1], ctx)) ? unknown(m[2]) : null
}

/**
 * A set logged per side, as Copy as text writes one: "L 20×10 · R 20×8", a side not done as "–";
 * a hold the same way ("L 0:30 · R 0:45"). Undefined when the text is not written that way; null
 * when it is and does not read.
 */
function readSides(s, ctx) {
  const parts = s.split(/\s+·\s+/)
  if (parts.length !== 2) return undefined
  const after = (part, key) => {
    for (const label of new Set([key, t(key)])) if (part.startsWith(label + ' ')) return part.slice(label.length + 1).trim()
    return null
  }
  const text = { L: after(parts[0], 'L'), R: after(parts[1], 'R') }
  if (text.L == null || text.R == null) return undefined
  const sides = {}
  let failure = false
  let mode = null
  for (const key of ['L', 'R']) {
    if (/^[–-]$/.test(text[key])) { sides[key] = null; continue }
    const one = readToken(text[key], ctx)
    if (!one || (one.mode !== 'reps' && one.mode !== 'time') || one.side || one.rows.length !== 1) return null
    if (mode && one.mode !== mode) return null
    mode = one.mode
    if (mode === 'time') { sides[key] = { ...one.rows[0], side: key }; continue }
    const { failure: f, ...side } = one.rows[0]
    if (f) failure = true
    sides[key] = { ...side, done: true }
  }
  if (!sides.L && !sides.R) return null
  // A hold per side is a row for each side, tagged for the session (history.js buildSets). A side
  // not done stays as an unchecked placeholder, so the pairing survives: without it two sets with
  // the same side skipped read as two adjacent rows for one side, and the row count halves the
  // sets a saved routine counts (history.js setsFromRows). No duration is guessed for it.
  if (mode === 'time') {
    const rows = ['L', 'R'].map(key => sides[key] || { sec: 0, w: 0, side: key, done: false })
    return { mode: 'time', meaning: null, side: true, rows }
  }
  for (const key of ['L', 'R']) if (!sides[key]) sides[key] = { w: 0, r: 0, done: false }
  const row = { w: Math.max(sides.L.w, sides.R.w), r: sides.L.r + sides.R.r, sides, ...(failure ? { failure: true } : {}) }
  return { mode: 'reps', meaning: null, side: true, rows: [row] }
}

/**
 * One set as written, as rows: `{ w, r }` (several for "140x5x3"), or a hold `{ sec, w }`. A
 * failure mark ("F"), an effort ("(RIR 2)", "RPE 8", "@8"), a drop-set ("100×8 ↘ 80×6"),
 * rest-pause bursts ("60x10+4+2") and bands ride along; "per side" sets `side`. Null when it is
 * not a set.
 */
function readToken(token, ctx) {
  let s = token.trim()
  const sided = readSides(s, ctx)
  if (sided !== undefined) return sided
  const extra = {}
  let side = false
  const stripSide = () => {
    const mark = sideMark().exec(s)
    if (mark) { side = true; s = s.slice(0, mark.index).trim() }
  }
  stripSide()
  let m = /\s*\(\s*(rir|rpe)\s*(\d+(?:[.,]\d+)?)\s*\)$/i.exec(s) || /\s+(rir|rpe)\s*(\d+(?:[.,]\d+)?)$/i.exec(s)
  let effort = m ? [m[1].toLowerCase(), numOf(m[2])] : null
  if (!m && (m = /\s*@\s*(\d+(?:[.,]\d+)?)$/.exec(s))) effort = ['rpe', numOf(m[1])]
  if (m) {
    const [kind, v] = effort
    if (!(v >= EFFORT[kind].min && v <= EFFORT[kind].max)) return null
    extra[kind] = v
    s = s.slice(0, m.index).trim()
  }
  if (!side) stripSide()
  const fail = new RegExp('\\s+(?:f|' + esc(t('F')) + ')$', 'i').exec(s)
  if (fail) { extra.failure = true; s = s.slice(0, fail.index).trim() }
  // A hold: "0:45", "30 seconds", "3 sets of 20 seconds", with its load after a dot
  // ("1:00 · 10"), as Copy as text writes it. Per side it stays one row a set here; the session
  // lays out the left and right rows (logTextEntries, history.js buildSets).
  const setsOf = /^(\d+)\s+sets?\s+of\s+(.+)$/i.exec(s)
  const holdCount = setsOf ? Number(setsOf[1]) : 1
  const hold = new RegExp(`^(?:(\\d{1,3}):([0-5]\\d)|(\\d+)\\s*(?:seconds?|secs?))(?:\\s*·\\s*${NUM}\\s*(kg|lbs?)?)?$`, 'i').exec(setsOf ? setsOf[2] : s)
  if (hold) {
    const sec = hold[1] != null ? Number(hold[1]) * 60 + Number(hold[2]) : Number(hold[3])
    const w = hold[4] ? numOf(hold[4]) : 0
    if (!(holdCount >= 1 && holdCount <= SHORTHAND_MAX_SETS) || !(sec >= 1 && sec <= LOG_LIMITS.maxSec) || !(w <= MAX_W)) return null
    const row = { sec, w: toStore(w, hold[5] ? unitWord(hold[5]) : ctx.unit, ctx.to), ...extra }
    return { mode: 'time', ...(side ? { side: true } : {}), rows: Array.from({ length: holdCount }, () => ({ ...row })) }
  }
  const parts = s.split(/\s*↘\s*/)
  let meaning = null
  const read = parts.map(raw => {
    const { part, meaning: said } = stripMeaning(raw)
    if (said) meaning = said
    return parts.length > 1 ? parseShorthand(part, sh(ctx)) : readOne(part, ctx)
  })
  if (read.some(x => !x)) return null
  const [main, ...drops] = read
  const sides = side ? { side: true } : {}
  if (drops.length) {
    if (main.length !== 1 || drops.some(d => d.length !== 1)) return null
    return { mode: 'reps', meaning, ...sides, rows: [{ ...main[0], ...extra, type: 'dropset', drops: drops.map(d => d[0]) }] }
  }
  return { mode: 'reps', meaning, ...sides, rows: main.map(row => ({ ...row, ...extra })) }
}

/**
 * A list of sets ("80x8, 80x7; 75x8"), or null. A comma with a space after it, or a semicolon,
 * separates sets; one with no space does too, unless it is the decimal comma of a weight. A unit
 * at the end ("140x5x3 lb", Copy as text's "(lb)") is the line's.
 */
function readList(text, ctx) {
  let s = text.trim()
  const tail = /\s*\((kg|lbs?)\)$/i.exec(s) || /\s+(kg|lbs?)$/i.exec(s)
  // "3x8 @ 60 kg": the unit is the weight's after "@", not the line's.
  if (tail && /[x×*]/i.test(s.slice(0, tail.index)) && !/@\s*\d+(?:[.,]\d+)?$/.test(s.slice(0, tail.index))) {
    ctx = { ...ctx, unit: unitWord(tail[1]) }
    s = s.slice(0, tail.index)
  }
  const parts = splitSets(s)
  if (!parts.length) return null
  const rows = []
  let mode = null, meaning = null, side = false
  for (const part of parts) {
    for (const one of part ? splitCommas(part, ctx) : [null]) {
      if (!one || (mode && one.mode !== mode)) return null
      mode = one.mode
      meaning = meaning || one.meaning || null
      side = side || !!one.side
      rows.push(...one.rows)
    }
  }
  return { mode, meaning, ...(side ? { side: true } : {}), rows }
}

// "100x5,100x5,102,5x5": each piece is a set, unless it is only the whole part of a weight whose
// decimal comma comes next ("102" + "5x5"); then the two are one.
function splitCommas(part, ctx) {
  const whole = readToken(part, ctx)
  if (whole || !part.includes(',')) return [whole]
  const out = []
  let acc = null
  for (const piece of part.split(',')) {
    acc = acc == null ? piece : acc + ',' + piece
    const one = readToken(acc, ctx)
    if (one) { out.push(one); acc = null }
  }
  return acc == null ? out : [null]
}

/**
 * Traindown performances: a load (a number, "bw" or "bw+25"), then "5r" reps, "3s" sets and "1f"
 * failures, several on one line. A load with no reps or sets is one rep, one set (the format's
 * rule). `loose`: a lone load counts; otherwise a line needs reps, sets or "bw" to be one, so a
 * plain number is not taken for a one-rep max. On a bodyweight exercise a number is the added load.
 */
function readTraindown(text, ctx, loose) {
  const tokens = text.trim().split(/\s+/)
  if (!loose && !tokens.some(x => /^(\d+[rsf]|bw(\+.*)?)$/i.test(x))) return null
  const perfs = []
  let cur = null
  for (const tok of tokens) {
    const load = new RegExp(`^(?:${NUM}|bw(?:\\+${NUM})?)$`, 'i').exec(tok)
    const count = /^(\d+)([rsf])$/i.exec(tok)
    if (load) {
      cur = { bw: load[1] == null, w: load[1] != null ? numOf(load[1]) : load[2] != null ? numOf(load[2]) : 0 }
      perfs.push(cur)
    } else if (count && cur) {
      const key = count[2].toLowerCase()
      if (key in cur) return null
      cur[key] = Number(count[1])
    } else return null
  }
  if (!perfs.length) return null
  const rows = []
  for (const p of perfs) {
    const r = p.r ?? 1, n = p.s ?? 1, f = p.f ?? 0
    if (p.bw && !ctx.bodyweight) return null
    if (!(r >= 1 && r <= MAX_R) || !(n >= 1 && n <= SHORTHAND_MAX_SETS) || !(f >= 0 && f <= n) || !(p.w >= 0 && p.w <= MAX_W)) return null
    const w = toStore(p.w, ctx.unit, ctx.to)
    for (let i = 0; i < n; i++) rows.push({ w, r, ...(i >= n - f ? { failure: true } : {}) })
  }
  return { mode: 'reps', meaning: null, rows }
}

/* ------------------------------------------------------------- cardio, carries -- */

// The pieces of a cardio set, each at most once, in any order: a time ("25:00", "1:02:00"), its
// minutes ("30 min"), a distance ("5 km", "3.1 mi", "2000 m"), a speed ("8 km/h", "5 mph"), Copy as
// text's pace ("5:00 /km", worked out again from the distance and time), incline and level.
const cardioParts = () => [
  ['pace', /^(\d{1,2}):([0-5]\d)\s*\/\s*(?:km|mi)\b/i],
  ['time', /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?![\d:])/],
  ['min', new RegExp(`^${NUM}\\s*(?:min|mins|minutes?)\\b`, 'i')],
  ['speed', new RegExp(`^${NUM}\\s*(km/h|kmh|kph|mph)(?![\\p{L}])`, 'iu')],
  ['dist', new RegExp(`^${NUM}\\s*(km|mi|m)(?![\\p{L}/])`, 'iu')],
  ...['{0}% incline', t('{0}% incline')].map(tmpl => ['incline', templateRe(tmpl)]),
  ...['Level {0}', t('Level {0}')].map(tmpl => ['level', templateRe(tmpl)]),
]

/**
 * One cardio set: `{ min, speed, km?, incline?, level? }` the way the workout screen stores one
 * (speed in km/h, distance in km, lib/distance.js), or null. It needs its time; minutes are whole,
 * as the screen keeps them. A distance stands in for the speed and is kept.
 */
function readCardioSet(text) {
  const got = {}
  let rest = text.trim()
  const parts = cardioParts()
  while ((rest = rest.replace(/^(?:\s+|·|@|in(?=\s))+/i, ''))) {
    const hit = parts.find(([, re]) => re.test(rest))
    if (!hit) return null
    const [key, re] = hit
    if (got[key]) return null
    got[key] = re.exec(rest)
    rest = rest.slice(got[key][0].length)
  }
  if (!got.time === !got.min || (got.pace && !got.dist) || (got.speed && got.dist)) return null
  const min = Math.round(got.time
    ? Number(got.time[1] || 0) * 60 + Number(got.time[2]) + Number(got.time[3]) / 60
    : numOf(got.min[1]))
  if (!(min >= 1 && min <= LOG_LIMITS.maxCardioMin)) return null
  const row = { min, speed: 0 }
  if (got.dist) {
    const v = numOf(got.dist[1]), u = got.dist[2].toLowerCase()
    const km = Math.round((u === 'mi' ? v * KMH_PER_MPH : u === 'm' ? v / 1000 : v) * 10000) / 10000
    if (!(km > 0)) return null
    row.km = km
    row.speed = Math.round(km / (min / 60) * 100) / 100
  } else if (got.speed) {
    const v = numOf(got.speed[1])
    row.speed = /^mph$/i.test(got.speed[2]) ? Math.round(v * KMH_PER_MPH * 100) / 100 : v
  }
  if (!(row.speed <= LOG_LIMITS.maxKmh)) return null
  const incline = got.incline ? clampIncline(numOf(got.incline[1])) : null
  const level = got.level ? clampLevel(numOf(got.level[1])) : null
  if (incline > 0) row.incline = incline
  if (level > 0) row.level = level
  return row
}

/**
 * A carry or a sled push: its distance, then its load, "40 m · 32" as Copy as text writes it
 * (history.js setLabel), "40 m 32 kg" or "20 yd". `{ m, w }`, metres always (lib/distance.js).
 */
function readCarrySet(text, ctx) {
  let s = text.trim()
  const fail = new RegExp('\\s+(?:f|' + esc(t('F')) + ')$', 'i').exec(s)
  if (fail) s = s.slice(0, fail.index).trim()
  const m = new RegExp(`^${NUM}\\s*(m|yd|km)(?:\\s*(?:·|[x×*@])?\\s*${NUM}\\s*(kg|lbs?)?)?$`, 'i').exec(s)
  if (!m || /,\d{3}$/.test(m[1])) return null
  const v = numOf(m[1]), u = m[2].toLowerCase()
  const metres = Math.round((u === 'yd' ? v * M_PER_YD : u === 'km' ? v * 1000 : v) * 10000) / 10000
  const w = m[3] != null ? numOf(m[3]) : 0
  if (!(metres > 0 && metres <= MAX_M) || !(w >= 0 && w <= MAX_W)) return null
  return { m: metres, w: toStore(w, m[4] ? unitWord(m[4]) : ctx.unit, ctx.to), ...(fail ? { failure: true } : {}) }
}

// A list of cardio sets or carries, as readList reads sets: null unless every one reads.
function readEach(text, mode, one) {
  const parts = splitSets(text)
  const rows = parts.map(one)
  return rows.length && rows.every(Boolean) ? { mode, meaning: null, rows } : null
}
const readCardio = text => readEach(text, 'cardio', readCardioSet)
const readCarry = (text, ctx) => readEach(text, 'distance', part => readCarrySet(part, ctx))

// The readers in the order a line under this header tries them: a Traindown movement ("Squat:")
// reads its own performances first, the app's form second; any other line the other way round.
// A cardio exercise reads cardio only; a carry its distance first.
function readSets(text, ctx, colon) {
  if (ctx.mode === 'cardio') return readCardio(text)
  if (ctx.mode === 'distance' && !colon) { const carry = readCarry(text, ctx); if (carry) return carry }
  return colon
    ? readTraindown(text, ctx, !ctx.bodyweight) || readList(text, ctx)
    : readList(text, ctx) || readTraindown(text, ctx, false)
}
// Whether the text is sets for some exercise, before it is known which: 'reps' for sets of reps,
// 'other' for a hold, cardio or a carry (which a line of a note can end in), else false.
function looksLikeSets(text, colon, base) {
  for (const bodyweight of [false, true]) {
    const sets = readSets(text, { ...base, unit: 'kg', to: 'kg', bodyweight }, colon)
    if (sets) return sets.mode === 'time' ? 'other' : 'reps'
  }
  return readCardio(text) || readCarry(text, { unit: 'kg', to: 'kg' }) ? 'other' : false
}
// Whether the text is sets with a band that is not one of yours: the names, else null. Both
// bodyweight and loaded, like looksLikeSets, since bare reps read only on bodyweight.
function looksLikeBands(text, base) {
  for (const bodyweight of [false, true]) {
    const names = readBandedUnknown(text, { ...base, unit: 'kg', to: 'kg', bodyweight })
    if (names) return names
  }
  return null
}

/* ------------------------------------------------------- the heading's facts -- */

// Copy as text's second heading line (lib/workout-text.js): the duration, the volume and the body
// weight, "58 min · 2,400 kg · Body weight 80 kg", in English or the language it was copied in.
// The numbers are the language's own (fmtNum): "2.400", "2 400", "٢٬٤٠٠" once latinDigits has
// run. Only the volume is always there: an import without a clock has no duration.
const GROUPED = "\\d(?:[\\d.,'’\\s\u066b\u066c]*\\d)?"
const loosePattern = tmpl => esc(tmpl).replace(/\\\{\d\\\}/g, '\\d+').replace(/\s+/g, '\\s*')
const factsCache = { key: null, re: null }
function factsPattern() {
  const key = t('{0} min') + '|' + t('{0}h {1}m') + '|' + t('Body weight')
  if (factsCache.key === key) return factsCache.re
  const any = list => '(?:' + [...new Set(list)].map(loosePattern).join('|') + ')'
  const dot = '\\s*·\\s*'
  const weight = GROUPED + '\\s*(?:kg|lbs?)'
  const dur = any(['{0}h {1}m', t('{0}h {1}m'), '{0} min', t('{0} min')])
  const bw = any(['Body weight', t('Body weight')]) + '\\s*' + weight
  factsCache.key = key
  factsCache.re = new RegExp(`^(?:${dur}${dot})?${weight}(?:${dot}${bw})?$`, 'iu')
  return factsCache.re
}
/** Whether a cleaned line is Copy as text's facts line. */
const isFactsLine = line => factsPattern().test(line.replace(/\u061c/g, ''))

/* ----------------------------------------------------------------- one line -- */

// `base`: what reading a set needs from the profile before the exercise is known (its bands).
function lexLine(raw, colonHeader, base, S) {
  const line = latinDigits(raw.replace(BIDI, '')).trim()
  if (!line) return { type: 'blank' }
  if (line.startsWith('@')) return { type: 'date', line }
  // A dated heading, as Copy as text writes one: "Push · Thu, 3 Sep 2026", or the date alone.
  if (/\d{4}/.test(line)) {
    const parts = line.split(' · ')
    const date = dateOf(parts.at(-1))
    if (date) return { type: 'dated', line, date, name: parts.slice(0, -1).join(' · ').trim() || null }
  }
  let m = /^#\s*([^:]*):\s*(.*)$/.exec(line)
  if (m) return { type: 'meta', line, key: m[1].trim().toLowerCase(), value: m[2].trim() }
  if ((m = /^\*\s*(.*)$/.exec(line))) return { type: 'tnote', line, text: m[1].trim() }
  if (looseKey(line) === looseKey('Superset') || looseKey(line) === looseKey(t('Superset'))) return { type: 'superset', line }
  if (looksLikeSets(line, colonHeader, base)) return { type: 'sets', line, str: line }
  const bandSets = looksLikeBands(line, base)
  if (bandSets) return { type: 'bandsets', line, str: line, bandNames: bandSets }
  // "+ Bench:" pairs it with the movement before it (Traindown's superset).
  const plus = /^\+\s*/.exec(line)
  const body = plus ? line.slice(plus[0].length) : line
  const words = body.split(/\s+/)
  let bands = null
  for (let i = 1; i < words.length; i++) {
    const head = words.slice(0, i).join(' ')
    const colon = /:$/.test(head)
    const rest = words.slice(i).join(' ')
    const sets = looksLikeSets(rest, colon, base)
    if (sets) return { type: 'ex', line, name: head.replace(/\s*:$/, ''), str: rest, colon, plus: !!plus, ...(sets === 'other' ? { loose: true } : {}) }
    if (!bands) {
      const names = looksLikeBands(rest, base)
      if (names) bands = { head: head.replace(/\s*:$/, ''), rest, names }
    }
  }
  // Sets with a band that is not one of yours name their exercise outright, or the line stays a
  // note: a line of a note can be band-shaped too ("did 3 × paused").
  if (bands && matchExerciseName(S, bands.head).strong) return { type: 'bands', line, name: bands.head, str: bands.rest, bandNames: bands.names }
  if (/:$/.test(body)) return { type: 'ex', line, name: body.replace(/\s*:$/, ''), str: null, colon: true, plus: !!plus }
  return { type: 'text', line }
}

/* ------------------------------------------------------------------- names -- */

const indexCache = new WeakMap()
// Every exercise by its shown name, its own name and its other names, in the language the app is
// in now (the cache is per profile object and per language).
function nameIndex(S) {
  const lang = exerciseNameFor(EXIDX['0025'] || {})
  const hit = indexCache.get(S)
  if (hit && hit.lang === lang) return hit.index
  const index = new Map()
  const add = (name, id) => {
    const k = looseKey(name)
    if (!k) return
    if (!index.has(k)) index.set(k, new Set())
    index.get(k).add(id)
  }
  for (const ex of allExercises(S)) {
    if (!ex?.id) continue
    const id = canonicalExId(ex.id)
    add(exerciseNameFor(ex), id)
    add(ex.n, id)
    for (const a of exerciseAliases(ex)) add(a, id)
  }
  indexCache.set(S, { lang, index })
  return index
}

/**
 * The exercise a typed name means: `{ id, strong }`, or `{ candidates, several }`. `strong` is a
 * name match rather than the importer's "every word is in it" guess, which is all a free-text line
 * may be read as an exercise on.
 */
export function matchExerciseName(S, name) {
  const text = String(name || '').trim()
  if (!text) return { candidates: [], several: false }
  const own = aliasMatches(S).get(nameKey(text))
  if (own && (EXIDX[own] || (S.customEx || []).some(c => c?.id === own))) return { id: own, strong: true }
  const ids = [...(nameIndex(S).get(looseKey(text)) || [])]
  // Your own exercise by its name first; then the names people log ("Squat" is the barbell back
  // squat, not the catalogue's bodyweight "squat"), the importer's table; then a shown name.
  const mine = ids.filter(id => isOwn(S, id))
  if (mine.length === 1) return { id: mine[0], strong: true }
  const lib = exerciseCandidates(text)
  if (lib.kind === 'alias' && lib.id && EXIDX[lib.id]) return { id: lib.id, strong: true }
  if (ids.length === 1) return { id: ids[0], strong: true }
  if (ids.length > 1) return { candidates: ids, several: true }
  const r = resolveExercise(S, text)
  if (r.id) return { id: r.id, strong: lib.kind !== 'near' }
  const candidates = (r.candidates || []).map(c => c.id)
  return { candidates, several: !!candidates.length && !/^no exercise/.test(r.problem || '') }
}

const isOwn = (S, id) => (S.customEx || []).find(c => c?.id === id)
const knownId = (S, id) => typeof id === 'string' && (!!EXIDX[id] || !!isOwn(S, id))
function bodyweightOf(S, id) {
  const cfg = { ...pickedExerciseConfig(id, undefined, S), id }
  return isBw(cfg) && !isAssisted(id)
}
const cardioEx = (S, id) => isCardio(id) || isOwn(S, id)?.bp === 'cardio'

/* ---------------------------------------------------------------- the text -- */

/**
 * What `text` says, against profile `S`. `picks`: { [at]: exerciseId | { id, name } }, the
 * exercise the person chose for the item starting on line `at`, over whatever its name matched;
 * with a `name`, only while that line still names it, so editing the text cannot move a pick
 * onto another exercise's line.
 *
 * Returns { name, note, items }. Each item covers one line or more (`at` its first, `text` the
 * lines as typed) and has a `kind`:
 *   exercise  matched, with `id`, `mode` ('reps' | 'time'), `sets` (rows in the profile's unit),
 *             `bodyweight`, and `dbLoad`, `note`, `sg` (its superset), `picked` when they apply
 *   nomatch   `name` matched no exercise (`candidates` only share a word with it)
 *   several   `name` is the name of more than one exercise (`candidates`)
 *   badsets   the exercise matched, its sets were not understood (for it: "10, 8" on a squat)
 *   nosets    an exercise with no sets
 *   unknown   not understood (`bandNames` when it names a band that is not one of yours)
 *   skipped   understood and left out: a Traindown date or detail, a heading line
 *   name      the heading, taken as the workout's name
 *   date      a heading that is a date (`date`, ISO), not a name
 *   note      a line of the workout's note
 * Copy as text's facts line under the heading (duration, volume, body weight) gives no item.
 *   later     a second session (a dated heading after the first one's exercises) and everything
 *             after it, in one item: left out, not merged into the first
 * An exercise item may also carry `side` (its sets are per side), `cardio` or `carry` (what the
 * exercise logs, for the hint on sets that did not read).
 *
 * `date` is the day a dated heading names (ISO), or null; the session is logged on the day picked.
 * `proposedDate` is that day when it is the text's one explicit, valid day up to today, else
 * null: a second day the text names is a conflict (`dateConflict` lists each distinct day), a
 * day after today is `dateInFuture`, and neither is ever resolved quietly. `today` (ISO) is the
 * day after-today is measured against; the real today when absent.
 * `sessions` holds every session on its own (`name`, `date`, `note`, `items`, and its own
 * `proposedDate`, `dateConflict`, `dateInFuture`), one per dated heading after exercises began;
 * the top level is the first session, with `later` past it as before.
 */
export function readLogText(S, text, { picks, today } = {}) {
  const profile = S?.unit === 'lb' ? 'lb' : 'kg'
  const day = /^\d{4}-\d{2}-\d{2}$/.test(today || '') ? today : todayISO()
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n').slice(0, LOG_TEXT_MAX_LINES)
  const base = { bands: bandsOf(S), restSec: Number(S?.restPauseSec) || 15 }
  // Two passes: a line under a "Squat:" header reads Traindown's bare loads, so the header's colon
  // has to be known when its lines are lexed.
  const lexed = []
  let colonHeader = false
  for (const raw of lines) {
    const l = lexLine(raw, colonHeader, base, S)
    if (l.type === 'ex') colonHeader = l.colon
    else if (l.type === 'blank' || l.type === 'text') colonHeader = false
    lexed.push(l)
  }
  // The first block (up to a blank line) is the heading when it has no exercise in it and
  // something follows: Copy as text's name and date, a notes app's title.
  const firstBlock = []
  const i0 = lexed.findIndex(l => l.type !== 'blank')
  for (let i = i0; i >= 0 && i < lexed.length && lexed[i].type !== 'blank'; i++) firstBlock.push(i)
  // The line under it, when it is Copy as text's own facts ("58 min · 2,400 kg"), is read and
  // dropped: whatever it was lexed as, it is no note, no name and no exercise.
  if (firstBlock.length > 1 && ['text', 'dated'].includes(lexed[firstBlock[0]].type) && isFactsLine(lexed[firstBlock[1]].line)) {
    lexed[firstBlock[1]] = { type: 'facts', line: lexed[firstBlock[1]].line }
  }
  const headingBlock = firstBlock.length && ['text', 'dated'].includes(lexed[firstBlock[0]].type)
    && !firstBlock.some(i => ['ex', 'sets', 'bands', 'bandsets', 'superset', 'tnote'].includes(lexed[i].type))
    && lexed.slice(firstBlock.at(-1) + 1).some(l => l.type !== 'blank')
  const inHeading = new Set(headingBlock ? firstBlock : [])

  const newSession = () => ({ items: [], noteLines: [], name: null, date: null, extraDates: [], headed: false, unit: null, cur: null, seen: false, group: null })
  const sessions = [newSession()]
  const st = () => sessions.at(-1)
  let groups = 0
  let boundaryAt = -1
  const nextInBlock = i => (lexed[i + 1] && lexed[i + 1].type !== 'blank' ? lexed[i + 1] : null)
  const startExercise = (s, i, l, exName, str, colon, plus) => {
    const sg = plus && s.cur ? (s.cur.sg ||= `text-sg-${++groups}`) : s.group
    s.cur = { at: i, lines: [l.line], name: exName, strs: str ? [str] : [], colon, notes: [], unit: s.unit, ...(sg ? { sg } : {}) }
    s.items.push(s.cur)
    s.seen = true
  }
  const handle = (s, l, i) => {
    if (l.type === 'blank') { s.cur = null; s.group = null; return }
    if (l.type === 'facts') return
    if (l.type === 'meta' && l.key === 'unit' && /^(kgs?|lbs?)$/i.test(l.value)) { s.unit = unitWord(l.value); return }
    if (l.type === 'date' || l.type === 'meta') { s.items.push({ at: i, text: l.line, kind: 'skipped' }); return }
    if (l.type === 'dated') {
      if (inHeading.has(i)) s.headed = true
      if (s.date == null) s.date = l.date
      else if (l.date !== s.date && !s.extraDates.includes(l.date)) s.extraDates.push(l.date)
      if (l.name && s.name == null) { s.name = l.name.slice(0, 80); s.items.push({ at: i, text: l.line, kind: 'name' }) }
      else s.items.push({ at: i, text: l.line, kind: 'date', date: l.date })
      return
    }
    if (inHeading.has(i)) {
      // The heading's first line is the name; a dated one already said whether there is one.
      if (!s.headed) {
        s.headed = true
        s.name = l.line.split(' · ')[0].trim().slice(0, 80) || null
        s.items.push({ at: i, text: l.line, kind: 'name' })
      } else s.items.push({ at: i, text: l.line, kind: 'skipped' })
      return
    }
    if (l.type === 'superset') { s.group = `text-sg-${++groups}`; s.cur = null; return }
    if (l.type === 'tnote') {
      if (s.cur) s.cur.notes.push(l.text)
      else { s.noteLines.push(l.text); s.items.push({ at: i, text: l.text, kind: 'note' }) }
      return
    }
    // A line of a note can end in a time or a distance ("felt easy for 30 min"): under an
    // exercise, such a line is its note unless it names an exercise.
    const loose = l.type === 'ex' && l.loose && s.cur && !l.colon && !l.plus && !(picks && Object.hasOwn(picks, i)) && !matchExerciseName(S, l.name).strong
    if (l.type === 'ex' && !loose) { startExercise(s, i, l, l.name, l.str, l.colon, l.plus); return }
    if (l.type === 'sets') {
      if (s.cur) { s.cur.strs.push(l.str); s.cur.lines.push(l.line) } else s.items.push({ at: i, text: l.line, kind: 'unknown' })
      return
    }
    // Sets with a band that is not one of yours: left out, the band named so it can be added.
    // A named one ends the exercise above it, so a set-only line that follows cannot be logged
    // against it; a set-only one is skipped and the exercise stays open. A named one still starts
    // the session, so a later date opens a new one.
    if (l.type === 'bands' || l.type === 'bandsets') {
      if (l.name) { s.cur = null; s.seen = true }
      s.items.push({ at: i, text: l.line, kind: 'unknown', ...(l.name ? { name: l.name } : {}), bandNames: l.bandNames })
      return
    }
    // Free text: an exercise when sets follow it, or when it names one outright; else a note
    // under the exercise above it, the workout's note after the exercises, or not understood.
    if (nextInBlock(i)?.type === 'sets') { startExercise(s, i, l, l.line, null, false, false); return }
    if (triedSets(l.line)) { s.items.push({ at: i, text: l.line, kind: 'unknown' }); return }
    if (matchExerciseName(S, l.line).strong) { startExercise(s, i, l, l.line, null, false, false); return }
    if (s.cur) { s.cur.notes.push(l.line); return }
    if (s.seen) { s.noteLines.push(l.line); s.items.push({ at: i, text: l.line, kind: 'note' }); return }
    s.items.push({ at: i, text: l.line, kind: 'unknown' })
  }

  lexed.forEach((l, i) => {
    // A second session: a dated heading after the session's exercises starts a new one, never
    // merged into it. Each keeps its own name, date, exercises, notes and sets.
    if ((l.type === 'dated' || l.type === 'date') && st().seen) {
      if (boundaryAt < 0) boundaryAt = i
      // A file's "# unit: lbs" is written once for the whole log, so a later session keeps it
      // until its own declaration says otherwise.
      const fresh = newSession()
      fresh.unit = st().unit
      sessions.push(fresh)
      // Copy as text's facts line under the new session's heading reads and drops, as the first's.
      const next = lexed[i + 1]
      if (next && next.type !== 'blank' && isFactsLine(next.line)) lexed[i + 1] = { type: 'facts', line: next.line }
    }
    handle(st(), l, i)
  })

  const done = sessions.map(s => {
    const out = s.items.map(item => (item.kind ? item : resolveItem(S, item, { picks, to: profile, base })))
    // A superset needs two exercises in it to be one; pairs never cross sessions.
    const count = {}
    for (const it of out) if (it.kind === 'exercise' && it.sg) count[it.sg] = (count[it.sg] || 0) + 1
    for (const it of out) if (it.sg && !(it.kind === 'exercise' && count[it.sg] > 1)) delete it.sg
    const dateConflict = s.extraDates.length ? [s.date, ...s.extraDates] : null
    const dateInFuture = s.date != null && s.date > day
    const proposedDate = s.date != null && !dateConflict && !dateInFuture ? s.date : null
    return { name: s.name, date: s.date, note: s.noteLines.join('\n').slice(0, 500), items: out, proposedDate, dateConflict, dateInFuture }
  })
  const [first] = done
  // The top level is the first session; a second session onwards is one later item, as before.
  const items = boundaryAt < 0 ? first.items : [...first.items,
    { at: boundaryAt, text: lexed.slice(boundaryAt).filter(l => l.type !== 'blank').map(l => l.line).join('\n'), kind: 'later' }]
  return { ...first, items, sessions: done }
}

function resolveItem(S, raw, { picks, to, base }) {
  const item = { at: raw.at, text: raw.lines.join('\n'), name: raw.name, ...(raw.sg ? { sg: raw.sg } : {}) }
  const note = raw.notes.join('\n').trim().slice(0, 280)
  // A pick holds while its line still names what it was picked for ({ id, name }).
  const p = picks && Object.hasOwn(picks, raw.at) ? picks[raw.at] : null
  const pick = typeof p === 'string' ? p : p && p.name === raw.name ? p.id : null
  const hit = knownId(S, pick) ? { id: pick, picked: true } : matchExerciseName(S, raw.name)
  if (!hit.id) return { ...item, kind: hit.several ? 'several' : 'nomatch', candidates: hit.candidates || [], ...(note ? { note } : {}) }
  const id = hit.id
  const bodyweight = bodyweightOf(S, id)
  // What the exercise logs: cardio is minutes and speed or distance, a carry metres and a load.
  const exMode = cardioEx(S, id) ? 'cardio' : modeOf({ ...pickedExerciseConfig(id, undefined, S), id })
  const known = {
    ...item, id, bodyweight, ...(hit.picked ? { picked: true } : {}), ...(note ? { note } : {}),
    ...(exMode === 'cardio' ? { cardio: true } : exMode === 'distance' ? { carry: true } : {}),
  }
  if (!raw.strs.length) return { ...known, kind: 'nosets' }
  const ctx = { ...base, unit: raw.unit || to, to, bodyweight, mode: exMode }
  const read = raw.strs.map(s => readSets(s, ctx, raw.colon))
  const mode = read[0]?.mode
  const sets = read.flatMap(r => r?.rows || [])
  if (read.some(r => !r || r.mode !== mode) || !sets.length || sets.length > LOG_LIMITS.maxSets) return { ...known, kind: 'badsets' }
  const meaning = read.map(r => r.meaning).find(Boolean)
  const side = (mode === 'reps' || mode === 'time') && read.some(r => r.side)
  return { ...known, kind: 'exercise', mode, sets, ...(side ? { side: true } : {}), ...(meaning && !bodyweight ? { dbLoad: meaning } : {}) }
}

/* --------------------------------------------------------------- the session -- */

/**
 * The session entries the understood exercises open with, built the way an exercise added to a
 * freestyle session is (freestyleConfig, buildSessionEntry) and every set ticked, as "Type sets"
 * (set-shorthand.js applyShorthand) logs them. `S` is the history the session is held against:
 * backfill.js historyAsOf for its day. Only `kind: 'exercise'` items become entries.
 */
export function logTextEntries(S, items) {
  return (items || []).filter(it => it?.kind === 'exercise' && knownId(S, it.id)).map(it => {
    const seed = freestyleConfig(S, { id: it.id, ...pickedExerciseConfig(it.id, it.mode, S) })
    const cfg = { ...seed, mode: it.mode }
    // "per side" in the text makes this session's exercise one logged per side (history.js isPerSide).
    if (it.mode === 'time' && it.side) cfg.side = true
    else if (it.mode !== 'reps') delete cfg.side
    else if (it.side) cfg.side = true
    const built = buildSessionEntry(S, it.id, cfg, null)
    const target = it.dbLoad ? { ...built.target, dbLoad: it.dbLoad } : built.target
    const failure = s => (s.failure ? { failure: true } : {})
    let sets
    if (it.mode === 'time') {
      // Per side, each hold is a left and a right row (history.js buildSets); sides written out
      // ("L 0:30 · R 0:45") keep their tags and their own durations. A side skipped in the text
      // stays unchecked, so the pair it belongs to is still a pair.
      sets = it.sets.flatMap(s => {
        const row = { sec: s.sec, w: s.w || 0, done: s.done !== false, ...failure(s) }
        if (!it.side) return [row]
        if (s.side === 'L' || s.side === 'R') return [{ ...row, side: s.side }]
        return [{ ...row, side: 'L' }, { ...row, side: 'R' }]
      })
    } else if (it.mode === 'cardio') {
      sets = it.sets.map(s => ({ ...s, done: true }))
    } else if (it.mode === 'distance') {
      sets = it.sets.map(s => ({ m: s.m, w: s.w || 0, done: true, ...failure(s) }))
    } else {
      const perSide = isPerSide(target)
      sets = applyShorthand({ target, sets: [] }, it.sets.map(({ w, r }) => ({ w, r })), { perSide }).sets
        .map((row, i) => {
          const { w: _w, r: _r, sides, failure: _f, bands, ...extra } = it.sets[i]
          const own = { ...failure(it.sets[i]), ...(bands ? { bands } : {}) }
          if (!perSide) return { ...row, ...extra, ...own }
          // Per side, what the text said of a set (its effort, bursts or drops) is each side's,
          // or each side's own when it was written per side ("L 20×10 · R 20×8").
          const each = side => ({ ...row.sides[side], ...(sides ? sides[side] : extra) })
          return { ...syncSideAggregate({ ...row, sides: { L: each('L'), R: each('R') } }), ...own }
        })
    }
    const entry = { id: it.id, ...(it.sg ? { sg: it.sg } : {}), ...built, target, sets, ...(it.note ? { note: it.note } : {}) }
    entry.topW = bestWeightForEntry(entry) || null
    return entry
  })
}
