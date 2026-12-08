// Two things the weigh-ins say once there are enough of them (round 2, N17): which weekday you
// usually weigh in heavier or lighter on (the weekend's salt shows up on Monday), and which
// single weigh-in sits so far from the weeks before it that it is worth a second look: a typo,
// clothes on, another scale. Neither is a verdict about the body; the screen only says
// "unusual", and the person decides. Pure: the cards read these, nothing is stored.
import { isoOf } from './format.js'
import { weightTrend } from './bodyweight.js'

const DAY = 86400000
const dayMs = iso => new Date(iso + 'T12:00:00').getTime()
const byDay = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)
const valid = bodyweight => (Array.isArray(bodyweight) ? bodyweight : []).filter(b => b?.d && Number(b.w) > 0)

// ---- Unusual weigh-ins -----------------------------------------------------------------------
// Each weigh-in against the ones of the four weeks before it (a rolling z-score): far from their
// mean, measured in their own spread, is unusual. Too few weigh-ins before it and it is not
// judged at all. A very steady scale has almost no spread, and an ordinary overnight swing would
// then look huge, so the spread counts as at least half a percent of body weight (0.4 kg at
// 80 kg: a weigh-in has to sit a full kilo off before it is flagged). A flagged weigh-in is left
// out of the window of the days after it, so one typo does not hide the next. And when the next
// weigh-in sits at the same new level, the weight really moved: neither is flagged.
export const UNUSUAL_WINDOW_DAYS = 28
export const UNUSUAL_MIN_SAMPLES = 8
export const UNUSUAL_Z = 2.5
export const UNUSUAL_MIN_SPREAD = 0.005

/**
 * The unusual weigh-ins, oldest first: [{ d, w, mean, z }], `mean` the window's mean it was
 * compared with and `z` how many spreads away it sits (signed: below is negative). Each day's
 * value (`w`, the one every chart plots) is what is judged. The stored order is not relied on.
 */
export function unusualReadings(bodyweight, { windowDays = UNUSUAL_WINDOW_DAYS, minSamples = UNUSUAL_MIN_SAMPLES, z: zMin = UNUSUAL_Z } = {}) {
  const pts = valid(bodyweight).map(b => ({ d: b.d, w: Number(b.w), x: dayMs(b.d) })).sort(byDay)
  // `kept` stays in day order (a weigh-in taken back as real is the one just before), so the
  // window is a slice from `start`, which only ever moves forward.
  const kept = [], flagged = new Map()
  let prev = null, start = 0
  for (const p of pts) {
    const from = p.x - windowDays * DAY
    while (start < kept.length && kept[start].x < from) start++
    const win = kept.slice(start)
    let odd = null
    if (win.length >= minSamples) {
      const mean = win.reduce((s, q) => s + q.w, 0) / win.length
      const sd = Math.sqrt(win.reduce((s, q) => s + (q.w - mean) ** 2, 0) / (win.length - 1))
      const z = (p.w - mean) / Math.max(sd, mean * UNUSUAL_MIN_SPREAD)
      if (Math.abs(z) >= zMin) odd = { d: p.d, w: p.w, mean, z }
    }
    // The weigh-in before sits at this one's level, not at the usual one: the weight moved.
    if (odd && prev && Math.abs(p.w - prev.w) <= Math.abs(p.w - odd.mean) / 2) {
      if (flagged.delete(prev.d)) kept.push(prev)
      odd = null
    }
    if (odd) flagged.set(p.d, odd)
    else kept.push(p)
    prev = p
  }
  return [...flagged.values()]
}

/** The unusual weigh-ins of the last `days` up to `now`, newest first. */
export function recentUnusual(bodyweight, { now = Date.now(), days = 30 } = {}) {
  const from = isoOf(new Date(now - (days - 1) * DAY)), to = isoOf(new Date(now))
  return unusualReadings(bodyweight).filter(x => x.d >= from && x.d <= to).reverse()
}

// ---- Weekday pattern -------------------------------------------------------------------------
// How far each weekday's weigh-ins sit from where the weight was heading that day, averaged per
// weekday. The yardstick is a straight line fitted through the other weigh-ins of the same stretch
// (lib/bodyweight.js weightTrend's segments, so a long break starts afresh) within two weeks
// either side, read at the weigh-in's own date: the weigh-in is left out, so it does not pull
// its own yardstick towards itself, and the line follows a cut or a bulk however the weigh-ins
// are spaced. (A yardstick read off the weigh-in before was a different number of days old on
// each weekday, so weighing in only Monday to Wednesday during a cut made Mondays look lighter.)
// What is left in common is taken out too: the weekdays are compared with each other.
// A weekday needs at least five weigh-ins, and three weekdays are needed: with two, "heavier on
// Mondays" and "lighter on Thursdays" are the same fact. Only the last half year counts, so an
// old habit fades out; unusual weigh-ins count not at all, so one typo does not make a pattern.
export const PATTERN_MIN_PER_DAY = 5
export const PATTERN_MIN_DAYS = 3
export const PATTERN_WINDOW_DAYS = 182
// Smaller than this and "about 0.1 kg heavier" is noise said with a straight face.
export const PATTERN_MIN_SHIFT = { kg: 0.3, lb: 0.6 }

export const PATTERN_FIT_DAYS = 14
export const PATTERN_FIT_MIN = 4

// The straight line through the other weigh-ins of `pts[i]`'s stretch within PATTERN_FIT_DAYS
// either side, read at its date; null with too few of them or all on one day.
function baselineAt(pts, i) {
  const p = pts[i]
  let n = 0, sx = 0, sy = 0
  const near = []
  for (let j = 0; j < pts.length; j++) {
    const q = pts[j]
    if (j === i || q.seg !== p.seg || Math.abs(q.x - p.x) > PATTERN_FIT_DAYS) continue
    near.push(q); n++; sx += q.x; sy += q.w
  }
  if (n < PATTERN_FIT_MIN) return null
  const mx = sx / n, my = sy / n
  let sxx = 0, sxy = 0
  for (const q of near) { sxx += (q.x - mx) ** 2; sxy += (q.x - mx) * (q.w - my) }
  if (!(sxx > 0)) return null
  return my + (sxy / sxx) * (p.x - mx)
}

/**
 * Each weekday's mean distance from the trend: { days: [{ dow, n, dev }], top }, `dow` 0 for
 * Sunday as Date.getDay, `dev` in the weigh-ins' own unit (positive is heavier), only weekdays
 * with enough weigh-ins listed. `top` is the weekday furthest from the rest, or null when none is
 * far enough (PATTERN_MIN_SHIFT in `unit`) or too few weekdays have enough weigh-ins.
 */
export function weekdayPattern(bodyweight, { unit = 'kg', now = Date.now(), days = PATTERN_WINDOW_DAYS } = {}) {
  const odd = new Set(unusualReadings(bodyweight).map(x => x.d))
  const trend = weightTrend(valid(bodyweight).filter(b => !odd.has(b.d)))
  const from = isoOf(new Date(now - (days - 1) * DAY)), to = isoOf(new Date(now))
  const pts = trend.map(p => ({ d: p.d, w: p.w, seg: p.seg, x: dayMs(p.d) / DAY }))
  const sum = Array(7).fill(0), n = Array(7).fill(0)
  pts.forEach((p, i) => {
    if (p.d < from || p.d > to) return
    const base = baselineAt(pts, i)
    if (base == null) return
    const dow = new Date(p.d + 'T12:00:00').getDay()
    sum[dow] += p.w - base
    n[dow]++
  })
  const list = []
  for (let dow = 0; dow < 7; dow++) if (n[dow] >= PATTERN_MIN_PER_DAY) list.push({ dow, n: n[dow], dev: sum[dow] / n[dow] })
  if (list.length < PATTERN_MIN_DAYS) return { days: [], top: null }
  const mean = list.reduce((s, x) => s + x.dev, 0) / list.length
  for (const x of list) x.dev -= mean
  const far = list.reduce((a, x) => (Math.abs(x.dev) > Math.abs(a.dev) ? x : a))
  const min = PATTERN_MIN_SHIFT[unit] ?? PATTERN_MIN_SHIFT.kg
  return { days: list, top: Math.abs(far.dev) >= min ? { dow: far.dow, dev: far.dev } : null }
}
