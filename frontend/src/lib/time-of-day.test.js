import { describe, expect, it } from 'vitest'
import { timeOfDay, startHourOf, daypartOf, DAYPARTS, MIN_TIMED_WORKOUTS } from './time-of-day.js'
import { daypartOf as wrappedDaypartOf, DAYPARTS as WRAPPED_DAYPARTS } from './wrapped.js'

const MIN = 60000
// A workout started at `hour`:`minute` on this device's clock, `len` minutes long.
const at = (day, hour, minute = 0, len = 50) => {
  const start = new Date(`${day}T00:00:00`).getTime() + (hour * 60 + minute) * MIN
  return { id: `${day}-${hour}-${minute}`, d: day, start, end: start + len * MIN, entries: [] }
}

describe('startHourOf', () => {
  it('reads the hour the workout started on this device’s clock', () => {
    expect(startHourOf(at('2026-11-02', 6, 45))).toBe(6)
    expect(startHourOf(at('2026-11-02', 23, 59))).toBe(23)
    expect(startHourOf(at('2026-11-02', 0, 5))).toBe(0)
  })

  it('skips a workout without a real start, never guessing one', () => {
    expect(startHourOf({ d: '2026-11-02', entries: [] })).toBe(null)
    expect(startHourOf({ d: '2026-11-02', start: null, end: null })).toBe(null)
    expect(startHourOf({ d: '2026-11-02', start: 'soon', end: 'later' })).toBe(null)
    // An import with only a date gets a stand-in clock and no length (lib/import-csv.js): left out,
    // the same rule Wrapped's time of day follows.
    expect(startHourOf(at('2026-11-02', 18, 0, 0))).toBe(null)
    expect(startHourOf({ ...at('2026-11-02', 18), end: undefined })).toBe(null)
    expect(startHourOf(null)).toBe(null)
  })

  it('skips an import whose start the importer made up, and keeps a real 18:00', () => {
    // A date-only CSV with a length (lib/import-csv.js): its 18:00 is a stand-in, said by noClock.
    expect(startHourOf({ ...at('2026-11-02', 18, 0, 62), noClock: true })).toBe(null)
    expect(startHourOf(at('2026-11-02', 18, 0, 62))).toBe(18)
    const ws = [...[1, 2, 3].map(n => ({ ...at(`2026-11-0${n}`, 18), noClock: true })), at('2026-11-04', 18), at('2026-11-05', 7)]
    expect(timeOfDay(ws)).toMatchObject({ total: 2, parts: { evening: 1, morning: 1 }, top: null })
  })

  it('takes a start kept as a number string', () => {
    const w = at('2026-11-02', 7)
    expect(startHourOf({ ...w, start: String(w.start), end: String(w.end) })).toBe(7)
  })
})

describe('daypartOf', () => {
  it('is the very rule Wrapped uses, so the year in review and Stats never disagree', () => {
    expect(wrappedDaypartOf).toBe(daypartOf)
    expect(WRAPPED_DAYPARTS).toBe(DAYPARTS)
    expect([4, 5, 10, 11, 13, 14, 16, 17, 20, 21, 23].map(daypartOf)).toEqual(['night', 'morning', 'morning', 'midday', 'midday', 'afternoon', 'afternoon', 'evening', 'evening', 'night', 'night'])
  })
})

describe('timeOfDay', () => {
  it('counts workouts by the hour they started and by part of the day', () => {
    const r = timeOfDay([at('2026-11-02', 6, 30), at('2026-11-03', 6, 5), at('2026-11-04', 18, 10), at('2026-11-05', 19), at('2026-11-06', 18, 59), at('2026-11-07', 22)])
    expect(r.total).toBe(6)
    expect(r.hours).toHaveLength(24)
    expect(r.hours[6]).toBe(2)
    expect(r.hours[18]).toBe(2)
    expect(r.hours[19]).toBe(1)
    expect(r.hours[22]).toBe(1)
    expect(r.hours.reduce((a, b) => a + b, 0)).toBe(6)
    expect(r.parts).toEqual({ morning: 2, midday: 0, afternoon: 0, evening: 3, night: 1 })
    expect(r.top).toBe('evening')
  })

  it('leaves out workouts without a start and counts each workout once', () => {
    const r = timeOfDay([at('2026-11-02', 7), { d: '2026-11-03', entries: [] }, at('2026-11-04', 12, 0, 0), null])
    expect(r.total).toBe(1)
    expect(r.parts.morning).toBe(1)
  })

  it('names no part of the day when two share the most, and none when there is nothing', () => {
    expect(timeOfDay([at('2026-11-02', 7), at('2026-11-03', 19)]).top).toBe(null)
    const none = timeOfDay([])
    expect(none.total).toBe(0)
    expect(none.top).toBe(null)
    expect(none.hours.every(n => n === 0)).toBe(true)
    expect(timeOfDay(undefined).total).toBe(0)
  })

  it('keeps to the picked period: workouts started at or after `since`', () => {
    const old = at('2026-01-05', 6), recent = at('2026-11-02', 18), edge = at('2026-10-01', 12)
    const r = timeOfDay([old, recent, edge], edge.start)
    expect(r.total).toBe(2)
    expect(r.parts).toEqual({ morning: 0, midday: 1, afternoon: 0, evening: 1, night: 0 })
    expect(timeOfDay([old, recent, edge], 0).total).toBe(3)
  })

  it('needs a handful of timed workouts before the card is worth showing', () => {
    expect(MIN_TIMED_WORKOUTS).toBe(5)
  })
})
