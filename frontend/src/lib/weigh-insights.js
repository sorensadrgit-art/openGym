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
// How far each weekday's weigh-ins sit from the smoothed trend (lib/bodyweight.js weightTrend,
// the line on the chart), averaged per weekday. Each weigh-in is compared with the trend as it
// stood before it, so it does not pull its own yardstick towards itself. During a cut every
// weigh-in sits under a trend that lags behind, on every weekday alike; so the weekdays are
// compared with each other (their mean taken out), and only what differs between them is left.
// A weekday needs at least five weigh-ins, and three weekdays are needed: with two, "heavier on
// Mondays" and "lighter on Thursdays" are the same fact. Only the last half year counts, so an
// old habit fades out; unusual weigh-ins count not at all, so one typo does not make a pattern.
export const PATTERN_MIN_PER_DAY = 5
export const PATTERN_MIN_DAYS = 3
export const PATTERN_WINDOW_DAYS = 182
// Smaller than this and "about 0.1 kg heavier" is noise said with a straight face.
export const PATTERN_MIN_SHIFT = { kg: 0.3, lb: 0.6 }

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
  const sum = Array(7).fill(0), n = Array(7).fill(0)
  trend.forEach((p, i) => {
    const before = trend[i - 1]
    if (!before || before.seg !== p.seg || p.d < from || p.d > to) return
    const dow = new Date(p.d + 'T12:00:00').getDay()
    sum[dow] += p.w - before.trend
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
