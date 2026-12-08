import { describe, expect, it } from 'vitest'
import { goalOf, withExGoal, goalProgress } from './ex-goals.js'
import { mergeStates, STAMPED_MAPS } from './sync-merge.js'
import { STAMPED_MAPS as API_STAMPED_MAPS } from '../../../api/sync-stamps.js'
import { convertStateUnit, convertWeight } from './units.js'
import { mergeExercise } from './exercise-merge.js'
import { EXDB, isAssisted } from './exercises.js'

// N3: a weight for reps per exercise, optionally by a date (S.exGoals, a stamped map).
const SQUAT = '0043', BENCH = '0025'
const ASSISTED = '0017' // assisted pull-up, leverage machine: the weight is help
const done = (w, r) => ({ w, r, done: true })
const wo = (id, d, exId, sets) => ({ id, d, start: Date.parse(d + 'T10:00:00'), entries: [{ id: exId, target: { mode: 'reps' }, sets }] })
const now = new Date('2026-12-08T09:00:00').getTime()

describe('a goal per exercise', () => {
  it('is set and cleared as stamped entries, and read back only when whole', () => {
    let m = withExGoal({}, SQUAT, { w: 100, r: 5, by: '2027-03-01' }, 10)
    expect(m[SQUAT]).toEqual({ w: 100, r: 5, by: '2027-03-01', _ts: 10 })
    expect(goalOf({ exGoals: m }, SQUAT)).toEqual({ w: 100, r: 5, by: '2027-03-01' })
    m = withExGoal(m, SQUAT, null, 20)
    expect(m[SQUAT]).toEqual({ w: null, _ts: 20 })
    expect(goalOf({ exGoals: m }, SQUAT)).toBeNull()
    expect(goalOf({ exGoals: { [SQUAT]: { w: 100, r: 0, _ts: 1 } } }, SQUAT)).toBeNull()
    expect(goalOf({}, SQUAT)).toBeNull()
  })

  it('reads how close the best set for that many reps is, and what the best 1RM says is possible', () => {
    const S = { unit: 'kg', workouts: [wo('a', '2026-11-01', SQUAT, [done(90, 5)])], exGoals: withExGoal({}, SQUAT, { w: 100, r: 5 }, 1) }
    const p = goalProgress(S, SQUAT, { now })
    expect(p).toMatchObject({ goal: { w: 100, r: 5 }, best: { w: 90, r: 5, d: '2026-11-01' }, possible: 90, done: false, daysLeft: null })
    expect(p.pct).toBeCloseTo(0.9)
  })

  it('keeps reading a goal set as entered as entered, whatever the dumbbells now log', () => {
    // 30 × 5 set with nothing logged (as entered), 40 × 5 then logged as the total of both bells.
    // Switching the exercise to "each" later does not halve that set for this goal.
    const DB = EXDB.find(e => e.eq === 'dumbbell' && !isAssisted(e.id)).id
    const logged = { id: 'a', d: '2026-11-01', start: Date.parse('2026-11-01T10:00:00'), entries: [{ id: DB, target: { mode: 'reps', dbLoad: 'total' }, sets: [done(40, 5)] }] }
    const S = { unit: 'kg', workouts: [logged], exGoals: withExGoal({}, DB, { w: 30, r: 5 }, 1) }
    expect(goalProgress(S, DB, { now }).done).toBe(true)
    expect(goalProgress({ ...S, dbLoad: { [DB]: 'each' } }, DB, { now }).done).toBe(true)
  })

  it('reads what is possible up to the formula\'s own rep cap: 15 for the weighted blend', () => {
    const S = { unit: 'kg', workouts: [wo('a', '2026-11-01', SQUAT, [done(100, 10)])], exGoals: withExGoal({}, SQUAT, { w: 100, r: 15 }, 1) }
    const weighted = goalProgress(S, SQUAT, { now, formula: 'weighted' })
    expect(weighted.possible).toBeGreaterThan(0)
    expect(weighted.pct).toBeCloseTo(weighted.possible / 100)
    // One formula alone stops at 12 reps, so a 15-rep goal has nothing it can say.
    expect(goalProgress(S, SQUAT, { now, formula: 'epley' }).possible).toBeNull()
  })

  it('is met by a set of at least that weight for at least that many reps', () => {
    const S = { unit: 'kg', workouts: [wo('a', '2026-11-01', SQUAT, [done(90, 5)]), wo('b', '2026-12-01', SQUAT, [done(100, 6)])], exGoals: withExGoal({}, SQUAT, { w: 100, r: 5, by: '2026-12-31' }, 1) }
    expect(goalProgress(S, SQUAT, { now })).toMatchObject({ done: true, pct: 1, best: { w: 100 }, daysLeft: 23 })
  })

  it('on an assistance machine is met by less help, and has no percentage', () => {
    const goal = withExGoal({}, ASSISTED, { w: 20, r: 5 }, 1)
    const before = { unit: 'kg', workouts: [wo('a', '2026-11-01', ASSISTED, [done(30, 5)])], exGoals: goal }
    expect(goalProgress(before, ASSISTED, { now })).toMatchObject({ done: false, pct: null, best: { w: 30 } })
    const after = { ...before, workouts: [...before.workouts, wo('b', '2026-12-01', ASSISTED, [done(20, 6)])] }
    expect(goalProgress(after, ASSISTED, { now })).toMatchObject({ done: true, pct: null, best: { w: 20 } })
  })

  it('with nothing logged yet has no best and no percentage, and with no goal there is nothing', () => {
    const S = { unit: 'kg', workouts: [], exGoals: withExGoal({}, SQUAT, { w: 100, r: 5 }, 1) }
    expect(goalProgress(S, SQUAT, { now })).toMatchObject({ best: null, possible: null, done: false, pct: 0 })
    expect(goalProgress({ unit: 'kg', workouts: [] }, SQUAT, { now })).toBeNull()
  })
})

describe('exGoals in sync, units and exercise merges', () => {
  it('is a stamped map on both sides, so a clear wins over an older copy that still had the goal', () => {
    expect(STAMPED_MAPS).toContain('exGoals')
    expect(API_STAMPED_MAPS).toEqual(STAMPED_MAPS)
    const older = { unit: 'kg', _ts: 5, exGoals: withExGoal({}, SQUAT, { w: 100, r: 5 }, 5) }
    const newer = { unit: 'kg', _ts: 9, exGoals: withExGoal({}, SQUAT, null, 9) }
    expect(goalOf(mergeStates(older, newer), SQUAT)).toBeNull()
    expect(goalOf(mergeStates(newer, older), SQUAT)).toBeNull()
  })

  it('moves to the other unit with the rest of the weights', () => {
    const S = { unit: 'kg', workouts: [], exGoals: withExGoal({}, SQUAT, { w: 100, r: 5 }, 1) }
    const lb = convertStateUnit(S, 'lb')
    expect(lb.exGoals[SQUAT]).toEqual({ w: convertWeight(100, 'kg', 'lb'), r: 5, _ts: 1 })
    expect(convertStateUnit({ ...S, exGoals: withExGoal({}, SQUAT, null, 2) }, 'lb').exGoals[SQUAT]).toEqual({ w: null, _ts: 2 })
  })

  it('moves with an exercise merged into one that has no goal of its own', () => {
    const S = { unit: 'kg', workouts: [], routines: [], exGoals: withExGoal({}, BENCH, { w: 80, r: 8 }, 1) }
    mergeExercise(S, BENCH, SQUAT, { now: 50 })
    expect(goalOf(S, SQUAT)).toEqual({ w: 80, r: 8 })
    expect(goalOf(S, BENCH)).toBeNull()
  })
})
