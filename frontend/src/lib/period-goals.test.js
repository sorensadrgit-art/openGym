import { describe, expect, it } from 'vitest'
import {
  readPeriodGoal, periodGoalsOf, withPeriodGoal, newPeriodGoalId, periodOf, periodTotals, progressOf, kindsFor,
  PERIOD_GOALS_MAX,
} from './period-goals.js'
import { mergeStates, stampChange, STAMPED_MAPS } from './sync-merge.js'
import { STAMPED_MAPS as API_STAMPED_MAPS } from '../../../api/sync-stamps.js'
import { convertStateUnit } from './units.js'

// R3: goals the person sets for a calendar month or a calendar year (S.periodGoals, a stamped map).
const done = o => ({ ...o, done: true })
const at = (d, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime()
const wo = (id, d, entries, mins = 60) => ({ id, d, start: at(d), end: at(d) + mins * 60000, entries })
const NOW = at('2027-01-20', 12)

const S0 = () => ({
  unit: 'kg',
  workouts: [
    // January: a bench session (warm-up, a missed attempt, a mobility block entry), a run, a run inside a lift.
    wo('a', '2027-01-03', [
      { id: '0025', sets: [{ w: 40, r: 10, done: true, phase: 'warmup' }, done({ w: 100, r: 5 }), done({ w: 100, r: 0 }), { w: 100, r: 5, done: false }] },
      { id: '0025', block: 'mobility', sets: [done({ w: 20, r: 10 })] },
    ], 50),
    wo('b', '2027-01-10', [{ id: '0685', sets: [done({ min: 25, km: 4 })] }], 30),
    wo('c', '2027-01-15', [{ id: '0025', sets: [done({ w: 50, r: 10 })] }, { id: '0685', sets: [done({ min: 20, km: 3 })] }], 70),
    // A timer left running for ten hours counts as a workout, not as training time.
    wo('d', '2027-01-16', [{ id: '0025', sets: [done({ w: 10, r: 1 })] }], 600),
    // December and next month: outside January, inside the year only for 2027.
    wo('e', '2026-12-31', [{ id: '0685', sets: [done({ min: 40, km: 8 })] }], 45),
    wo('f', '2027-02-01', [{ id: '0685', sets: [done({ min: 40, km: 8 })] }], 45),
  ],
  activities: {
    r1: { d: '2027-01-12', sport: 'run', min: 60, km: 12, src: 'hc', _ts: 1 },
    y1: { d: '2027-01-13', sport: 'yoga', min: 60, src: 'manual', _ts: 1 },
    gone: { _ts: 2 },
  },
})

describe('the period', () => {
  it('is the calendar month or year of the device\'s local day', () => {
    expect(periodOf('month', NOW)).toEqual({ start: '2027-01-01', end: '2027-01-31' })
    expect(periodOf('year', NOW)).toEqual({ start: '2027-01-01', end: '2027-12-31' })
    expect(periodOf('month', at('2028-02-10'))).toEqual({ start: '2028-02-01', end: '2028-02-29' })
    expect(periodOf('month', at('2027-12-31', 23))).toEqual({ start: '2027-12-01', end: '2027-12-31' })
  })
})

describe('what counts', () => {
  it('sums workouts, training time, lifted load and cardio by activity inside the dates', () => {
    const T = periodTotals(S0(), '2027-01-01', '2027-01-31')
    expect(T.workouts).toBe(4)
    // 50 + 30 + 70 minutes; the ten-hour timer is left out of the time.
    expect(T.min).toBe(150)
    // 100 × 5 + 50 × 10 + 10 × 1: no warm-up, no missed attempt, no mobility block, no unticked set.
    expect(T.kg).toBe(1010)
    // Two runs logged in workouts and one from the phone's health store; yoga is no cardio.
    expect(T.by.run).toEqual({ min: 105, km: 19, n: 3 })
    expect(T.by.any).toEqual({ min: 105, km: 19, n: 3 })
    expect(T.by.ride).toBeUndefined()
  })
  it('reads a lb profile\'s load back in kg', () => {
    const S = { ...S0(), unit: 'lb' }
    expect(periodTotals(S, '2027-01-01', '2027-01-31').kg).toBeCloseTo(1010 * 0.45359237, 6)
  })
})

describe('progress', () => {
  const goal = (o) => readPeriodGoal({ _ts: 1, ...o })
  it('counts workouts this month, and reports past the target without capping the total', () => {
    const p = progressOf(S0(), goal({ period: 'month', metric: 'workouts', target: 3 }), NOW)
    expect(p).toEqual({ done: 4, target: 3, fraction: 1, start: '2027-01-01', end: '2027-01-31' })
  })
  it('reads time, distance and load over the year', () => {
    const S = S0()
    expect(progressOf(S, goal({ period: 'year', metric: 'duration', target: 6000 }), NOW)).toMatchObject({ done: 195, target: 6000, start: '2027-01-01', end: '2027-12-31' })
    expect(progressOf(S, goal({ period: 'year', metric: 'distance', kind: 'run', target: 1000 }), NOW).done).toBe(27)
    const v = progressOf(S, goal({ period: 'year', metric: 'volume', target: 500000 }), NOW)
    expect(v.done).toBe(1010)
    expect(v.fraction).toBeCloseTo(1010 / 500000)
  })
  it('counts cardio time and sessions of one activity when the goal names one', () => {
    const S = S0()
    expect(progressOf(S, goal({ period: 'month', metric: 'duration', kind: 'run', target: 600 }), NOW).done).toBe(105)
    expect(progressOf(S, goal({ period: 'month', metric: 'workouts', kind: 'run', target: 8 }), NOW).done).toBe(3)
    expect(progressOf(S, goal({ period: 'month', metric: 'workouts', kind: 'swim', target: 8 }), NOW)).toMatchObject({ done: 0, fraction: 0 })
  })
  it('starts again each month', () => {
    const p = progressOf(S0(), goal({ period: 'month', metric: 'workouts', target: 10 }), at('2027-02-03'))
    expect(p).toMatchObject({ done: 1, start: '2027-02-01', end: '2027-02-28' })
  })
  it('has nothing to say without a goal', () => {
    expect(progressOf(S0(), null, NOW)).toBeNull()
  })
})

describe('the stored goals', () => {
  it('reads back only whole goals, with an activity only where the metric takes one', () => {
    expect(readPeriodGoal({ period: 'month', metric: 'workouts', target: 16, _ts: 1 })).toEqual({ period: 'month', metric: 'workouts', target: 16 })
    expect(readPeriodGoal({ period: 'year', metric: 'distance', kind: 'run', target: 1000.0004, _ts: 1 })).toEqual({ period: 'year', metric: 'distance', kind: 'run', target: 1000 })
    expect(readPeriodGoal({ period: 'year', metric: 'distance', target: 1000 })).toBeNull()
    expect(readPeriodGoal({ period: 'year', metric: 'distance', kind: 'rope', target: 10 })).toBeNull()
    expect(readPeriodGoal({ period: 'year', metric: 'volume', kind: 'run', target: 10 })).toEqual({ period: 'year', metric: 'volume', target: 10 })
    expect(readPeriodGoal({ period: 'week', metric: 'workouts', target: 3 })).toBeNull()
    expect(readPeriodGoal({ period: 'month', metric: 'steps', target: 3 })).toBeNull()
    expect(readPeriodGoal({ period: 'month', metric: 'workouts', target: 0 })).toBeNull()
    expect(readPeriodGoal({ period: 'month', metric: 'workouts', target: 1e9 })).toBeNull()
    expect(readPeriodGoal({ _ts: 5 })).toBeNull()
    expect(kindsFor('volume')).toEqual([])
    expect(kindsFor('distance')).not.toContain('any')
    expect(kindsFor('workouts')).toContain('any')
  })
  it('is set and cleared as stamped entries; a cleared one is gone from the list', () => {
    let m = withPeriodGoal({}, 'g1', { period: 'year', metric: 'volume', target: 500000 }, 10)
    m = withPeriodGoal(m, 'g2', { period: 'month', metric: 'workouts', target: 16 }, 11)
    expect(m.g1).toEqual({ period: 'year', metric: 'volume', target: 500000, _ts: 10 })
    expect(periodGoalsOf({ periodGoals: m })).toEqual([
      { id: 'g2', period: 'month', metric: 'workouts', target: 16 },
      { id: 'g1', period: 'year', metric: 'volume', target: 500000 },
    ])
    m = withPeriodGoal(m, 'g1', null, 20)
    expect(m.g1).toEqual({ _ts: 20 })
    expect(periodGoalsOf({ periodGoals: m }).map(g => g.id)).toEqual(['g2'])
    expect(periodGoalsOf({})).toEqual([])
  })
  it('keeps one goal per period, metric and activity (the one set last), and no more than the cap', () => {
    const map = {
      a: { period: 'month', metric: 'workouts', target: 10, _ts: 1 },
      b: { period: 'month', metric: 'workouts', target: 12, _ts: 5 },
      c: { period: 'month', metric: 'workouts', kind: 'run', target: 4, _ts: 2 },
    }
    expect(periodGoalsOf({ periodGoals: map }).map(g => [g.id, g.target])).toEqual([['b', 12], ['c', 4]])
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['k' + String(i).padStart(2, '0'), { period: 'year', metric: 'distance', kind: ['run', 'ride', 'swim', 'walk', 'hike', 'row', 'elliptical', 'ski'][i % 8], target: i + 1, _ts: i }]))
    expect(periodGoalsOf({ periodGoals: { ...many, ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['w' + i, { period: i % 2 ? 'month' : 'year', metric: 'duration', kind: ['any', 'run', 'ride', 'swim', 'walk', 'hike', 'row', 'elliptical', 'stairs', 'rope'][i % 10], target: 60, _ts: 100 + i }])) } }).length).toBe(PERIOD_GOALS_MAX)
  })
  it('removing or moving a goal clears the copies two devices made of it, so none comes back', () => {
    // Two devices added the same month goal before syncing: 12 hidden, 16 shown.
    const map = {
      a: { period: 'month', metric: 'workouts', target: 12, _ts: 1 },
      b: { period: 'month', metric: 'workouts', target: 16, _ts: 5 },
      c: { period: 'year', metric: 'workouts', target: 150, _ts: 2 },
    }
    const ids = m => periodGoalsOf({ periodGoals: m }).map(g => [g.id, g.period, g.target])
    expect(ids(map)).toEqual([['b', 'month', 16], ['c', 'year', 150]])
    expect(ids(withPeriodGoal(map, 'b', null, 9))).toEqual([['c', 'year', 150]])
    // Changed to a run goal: the hidden month workouts goal does not take its place.
    expect(ids(withPeriodGoal(map, 'b', { period: 'month', metric: 'workouts', kind: 'run', target: 8 }, 9))).toEqual([['b', 'month', 8], ['c', 'year', 150]])
  })

  it('makes ids that do not collide', () => {
    const a = newPeriodGoalId(1), b = newPeriodGoalId(1)
    expect(a).not.toBe(b)
    expect(typeof a).toBe('string')
  })
})

describe('periodGoals in sync and on a unit switch', () => {
  const clone = o => JSON.parse(JSON.stringify(o))
  const edit = (S, fn, wall) => { const next = clone(S); fn(next); next._ts = stampChange(S, next, wall); return next }
  const base = { _ts: 1000, unit: 'kg', workouts: [], routines: [] }

  it('is a stamped map on both sides', () => {
    expect(STAMPED_MAPS).toContain('periodGoals')
    expect(API_STAMPED_MAPS).toEqual(STAMPED_MAPS)
  })
  it('keeps the goals two devices added, and a removal wins over an older copy that still had it', () => {
    const phone = edit(base, s => { s.periodGoals = withPeriodGoal(s.periodGoals, 'p', { period: 'month', metric: 'workouts', target: 16 }, 3000) }, 3000)
    const desk = edit(base, s => { s.periodGoals = withPeriodGoal(s.periodGoals, 'd', { period: 'year', metric: 'volume', target: 500000 }, 5000) }, 5000)
    for (const [a, b] of [[phone, desk], [desk, phone]]) expect(periodGoalsOf(mergeStates(a, b)).map(g => g.id).sort()).toEqual(['d', 'p'])
    const both = mergeStates(phone, desk)
    const removed = edit(both, s => { s.periodGoals = withPeriodGoal(s.periodGoals, 'p', null, 9000) }, 9000)
    for (const [a, b] of [[removed, phone], [phone, removed]]) expect(periodGoalsOf(mergeStates(a, b)).map(g => g.id)).toEqual(['d'])
  })
  it('a goal changed on one device wins over the copy it was changed from, in either order', () => {
    const prev = { ...clone(base), periodGoals: withPeriodGoal({}, 'p', { period: 'month', metric: 'workouts', target: 16 }, 2000) }
    const changed = edit(prev, s => { s.periodGoals = withPeriodGoal(s.periodGoals, 'p', { period: 'month', metric: 'workouts', target: 20 }, 6000) }, 7000)
    expect(changed.periodGoals.p._ts).toBeGreaterThan(2000)
    for (const [a, b] of [[prev, changed], [changed, prev]]) expect(periodGoalsOf(mergeStates(a, b))[0].target).toBe(20)
  })
  it('is kept as it is by a kg to lb switch: the targets are stored in kg, km and minutes', () => {
    const S = { ...S0(), periodGoals: withPeriodGoal({}, 'v', { period: 'year', metric: 'volume', target: 500000 }, 1) }
    expect(convertStateUnit(S, 'lb').periodGoals).toEqual(S.periodGoals)
  })
})
