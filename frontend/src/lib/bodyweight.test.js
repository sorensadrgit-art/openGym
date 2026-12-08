import { describe, expect, it } from 'vitest'
import { weeklyWeights, weighInAt, weightTrend, trendLines, goalDate, TREND_ALPHA, TREND_GAP_DAYS } from './bodyweight.js'

// Discord 'Weight': every weigh-in, week by week, with the week's mean.
describe('weeklyWeights', () => {
  // 2026-09-07 is a Monday, 2026-09-13 the Sunday after it.
  const log = [
    { d: '2026-09-01', w: 81 },
    { d: '2026-09-03', w: 80 },
    { d: '2026-09-07', w: 80.5 },
    { d: '2026-09-09', w: 79.5 },
    { d: '2026-09-13', w: 79 },
  ]

  it('groups by the profile\'s week, newest week and newest weigh-in first, with means and changes', () => {
    const weeks = weeklyWeights(log, 1)
    expect(weeks.map(w => w.key)).toEqual(['2026-09-07', '2026-08-31'])
    expect(weeks[0]).toMatchObject({ n: 3, avg: 79.66666666666667 })
    expect(weeks[0].entries.map(b => b.d)).toEqual(['2026-09-13', '2026-09-09', '2026-09-07'])
    expect(weeks[1]).toMatchObject({ n: 2, avg: 80.5, delta: null })
    expect(weeks[0].delta).toBeCloseTo(-0.8333, 3)
  })

  it('moves the boundary with a Sunday week start', () => {
    const weeks = weeklyWeights(log, 0)
    expect(weeks.map(w => [w.key, w.n])).toEqual([['2026-09-13', 1], ['2026-09-06', 2], ['2026-08-30', 2]])
  })

  it('compares with the last week that has weigh-ins, not the calendar week before', () => {
    const weeks = weeklyWeights([{ d: '2026-08-03', w: 82 }, { d: '2026-09-07', w: 80 }], 1)
    expect(weeks[0].delta).toBe(-2)
  })

  it('does not rely on the stored order and skips entries it cannot place', () => {
    const weeks = weeklyWeights([{ d: '2026-09-09', w: 79 }, { d: '2026-09-07', w: 81 }, { w: 70 }, { d: '2026-09-08', w: 0 }, null], 1)
    expect(weeks).toHaveLength(1)
    expect(weeks[0]).toMatchObject({ n: 2, avg: 80 })
    expect(weeks[0].entries.map(b => b.d)).toEqual(['2026-09-09', '2026-09-07'])
    expect(weeklyWeights(undefined, 1)).toEqual([])
  })
})

// A weigh-in logged for an earlier day is typed today, so its `t` is not on its day.
describe('weighInAt', () => {
  const at = iso => new Date(iso).getTime()

  it('keeps the time a weigh-in was typed on its own day', () => {
    expect(weighInAt({ d: '2026-09-09', w: 80, t: at('2026-09-09T07:30:00') })).toBe(at('2026-09-09T07:30:00'))
  })

  it('puts a weigh-in typed on a later day at noon of the day it is for', () => {
    expect(weighInAt({ d: '2026-03-02', w: 84, t: at('2026-09-09T07:30:00') })).toBe(at('2026-03-02T12:00:00'))
  })

  it('puts one with no time at noon of its day', () => {
    expect(weighInAt({ d: '2026-03-02', w: 84 })).toBe(at('2026-03-02T12:00:00'))
  })
})

// N2: the weight under the day-to-day noise, and when the goal arrives at the current rate.
describe('weightTrend', () => {
  it('starts at the first weigh-in and moves a tenth of the way per day', () => {
    const tr = weightTrend([{ d: '2026-09-02', w: 81 }, { d: '2026-09-01', w: 80 }])
    expect(tr.map(p => p.d)).toEqual(['2026-09-01', '2026-09-02'])
    expect(tr[0].trend).toBe(80)
    expect(tr[1].trend).toBeCloseTo(80 + TREND_ALPHA * 1, 6)
    expect(tr.every(p => p.seg === 0)).toBe(true)
  })

  it('moves further after a few days without a weigh-in than after one night', () => {
    const tr = weightTrend([{ d: '2026-09-01', w: 80 }, { d: '2026-09-04', w: 81 }])
    expect(tr[1].trend).toBeCloseTo(80 + (1 - (1 - TREND_ALPHA) ** 3), 6)
  })

  it('starts a new segment at the first weigh-in after a long gap', () => {
    const tr = weightTrend([{ d: '2026-09-01', w: 80 }, { d: '2026-09-02', w: 80 }, { d: '2026-10-20', w: 76 }, { d: '2026-10-21', w: 77 }])
    expect(tr.map(p => p.seg)).toEqual([0, 0, 1, 1])
    expect(tr[2].trend).toBe(76)
    expect(TREND_GAP_DAYS).toBe(14)
  })

  it('skips entries with no day or no weight', () => {
    expect(weightTrend([{ d: '2026-09-01', w: 0 }, { w: 80 }, null, { d: '2026-09-02', w: 79 }]).map(p => p.trend)).toEqual([79])
    expect(weightTrend(undefined)).toEqual([])
  })
})

describe('goalDate', () => {
  const now = new Date('2026-12-08T12:00:00').getTime()
  const losing = { enough: true, perWeek: -0.5 }

  it('projects the day the trend reaches the goal', () => {
    expect(goalDate(losing, 80, 78, { now })).toBe('2027-01-05')
  })

  it('has no date when the trend moves away from the goal or is flat', () => {
    expect(goalDate(losing, 80, 82, { now })).toBeNull()
    expect(goalDate({ enough: true, perWeek: 0 }, 80, 78, { now })).toBeNull()
  })

  it('has no date without a rate, without a goal, or once it is reached', () => {
    expect(goalDate({ enough: false }, 80, 78, { now })).toBeNull()
    expect(goalDate(losing, 80, null, { now })).toBeNull()
    expect(goalDate(losing, 78.02, 78, { now })).toBeNull()
  })

  it('gives no date more than two years out', () => {
    expect(goalDate({ enough: true, perWeek: -0.05 }, 80, 70, { now })).toBeNull()
  })
})

describe('trendLines', () => {
  const log = [{ d: '2026-09-01', w: 80 }, { d: '2026-09-02', w: 81 }, { d: '2026-09-03', w: 79 }, { d: '2026-10-20', w: 76 }, { d: '2026-10-21', w: 77 }]

  it('keeps the trend of the shown weigh-ins, settled by the ones before them', () => {
    const { segs, byDay } = trendLines(log, log.slice(1))
    const all = weightTrend(log)
    expect(segs).toEqual([
      [{ t: weighInAt(log[1]), y: all[1].trend }, { t: weighInAt(log[2]), y: all[2].trend }],
      [{ t: weighInAt(log[3]), y: 76 }, { t: weighInAt(log[4]), y: all[4].trend }],
    ])
    expect(byDay.get('2026-09-02')).toBe(all[1].trend)
    expect(byDay.has('2026-09-01')).toBe(false)
  })

  it('has nothing to draw for an empty window', () => {
    expect(trendLines(log, []).segs).toEqual([])
  })
})
