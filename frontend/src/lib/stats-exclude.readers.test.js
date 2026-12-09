// R10: every reader of the log that feeds a statistic, a record or a total leaves out an exercise
// switched off with lib/stats-exclude.js, and counts it again once switched back on. Each reader is
// held against the same log twice: with the bench press left out, and without the switch.
import { describe, expect, it } from 'vitest'
import { withStatsOff } from './stats-exclude.js'
import { weeklyMuscleSets } from './muscle-targets.js'
import { reportData } from './report.js'
import { recapOf } from './recap.js'
import { yearStats, biggestPr } from './wrapped.js'
import { monthStats } from './month-story.js'
import { plateausOf, effortCreepOf } from './plateaus.js'
import { strengthLevels, strengthLevel } from './strength-level.js'
import { periodTotals } from './period-goals.js'
import { factsFor } from './challenges.js'
import { favLiftRows } from './fav-lifts.js'
import { anniversariesOf } from './anniversaries.js'

const BENCH = '0025', SQUAT = '0043'
const done = (w, r) => ({ w, r, done: true })
const at = d => new Date(d + 'T18:00:00').getTime()
const wo = (id, d, entries, extra = {}) => ({ id, d, start: at(d), end: at(d) + 3600000, entries, ...extra })
const en = (id, w, r = 5, n = 3, extra = {}) => ({ id, sets: Array.from({ length: n }, () => done(w, r)), ...extra })
const off = (S, id = BENCH) => ({ ...S, exStatsOff: withStatsOff({}, id, true, 1) })
const back = S => ({ ...S, exStatsOff: withStatsOff(S.exStatsOff, BENCH, false, 2) })

const log = [
  wo('a', '2026-11-02', [en(BENCH, 100), en(SQUAT, 120)], { prs: [] }),
  wo('b', '2026-11-09', [en(BENCH, 110)], { prs: [BENCH] }),
  wo('c', '2026-11-16', [en(BENCH, 115), en(SQUAT, 125)], { prs: [BENCH, SQUAT] }),
]
const base = (extra = {}) => ({ unit: 'kg', bodyweight: [{ d: '2026-11-01', w: 80 }], routines: [], workouts: log, ...extra })

describe('the weekly sets per muscle (Home, Stats)', () => {
  it('count no set of the exercise left out', () => {
    const chest = S => weeklyMuscleSets(S, '2026-11-17').find(r => r.slug === 'chest').sets
    expect(chest(base())).toBeGreaterThan(0)
    expect(chest(off(base()))).toBe(0)
    expect(chest(back(off(base())))).toBe(chest(base()))
  })
})

describe('the report and the recap', () => {
  const R = S => reportData(S, { range: 'custom', from: '2026-11-01', to: '2026-11-30', today: '2026-12-01' })
  it('leave its volume, sets and records out, and still count the workouts', () => {
    const all = R(base()), left = R(off(base()))
    expect(left.totals.workouts).toBe(all.totals.workouts)
    expect(left.totals.volume).toBe(120 * 15 + 125 * 15)
    expect(left.totals.volume).toBeLessThan(all.totals.volume)
    expect(left.totals.sets).toBe(6)
    expect(left.totals.prs).toBe(1)
    expect(left.lifts.map(l => l.id)).not.toContain(BENCH)
    expect(left.prs.map(p => p.id)).not.toContain(BENCH)
    expect(R(back(off(base()))).totals).toEqual(all.totals)
  })
  it('the recap reads the same numbers', () => {
    const r = recapOf(off(base()), { kind: 'month', from: '2026-11-01', to: '2026-11-30', key: 'm:2026-11' }, '2026-12-01')
    expect(r.workouts).toBe(3)
    expect(r.prs).toBe(1)
    expect(r.volume).toBe(120 * 15 + 125 * 15)
  })
})

describe('Wrapped and the month story', () => {
  it('Wrapped leaves it out of volume, sets, the top exercise and the records, not out of the workouts', () => {
    const all = yearStats(base(), 2026), left = yearStats(off(base()), 2026)
    expect(left.workouts).toBe(all.workouts)
    expect(left.sets).toBe(6)
    expect(left.prs).toBe(1)
    expect(left.topExercise?.id).toBe(SQUAT)
    expect(all.topExercise?.id).toBe(BENCH)
    expect(biggestPr(off(base(), SQUAT), 2026)?.id).toBe(BENCH)
    expect(biggestPr(base(), 2026)?.id).toBe(SQUAT)
  })
  it('the month story does too', () => {
    const all = monthStats(base(), '2026-11'), left = monthStats(off(base()), '2026-11')
    expect(left.workouts).toBe(all.workouts)
    expect(left.sets).toBe(6)
    expect(left.prs).toBe(1)
    expect(left.volume).toBeLessThan(all.volume)
  })
})

describe('plateaus', () => {
  const cfg = id => ({ id, sets: 3, reps: 5, weight: 100, prog: 'linear' })
  const miss = d => ({ d, routineIds: ['r1'], entries: [{ id: BENCH, target: { sets: 3, reps: 5, weight: 100 }, planned: { sets: 3, reps: 5, weight: 100 }, sets: [done(100, 5), done(100, 5), done(100, 3)] }] })
  const S = { unit: 'kg', routines: [{ id: 'r1', name: 'Push', ex: [cfg(BENCH)] }], workouts: ['2026-11-01', '2026-11-04', '2026-11-07'].map(miss) }
  it('list no stall of the exercise left out', () => {
    expect(plateausOf(S)).toHaveLength(1)
    expect(plateausOf(off(S))).toEqual([])
    expect(effortCreepOf(off(S))).toEqual([])
  })
})

describe('strength levels', () => {
  it('the Stats list leaves the lift out; the exercise’s own sheet still shows its level', () => {
    expect(strengthLevels(base()).map(l => l.id)).toContain(BENCH)
    expect(strengthLevels(off(base())).map(l => l.id)).not.toContain(BENCH)
    expect(strengthLevel(off(base()), BENCH)).not.toBeNull()
  })
})

describe('period goals', () => {
  it('count no volume of the exercise left out, and every workout', () => {
    const all = periodTotals(base(), '2026-11-01', '2026-11-30'), left = periodTotals(off(base()), '2026-11-01', '2026-11-30')
    expect(left.workouts).toBe(3)
    expect(left.kg).toBe(120 * 15 + 125 * 15)
    expect(all.kg).toBeGreaterThan(left.kg)
  })
})

describe('monthly challenges', () => {
  it('count no volume or record of the exercise left out', () => {
    const F = S => factsFor(S, ['2026-11'])['2026-11']
    expect(F(off(base())).workouts).toBe(3)
    expect(F(off(base())).prs).toBe(1)
    expect(F(off(base())).volumeKg).toBe(120 * 15 + 125 * 15)
    expect(F(base()).prs).toBe(3)
  })
})

describe('favourite lifts', () => {
  it('show no best for a lift left out', () => {
    const S = base({ favEx: [BENCH, SQUAT] })
    const now = at('2026-11-20')
    expect(favLiftRows(S, { now }).map(r => r.id)).toEqual([BENCH, SQUAT])
    expect(favLiftRows(off(S), { now }).map(r => r.id)).toEqual([SQUAT])
  })
})

describe('anniversaries, as Home reads them', () => {
  it('a record of the exercise left out is no anniversary; the first workout still is', () => {
    const now = at('2026-11-20')
    const old = [wo('y', '2025-10-01', [en(SQUAT, 50)]), wo('x', '2025-11-20', [en(BENCH, 100)], { prs: [BENCH] })]
    expect(anniversariesOf(base({ workouts: old }), { now }).map(a => a.kind)).toEqual(['pr'])
    expect(anniversariesOf(off(base({ workouts: old })), { now })).toEqual([])
    const first = [wo('x', '2025-11-20', [en(BENCH, 100)], { prs: [BENCH] })]
    expect(anniversariesOf(off(base({ workouts: first })), { now }).map(a => a.kind)).toEqual(['first'])
  })
})
