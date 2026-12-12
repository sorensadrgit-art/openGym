import { describe, expect, it } from 'vitest'
import {
  weekdayPattern, unusualReadings, recentUnusual,
  PATTERN_MIN_PER_DAY, UNUSUAL_WINDOW_DAYS, UNUSUAL_MIN_SAMPLES, UNUSUAL_Z,
} from './weigh-insights.js'

const DAY = 86400000
const iso = ms => new Date(ms).toISOString().slice(0, 10)
// 2026-09-07 is a Monday.
const MON = Date.UTC(2026, 8, 7, 12)
// `weeks` weeks of daily weigh-ins from that Monday, the weight from `w(i, dow)`.
const daily = (weeks, w) => Array.from({ length: weeks * 7 }, (_, i) => ({ d: iso(MON + i * DAY), w: w(i, (i + 1) % 7) }))
// A small wobble that repeats every 5 days, so no weekday gets more of it than another.
const wobble = i => [0, 0.2, -0.1, 0.15, -0.25][i % 5]
const nowAfter = log => new Date(log[log.length - 1].d + 'T18:00:00').getTime()

describe('weekdayPattern', () => {
  it('finds the weekday that sits above the trend, by about how much', () => {
    const log = daily(10, (i, dow) => 80 + wobble(i) + (dow === 1 ? 0.6 : 0))
    const p = weekdayPattern(log, { unit: 'kg', now: nowAfter(log) })
    expect(p.top.dow).toBe(1)
    expect(p.top.dev).toBeGreaterThan(0.45)
    expect(p.top.dev).toBeLessThan(0.65)
    expect(p.days).toHaveLength(7)
    expect(p.days.every(x => x.n >= PATTERN_MIN_PER_DAY)).toBe(true)
  })

  it('reports a lighter day too', () => {
    const log = daily(10, (i, dow) => 80 + wobble(i) + (dow === 5 ? -0.8 : 0))
    const p = weekdayPattern(log, { unit: 'kg', now: nowAfter(log) })
    expect(p.top.dow).toBe(5)
    expect(p.top.dev).toBeLessThan(-0.6)
  })

  it('is not fooled by an uneven schedule during a steady cut: the longer gap is not a lighter day', () => {
    // Codex review on PR 238: Monday, Tuesday and Wednesday only, a straight-line cut. The gap
    // before Monday is five days, so a baseline read off the weigh-in before showed Mondays lighter.
    const log = daily(10, i => 90 - 0.12 * i).filter(b => [1, 2, 3].includes(new Date(b.d + 'T12:00:00').getDay()))
    const p = weekdayPattern(log, { unit: 'kg', now: Date.UTC(2026, 10, 16, 18) })
    expect(p.days.length).toBe(3)
    expect(p.top).toBeNull()
    for (const x of p.days) expect(Math.abs(x.dev)).toBeLessThan(0.05)
  })

  it('is not fooled by a steady cut: every day trails the trend alike, so no day stands out', () => {
    const log = daily(10, (i) => 85 - i * 0.07 + wobble(i))
    const p = weekdayPattern(log, { unit: 'kg', now: nowAfter(log) })
    expect(p.days.length).toBe(7)
    expect(p.top).toBeNull()
  })

  it('says nothing about a weekday with fewer than 5 weigh-ins', () => {
    // Four weeks: four of each weekday.
    const log = daily(4, (i, dow) => 80 + (dow === 1 ? 1 : 0))
    expect(weekdayPattern(log, { unit: 'kg', now: nowAfter(log) }).top).toBeNull()
    // Mondays, Wednesdays and Fridays only, 6 of each: enough, and Monday stands out.
    const three = daily(6, (i, dow) => 80 + (dow === 1 ? 1 : 0)).filter(b => [1, 3, 5].includes(new Date(b.d + 'T12:00:00Z').getUTCDay()))
    const p = weekdayPattern(three, { unit: 'kg', now: nowAfter(three) })
    expect(p.days.map(x => x.dow).sort()).toEqual([1, 3, 5])
    expect(p.top.dow).toBe(1)
  })

  it('needs three weekdays to tell which one is odd: with two, either could be', () => {
    const two = daily(6, (i, dow) => 80 + (dow === 1 ? 1 : 0)).filter(b => [1, 4].includes(new Date(b.d + 'T12:00:00Z').getUTCDay()))
    expect(weekdayPattern(two, { unit: 'kg', now: nowAfter(two) }).top).toBeNull()
  })

  it('needs a bigger shift in pounds than the same number in kilograms', () => {
    const log = daily(10, (i, dow) => 176 + wobble(i) + (dow === 1 ? 0.45 : 0))
    expect(weekdayPattern(log, { unit: 'kg', now: nowAfter(log) }).top?.dow).toBe(1)
    expect(weekdayPattern(log, { unit: 'lb', now: nowAfter(log) }).top).toBeNull()
  })

  it('leaves out unusual readings, so one typo does not make a pattern', () => {
    const log = daily(10, (i) => 80 + wobble(i))
    const typo = log.findIndex((b, i) => i > 40 && new Date(b.d + 'T12:00:00Z').getUTCDay() === 3)
    log[typo] = { ...log[typo], w: 88 }
    expect(weekdayPattern(log, { unit: 'kg', now: nowAfter(log) }).top).toBeNull()
  })

  it('only reads the last half year, so an old habit fades out', () => {
    const old = daily(10, (i, dow) => 80 + wobble(i) + (dow === 1 ? 1 : 0))
    expect(weekdayPattern(old, { unit: 'kg', now: nowAfter(old) + 300 * DAY }).top).toBeNull()
  })

  it('copes with nothing at all', () => {
    expect(weekdayPattern(undefined)).toEqual({ days: [], top: null })
    expect(weekdayPattern([{ d: '2026-09-01', w: 0 }, null, { w: 80 }])).toEqual({ days: [], top: null })
  })
})

describe('unusualReadings', () => {
  it('flags a weigh-in far from the weeks before it', () => {
    const log = daily(5, (i) => 80 + wobble(i))
    log[25] = { ...log[25], w: 84 }
    const out = unusualReadings(log)
    expect(out.map(x => x.d)).toEqual([log[25].d])
    expect(out[0].w).toBe(84)
    expect(out[0].z).toBeGreaterThanOrEqual(UNUSUAL_Z)
    expect(out[0].mean).toBeCloseTo(80, 0)
  })

  it('flags one far too low as well', () => {
    const log = daily(5, (i) => 80 + wobble(i))
    log[30] = { ...log[30], w: 8 }
    expect(unusualReadings(log).map(x => [x.d, x.z < 0])).toEqual([[log[30].d, true]])
  })

  it('needs enough weigh-ins in the window before it judges', () => {
    const log = daily(1, (i) => 80 + wobble(i))
    log.push({ d: iso(MON + 7 * DAY), w: 90 })
    expect(log.length - 1).toBeLessThan(UNUSUAL_MIN_SAMPLES)
    expect(unusualReadings(log)).toEqual([])
  })

  it('does not flag a normal day-to-day swing of a very steady scale', () => {
    // Almost no spread at all: a half kilo is still within what a body does overnight.
    const log = daily(4, (i) => 80 + (i % 2 ? 0.05 : 0))
    log.push({ d: iso(MON + 28 * DAY), w: 80.6 })
    expect(unusualReadings(log)).toEqual([])
  })

  it('reads the same in pounds as in kilograms', () => {
    const kg = daily(5, (i) => 80 + wobble(i))
    kg[25] = { ...kg[25], w: 84 }
    const lb = kg.map(b => ({ ...b, w: b.w * 2.20462 }))
    expect(unusualReadings(lb).map(x => x.d)).toEqual(unusualReadings(kg).map(x => x.d))
  })

  it('keeps a flagged one out of the window of the days after it', () => {
    const log = daily(5, (i) => 80 + wobble(i))
    log[20] = { ...log[20], w: 800 }
    log[22] = { ...log[22], w: 83.5 }
    expect(unusualReadings(log).map(x => x.d)).toEqual([log[20].d, log[22].d])
  })

  it('takes a weight that stays at its new level as real, not as two odd weigh-ins', () => {
    const log = daily(6, (i) => (i < 30 ? 80 : 83) + wobble(i))
    expect(unusualReadings(log)).toEqual([])
    // Up to the day after the jump, the jump alone is worth a check.
    expect(unusualReadings(log.slice(0, 31)).map(x => x.d)).toEqual([log[30].d])
  })

  it('only looks back over its window', () => {
    // Weigh-ins two months apart: nothing from the window before, nothing to judge by.
    const log = daily(3, (i) => 80 + wobble(i))
    log.push({ d: iso(MON + (21 + UNUSUAL_WINDOW_DAYS + 5) * DAY), w: 90 })
    expect(unusualReadings(log)).toEqual([])
  })

  it('does not rely on the stored order and skips broken entries', () => {
    const log = daily(5, (i) => 80 + wobble(i))
    log[25] = { ...log[25], w: 84 }
    const mixed = [...log].reverse().concat([null, { d: '2026-09-20' }, { w: 80 }])
    expect(unusualReadings(mixed).map(x => x.d)).toEqual([log[25].d])
    expect(unusualReadings(undefined)).toEqual([])
  })
})

describe('recentUnusual', () => {
  it('keeps the unusual weigh-ins of the last days, newest first', () => {
    const log = daily(8, (i) => 80 + wobble(i))
    log[20] = { ...log[20], w: 85 }
    log[50] = { ...log[50], w: 85 }
    log[54] = { ...log[54], w: 75 }
    const now = nowAfter(log)
    expect(recentUnusual(log, { now }).map(x => x.d)).toEqual([log[54].d, log[50].d])
    expect(recentUnusual(log, { now, days: 60 }).map(x => x.d)).toEqual([log[54].d, log[50].d, log[20].d])
  })
})
