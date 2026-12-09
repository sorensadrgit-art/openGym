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
// Not read (the line says so instead): cardio, distance, rest-pause bursts, sets logged per side,
// bands; Traindown's dates (the date is the one picked for the session), its metadata other than
// the unit, and more than one session in one text.
import { parseShorthand, applyShorthand, SHORTHAND_MAX_SETS } from './set-shorthand.js'
import { resolveExercise, LOG_LIMITS } from './log-workout.js'
import { exerciseCandidates } from './import-csv.js'
import { aliasMatches, nameKey } from './import-choices.js'
import { allExercises, canonicalExId, EXIDX, isAssisted, isCardio } from './exercises.js'
import { exerciseAliases } from './exercise-aliases.js'
import { exerciseNameFor, t } from './i18n-core.js'
import { isBw, isPerSide, pickedExerciseConfig, freestyleConfig, bestWeightForEntry, EFFORT } from './history.js'
import { buildSessionEntry } from './session-start.js'
import { latinDigits } from './number-input.js'
import { convertExact, EXACT_STORE } from './units.js'

export const LOG_TEXT_MAX_LINES = 300
const MAX_W = 2000
const MAX_R = 999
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

/**
 * One set as written, as rows: `{ w, r }` (several for "140x5x3"), or a hold `{ sec, w }`. A
 * failure mark ("F"), an effort ("(RIR 2)", "RPE 8", "@8") and a drop-set ("100×8 ↘ 80×6") ride
 * along. Null when it is not a set.
 */
function readToken(token, ctx) {
  let s = token.trim()
  const extra = {}
  let m = /\s*\(\s*(rir|rpe)\s*(\d+(?:[.,]\d+)?)\s*\)$/i.exec(s) || /\s+(rir|rpe)\s*(\d+(?:[.,]\d+)?)$/i.exec(s)
  let effort = m ? [m[1].toLowerCase(), numOf(m[2])] : null
  if (!m && (m = /\s*@\s*(\d+(?:[.,]\d+)?)$/.exec(s))) effort = ['rpe', numOf(m[1])]
  if (m) {
    const [kind, v] = effort
    if (!(v >= EFFORT[kind].min && v <= EFFORT[kind].max)) return null
    extra[kind] = v
    s = s.slice(0, m.index).trim()
  }
  const fail = new RegExp('\\s+(?:f|' + esc(t('F')) + ')$', 'i').exec(s)
  if (fail) { extra.failure = true; s = s.slice(0, fail.index).trim() }
  // A hold: "0:45", with its load after a dot ("1:00 · 10"), as Copy as text writes it.
  const hold = new RegExp(`^(\\d{1,3}):([0-5]\\d)(?:\\s*·\\s*${NUM}\\s*(kg|lbs?)?)?$`, 'i').exec(s)
  if (hold) {
    const sec = Number(hold[1]) * 60 + Number(hold[2])
    const w = hold[3] ? numOf(hold[3]) : 0
    if (!(sec >= 1 && sec <= LOG_LIMITS.maxSec) || !(w <= MAX_W)) return null
    return { mode: 'time', rows: [{ sec, w: toStore(w, hold[4] ? unitWord(hold[4]) : ctx.unit, ctx.to), ...extra }] }
  }
  const parts = s.split(/\s*↘\s*/)
  let meaning = null
  const read = parts.map(raw => {
    const { part, meaning: said } = stripMeaning(raw)
    if (said) meaning = said
    return parseShorthand(part, { unit: ctx.unit, to: ctx.to, bodyweight: ctx.bodyweight })
  })
  if (read.some(x => !x)) return null
  const [main, ...drops] = read
  if (drops.length) {
    if (main.length !== 1 || drops.some(d => d.length !== 1)) return null
    return { mode: 'reps', meaning, rows: [{ ...main[0], ...extra, type: 'dropset', drops: drops.map(d => d[0]) }] }
  }
  return { mode: 'reps', meaning, rows: main.map(row => ({ ...row, ...extra })) }
}

/**
 * A list of sets ("80x8, 80x7; 75x8"), or null. A comma with a space after it, or a semicolon,
 * separates sets; one with no space does too, unless it is the decimal comma of a weight. A unit
 * at the end ("140x5x3 lb", Copy as text's "(lb)") is the line's.
 */
function readList(text, ctx) {
  let s = text.trim()
  const tail = /\s*\((kg|lbs?)\)$/i.exec(s) || /\s+(kg|lbs?)$/i.exec(s)
  if (tail && /[x×*]/i.test(s.slice(0, tail.index))) {
    ctx = { ...ctx, unit: unitWord(tail[1]) }
    s = s.slice(0, tail.index)
  }
  const parts = s.split(/\s*;\s*|,\s+/).map(p => p.trim())
  while (parts.length && !parts.at(-1)) parts.pop()
  if (!parts.length) return null
  const rows = []
  let mode = null, meaning = null
  for (const part of parts) {
    for (const one of part ? splitCommas(part, ctx) : [null]) {
      if (!one || (mode && one.mode !== mode)) return null
      mode = one.mode
      meaning = meaning || one.meaning || null
      rows.push(...one.rows)
    }
  }
  return { mode, meaning, rows }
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

// The readers in the order a line under this header tries them: a Traindown movement ("Squat:")
// reads its own performances first, the app's form second; any other line the other way round.
function readSets(text, ctx, colon) {
  return colon
    ? readTraindown(text, ctx, !ctx.bodyweight) || readList(text, ctx)
    : readList(text, ctx) || readTraindown(text, ctx, false)
}
// Whether the text is sets for some exercise, before it is known which.
const looksLikeSets = (text, colon) => [false, true].some(bodyweight => readSets(text, { unit: 'kg', to: 'kg', bodyweight }, colon))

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

function lexLine(raw, colonHeader) {
  const line = latinDigits(raw.replace(BIDI, '')).trim()
  if (!line) return { type: 'blank' }
  if (line.startsWith('@')) return { type: 'date', line }
  let m = /^#\s*([^:]*):\s*(.*)$/.exec(line)
  if (m) return { type: 'meta', line, key: m[1].trim().toLowerCase(), value: m[2].trim() }
  if ((m = /^\*\s*(.*)$/.exec(line))) return { type: 'tnote', line, text: m[1].trim() }
  if (looseKey(line) === looseKey('Superset') || looseKey(line) === looseKey(t('Superset'))) return { type: 'superset', line }
  if (looksLikeSets(line, colonHeader)) return { type: 'sets', line, str: line }
  // "+ Bench:" pairs it with the movement before it (Traindown's superset).
  const plus = /^\+\s*/.exec(line)
  const body = plus ? line.slice(plus[0].length) : line
  const words = body.split(/\s+/)
  for (let i = 1; i < words.length; i++) {
    const head = words.slice(0, i).join(' ')
    const colon = /:$/.test(head)
    const rest = words.slice(i).join(' ')
    if (looksLikeSets(rest, colon)) return { type: 'ex', line, name: head.replace(/\s*:$/, ''), str: rest, colon, plus: !!plus }
  }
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
 *   unknown   not understood
 *   skipped   understood and left out: a Traindown date or detail, a heading line
 *   name      the heading, taken as the workout's name
 *   note      a line of the workout's note
 * Copy as text's facts line under the heading (duration, volume, body weight) gives no item.
 */
export function readLogText(S, text, { picks } = {}) {
  const profile = S?.unit === 'lb' ? 'lb' : 'kg'
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n').slice(0, LOG_TEXT_MAX_LINES)
  // Two passes: a line under a "Squat:" header reads Traindown's bare loads, so the header's colon
  // has to be known when its lines are lexed.
  const lexed = []
  let colonHeader = false
  for (const raw of lines) {
    const l = lexLine(raw, colonHeader)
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
  if (firstBlock.length > 1 && lexed[firstBlock[0]].type === 'text' && isFactsLine(lexed[firstBlock[1]].line)) {
    lexed[firstBlock[1]] = { type: 'facts', line: lexed[firstBlock[1]].line }
  }
  const headingBlock = firstBlock.length && lexed[firstBlock[0]].type === 'text'
    && !firstBlock.some(i => ['ex', 'sets', 'superset', 'tnote'].includes(lexed[i].type))
    && lexed.slice(firstBlock.at(-1) + 1).some(l => l.type !== 'blank')
  const inHeading = new Set(headingBlock ? firstBlock : [])

  const items = []
  const noteLines = []
  let name = null
  let unit = null
  let cur = null
  let seen = false
  let group = null
  let groups = 0
  const nextInBlock = i => (lexed[i + 1] && lexed[i + 1].type !== 'blank' ? lexed[i + 1] : null)
  const startExercise = (i, l, exName, str, colon, plus) => {
    const sg = plus && cur ? (cur.sg ||= `text-sg-${++groups}`) : group
    cur = { at: i, lines: [l.line], name: exName, strs: str ? [str] : [], colon, notes: [], unit, ...(sg ? { sg } : {}) }
    items.push(cur)
    seen = true
  }

  lexed.forEach((l, i) => {
    if (l.type === 'blank') { cur = null; group = null; return }
    if (l.type === 'facts') return
    if (l.type === 'meta' && l.key === 'unit' && /^(kgs?|lbs?)$/i.test(l.value)) { unit = unitWord(l.value); return }
    if (l.type === 'date' || l.type === 'meta') { items.push({ at: i, text: l.line, kind: 'skipped' }); return }
    if (inHeading.has(i)) {
      if (name == null) {
        name = l.line.split(' · ')[0].trim().slice(0, 80) || null
        items.push({ at: i, text: l.line, kind: 'name' })
      } else items.push({ at: i, text: l.line, kind: 'skipped' })
      return
    }
    if (l.type === 'superset') { group = `text-sg-${++groups}`; cur = null; return }
    if (l.type === 'tnote') {
      if (cur) cur.notes.push(l.text)
      else { noteLines.push(l.text); items.push({ at: i, text: l.text, kind: 'note' }) }
      return
    }
    if (l.type === 'ex') { startExercise(i, l, l.name, l.str, l.colon, l.plus); return }
    if (l.type === 'sets') {
      if (cur) { cur.strs.push(l.str); cur.lines.push(l.line) } else items.push({ at: i, text: l.line, kind: 'unknown' })
      return
    }
    // Free text: an exercise when sets follow it, or when it names one outright; else a note
    // under the exercise above it, the workout's note after the exercises, or not understood.
    if (nextInBlock(i)?.type === 'sets') { startExercise(i, l, l.line, null, false, false); return }
    if (triedSets(l.line)) { items.push({ at: i, text: l.line, kind: 'unknown' }); return }
    if (matchExerciseName(S, l.line).strong) { startExercise(i, l, l.line, null, false, false); return }
    if (cur) { cur.notes.push(l.line); return }
    if (seen) { noteLines.push(l.line); items.push({ at: i, text: l.line, kind: 'note' }); return }
    items.push({ at: i, text: l.line, kind: 'unknown' })
  })

  const out = items.map(item => (item.kind ? item : resolveItem(S, item, { picks, to: profile })))
  // A superset needs two exercises in it to be one.
  const count = {}
  for (const it of out) if (it.kind === 'exercise' && it.sg) count[it.sg] = (count[it.sg] || 0) + 1
  for (const it of out) if (it.sg && !(it.kind === 'exercise' && count[it.sg] > 1)) delete it.sg
  return { name, note: noteLines.join('\n').slice(0, 500), items: out }
}

function resolveItem(S, raw, { picks, to }) {
  const base = { at: raw.at, text: raw.lines.join('\n'), name: raw.name, ...(raw.sg ? { sg: raw.sg } : {}) }
  const note = raw.notes.join('\n').trim().slice(0, 280)
  // A pick holds while its line still names what it was picked for ({ id, name }).
  const p = picks && Object.hasOwn(picks, raw.at) ? picks[raw.at] : null
  const pick = typeof p === 'string' ? p : p && p.name === raw.name ? p.id : null
  const hit = knownId(S, pick) ? { id: pick, picked: true } : matchExerciseName(S, raw.name)
  if (!hit.id) return { ...base, kind: hit.several ? 'several' : 'nomatch', candidates: hit.candidates || [], ...(note ? { note } : {}) }
  const id = hit.id
  const bodyweight = bodyweightOf(S, id)
  const known = { ...base, id, bodyweight, ...(hit.picked ? { picked: true } : {}), ...(note ? { note } : {}) }
  if (!raw.strs.length) return { ...known, kind: 'nosets' }
  if (cardioEx(S, id)) return { ...known, kind: 'badsets' }
  const ctx = { unit: raw.unit || to, to, bodyweight }
  const read = raw.strs.map(s => readSets(s, ctx, raw.colon))
  const mode = read[0]?.mode
  const sets = read.flatMap(r => r?.rows || [])
  if (read.some(r => !r || r.mode !== mode) || !sets.length || sets.length > LOG_LIMITS.maxSets) return { ...known, kind: 'badsets' }
  const meaning = read.map(r => r.meaning).find(Boolean)
  return { ...known, kind: 'exercise', mode, sets, ...(meaning && !bodyweight ? { dbLoad: meaning } : {}) }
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
    if (it.mode === 'time') delete cfg.side
    const built = buildSessionEntry(S, it.id, cfg, null)
    const target = it.dbLoad ? { ...built.target, dbLoad: it.dbLoad } : built.target
    let sets
    if (it.mode === 'time') {
      sets = it.sets.map(s => ({ sec: s.sec, w: s.w || 0, done: true, ...(s.failure ? { failure: true } : {}) }))
    } else {
      const perSide = isPerSide(target)
      sets = applyShorthand({ target, sets: [] }, it.sets.map(({ w, r }) => ({ w, r })), { perSide }).sets
        .map((row, i) => {
          const { w: _w, r: _r, ...extra } = it.sets[i]
          return perSide ? (extra.failure ? { ...row, failure: true } : row) : { ...row, ...extra }
        })
    }
    const entry = { id: it.id, ...(it.sg ? { sg: it.sg } : {}), ...built, target, sets, ...(it.note ? { note: it.note } : {}) }
    entry.topW = bestWeightForEntry(entry) || null
    return entry
  })
}
