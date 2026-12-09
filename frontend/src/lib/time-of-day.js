// When you train (R2): workouts counted by the hour they started and by part of the day, for the
// Stats card "When you train". Counts only: nothing here says one hour is better than another.
//
// THE START is the workout's own `start` (ms, stamped when the session began, finish-workout.js).
// A workout without one is left out, never given a time. An import that had only a date gets a
// stand-in clock (lib/import-csv.js): with no length, so, as in Wrapped's time of day, a workout
// counts only with a start and an end at least a minute after it; and with a length from the file,
// marked `noClock: true`, which leaves it out too. Imports from before that mark still count.
//
// THE CLOCK is this device's: the hour the phone shows for that moment, as every other part of
// Stats and Wrapped reads it. The profile keeps no time zone of its own for training (the
// reminder's `tz` only tells the server when to send it).
//
// The parts of the day are Wrapped's (lib/wrapped.js re-exports them from here), so the year in
// review and this card always sort an hour the same way.

// Shorter than this is no real session: a workout logged without a clock has no length.
const MIN_SESSION_MS = 60000

/** The card shows once this many workouts have a start time, in all of the history. */
export const MIN_TIMED_WORKOUTS = 5

/** Morning 5–11, midday 11–14, afternoon 14–17, evening 17–21, night 21–5. */
export const DAYPARTS = ['morning', 'midday', 'afternoon', 'evening', 'night']
export function daypartOf(hour) {
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 14) return 'midday'
  if (hour >= 14 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

// A stamp as epoch ms: a number, or a number kept as a string (older documents); else null.
const stamp = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim()) { const n = Number(v); return Number.isFinite(n) ? n : null }
  return null
}

/** The local hour (0 to 23) a workout started, or null when it has no real start. */
export function startHourOf(w) {
  if (w?.noClock === true) return null
  const start = stamp(w?.start), end = stamp(w?.end)
  if (start === null || end === null || end - start < MIN_SESSION_MS) return null
  const h = new Date(start).getHours()
  return Number.isInteger(h) ? h : null
}

/**
 * Workouts started at or after `since` (ms, 0 for all of them), counted by start hour:
 * `{ total, hours: [24 counts], parts: { morning, midday, afternoon, evening, night }, top }`.
 * `top` is the part of the day with the most workouts, or null when none has or two share it.
 */
export function timeOfDay(workouts, since = 0) {
  const hours = Array(24).fill(0)
  const parts = Object.fromEntries(DAYPARTS.map(p => [p, 0]))
  let total = 0
  for (const w of Array.isArray(workouts) ? workouts : []) {
    const h = startHourOf(w)
    if (h === null) continue
    if (since && !(stamp(w.start) >= since)) continue
    hours[h]++
    parts[daypartOf(h)]++
    total++
  }
  const most = Math.max(...DAYPARTS.map(p => parts[p]))
  const leaders = DAYPARTS.filter(p => parts[p] === most)
  return { total, hours, parts, top: most > 0 && leaders.length === 1 ? leaders[0] : null }
}
