// R4 (round 3): records for holds, carries and cardio, beside the rep records of set-records.js.
import { describe, expect, it } from 'vitest'
import { MOTION_KINDS, motionModeOf, motionValuesOf, motionBaseline, motionKindsOf, foldMotion, motionAny, motionRecordList, motionRecordValue, fmtPaceSec } from './motion-records.js'
import { recordBaseline, entryRecords, savedEntryRecords, mergeKinds, RECORD_KINDS } from './set-records.js'

const PLANK = 'plank', RUN = 'run', CARRY = 'carry', BENCH = '0025'
const at = d => Date.parse(d + 'T10:00:00')
const day = (id, d, entries) => ({ id, d, start: at(d), entries })
const hold = (sec, extra = {}) => ({ sec, w: 0, done: true, ...extra })
const run = (min, km, extra = {}) => ({ min, km, speed: Math.round(km / (min / 60) * 100) / 100, done: true, ...extra })
const carry = (m, w = 32, extra = {}) => ({ m, w, done: true, ...extra })
const plankE = sets => ({ id: PLANK, target: { mode: 'time' }, sets })
const runE = sets => ({ id: RUN, target: { mode: 'cardio' }, sets })
const carryE = sets => ({ id: CARRY, target: { mode: 'distance' }, sets })
const S0 = workouts => ({ workouts, bodyweight: [], exWeights: {} })

describe('what kind of set it is', () => {
  it('reads the mode from the set and its target, as the rest of the app does', () => {
    expect(motionModeOf(hold(30), { mode: 'time' })).toBe('time')
    expect(motionModeOf({ min: 20, speed: 8, done: true }, {})).toBe('cardio')
    expect(motionModeOf(carry(40), {})).toBe('distance')
    expect(motionModeOf({ w: 80, r: 5, done: true }, { mode: 'reps' })).toBeNull()
    // No target: the set's own fields still say what it was.
    expect(motionModeOf(hold(30))).toBe('time')
  })
  it('stores every value in seconds and metres, pace in seconds per kilometre', () => {
    expect(motionValuesOf(hold(75), 'time')).toEqual({ hold: 75 })
    expect(motionValuesOf(carry(40), 'distance')).toEqual({ distance: 40 })
    expect(motionValuesOf(run(25, 5), 'cardio')).toEqual({ distance: 5000, duration: 1500, pace: 300 })
    // A set logged by speed has its distance as speed × time, as everywhere else (distanceKmOf).
    expect(motionValuesOf({ min: 30, speed: 10, done: true }, 'cardio')).toEqual({ distance: 5000, duration: 1800, pace: 360 })
    // Minutes alone: a duration, no distance and no pace.
    expect(motionValuesOf({ min: 30, speed: 0, done: true }, 'cardio')).toEqual({ duration: 1800 })
    expect(motionValuesOf(hold(0), 'time')).toEqual({})
  })
  it('the kinds come after the rep kinds, which keep their order', () => {
    expect(MOTION_KINDS).toEqual(['hold', 'distance', 'duration', 'pace'])
    expect(RECORD_KINDS).toEqual(['weight', 'reps', 'e1rm', 'volume', 'hold', 'distance', 'duration', 'pace'])
  })
})

describe('motion baseline', () => {
  it('keeps the best of each mode apart: a carry’s metres never stand for a run’s', () => {
    const S = S0([day('a', '2026-10-01', [plankE([hold(60), hold(45)]), runE([run(25, 5)]), carryE([carry(40)])])])
    expect(motionBaseline(S, PLANK).time).toEqual({ hold: 60 })
    expect(motionBaseline(S, RUN).cardio).toEqual({ distance: 5000, duration: 1500, pace: 300 })
    expect(motionBaseline(S, CARRY).distance).toEqual({ distance: 40 })
    expect(motionBaseline(S, PLANK).cardio).toEqual({ distance: 0, duration: 0, pace: null })
  })
  it('leaves out warm-ups, open sets and a mobility or cool-down block (N19)', () => {
    const S = S0([day('a', '2026-10-01', [
      plankE([hold(90, { phase: 'warmup' }), hold(120, { done: false }), hold(30)]),
      { ...plankE([hold(300)]), block: 'cooldown' },
    ])])
    expect(motionBaseline(S, PLANK).time).toEqual({ hold: 30 })
  })
  it('is cached while the history is the same array', () => {
    const S = S0([day('a', '2026-10-01', [plankE([hold(30)])])])
    expect(motionBaseline(S, PLANK)).toBe(motionBaseline({ ...S }, PLANK))
  })
  it('does not read imported activities, which are not sets', () => {
    const S = { ...S0([]), activities: { a: { d: '2026-10-01', sport: 'run', min: 50, km: 10 } } }
    expect(motionBaseline(S, RUN).cardio).toEqual({ distance: 0, duration: 0, pace: null })
  })
})

describe('motion record kinds', () => {
  const S = S0([day('a', '2026-10-01', [plankE([hold(60)]), runE([run(25, 5)]), carryE([carry(40)])])])
  it('a longer hold is a record; the same hold is not', () => {
    const b = motionBaseline(S, PLANK)
    expect(motionKindsOf(hold(61), 'time', b)).toEqual(['hold'])
    expect(motionKindsOf(hold(60), 'time', b)).toEqual([])
    expect(motionKindsOf(hold(45), 'time', b)).toEqual([])
  })
  it('a run can set distance, duration and pace records, each on its own', () => {
    const b = motionBaseline(S, RUN)
    expect(motionKindsOf(run(30, 6), 'cardio', b)).toEqual(['distance', 'duration'])
    expect(motionKindsOf(run(20, 5), 'cardio', b)).toEqual(['pace'])
    expect(motionKindsOf(run(40, 10), 'cardio', b)).toEqual(['distance', 'duration', 'pace'])
    expect(motionKindsOf(run(25, 5), 'cardio', b)).toEqual([])
    // The same pace by another distance is a tie, not a record, even read from a speed.
    expect(motionKindsOf({ min: 50, speed: 12, done: true }, 'cardio', b).includes('pace')).toBe(false)
    // Minutes only: a duration record at most, never a pace.
    expect(motionKindsOf({ min: 60, speed: 0, done: true }, 'cardio', b)).toEqual(['duration'])
  })
  it('a carry sets a distance record', () => {
    const b = motionBaseline(S, CARRY)
    expect(motionKindsOf(carry(45), 'distance', b)).toEqual(['distance'])
    expect(motionKindsOf(carry(40, 48), 'distance', b)).toEqual([])
  })
  it('the first of each kind is a baseline, not a record', () => {
    const empty = motionBaseline(S0([]), RUN)
    expect(motionKindsOf(run(25, 5), 'cardio', empty)).toEqual([])
    // Minutes only before: the first set with a distance sets no distance or pace record.
    const mins = motionBaseline(S0([day('a', '2026-10-01', [runE([{ min: 20, speed: 0, done: true }])])]), RUN)
    expect(motionKindsOf(run(25, 5), 'cardio', mins)).toEqual(['duration'])
  })
  it('a mode never logged before sets nothing, while one with any best gives each later set a chance', () => {
    expect(motionAny(motionBaseline(S0([]), RUN), 'cardio')).toBe(false)
    expect(motionAny(motionBaseline(S, RUN), 'cardio')).toBe(true)
    const mins = S0([day('a', '2026-10-01', [runE([{ min: 20, speed: 0, done: true }])])])
    expect(entryRecords(runE([run(25, 5), run(30, 6)]), recordBaseline(mins, RUN))).toEqual([['duration'], ['distance', 'duration']])
  })
  it('folds a set in for the sets after it', () => {
    const b = foldMotion(motionBaseline(S, PLANK), hold(70), 'time')
    expect(b.time.hold).toBe(70)
    expect(motionKindsOf(hold(65), 'time', b)).toEqual([])
  })
})

describe('entry records with holds and cardio', () => {
  const S = S0([day('a', '2026-10-01', [plankE([hold(60)]), runE([run(25, 5)]), carryE([carry(40)])])])
  it('marks a hold the moment it is longer than ever, and the next one against it', () => {
    const rec = entryRecords(plankE([hold(90, { phase: 'warmup' }), hold(62), hold(61), hold(70), hold(80, { done: false })]), recordBaseline(S, PLANK))
    expect(rec).toEqual([[], ['hold'], [], ['hold'], []])
  })
  it('marks distance, duration and pace on a run', () => {
    const rec = entryRecords(runE([run(40, 10), run(20, 5)]), recordBaseline(S, RUN))
    expect(rec).toEqual([['distance', 'duration', 'pace'], []])
  })
  it('marks a carry', () => {
    expect(entryRecords(carryE([carry(50)]), recordBaseline(S, CARRY))).toEqual([['distance']])
  })
  it('a per-side hold counts each side as its own set', () => {
    const rec = entryRecords({ id: PLANK, target: { mode: 'time', side: true }, sets: [hold(65, { side: 'L' }), hold(64, { side: 'R' })] }, recordBaseline(S, PLANK))
    expect(rec).toEqual([['hold'], []])
  })
  it('a mobility or cool-down block earns nothing', () => {
    expect(entryRecords({ ...plankE([hold(300)]), block: 'mobility' }, recordBaseline(S, PLANK))).toEqual([[]])
  })
  it('a first-ever hold earns nothing', () => {
    expect(entryRecords(plankE([hold(30), hold(40)]), recordBaseline(S0([]), PLANK))).toEqual([[], []])
  })
  it('marks a saved workout against the workouts before it only', () => {
    const w1 = day('a', '2026-10-01', [plankE([hold(60)])])
    const w2 = day('b', '2026-10-08', [plankE([hold(75)])])
    const w3 = day('c', '2026-10-15', [plankE([hold(90)])])
    const H = S0([w1, w2, w3])
    expect(savedEntryRecords(H, w1, w1.entries[0])[0]).toEqual([])
    expect(savedEntryRecords(H, w2, w2.entries[0])[0]).toEqual(['hold'])
    expect(savedEntryRecords(H, w3, w3.entries[0])[0]).toEqual(['hold'])
  })
  it('rep records are unchanged beside them', () => {
    const R = S0([day('a', '2026-10-01', [{ id: BENCH, sets: [{ w: 80, r: 5, done: true }] }])])
    const rec = entryRecords({ id: BENCH, sets: [{ w: 82.5, r: 5, done: true }, { w: 80, r: 0, done: true }] }, recordBaseline(R, BENCH))
    expect(rec).toEqual([['weight', 'e1rm', 'volume'], []])
  })
  it('merges the kinds of two rows in record order', () => {
    expect(mergeKinds(['pace'], ['hold', 'pace'])).toEqual(['hold', 'pace'])
    expect(mergeKinds(null, ['weight'])).toEqual(['weight'])
  })
})

describe('records list', () => {
  it('lists the best of each kind with the day it was first reached', () => {
    const S = S0([
      day('a', '2026-10-01', [runE([run(25, 5)])]),
      day('b', '2026-10-08', [runE([run(50, 10), run(20, 5)])]),
      day('c', '2026-10-15', [runE([run(50, 10)])]),
    ])
    expect(motionRecordList(S, RUN)).toEqual([
      { mode: 'cardio', kind: 'distance', value: 10000, d: '2026-10-08' },
      { mode: 'cardio', kind: 'duration', value: 3000, d: '2026-10-08' },
      { mode: 'cardio', kind: 'pace', value: 240, d: '2026-10-08' },
    ])
  })
  it('lists the longest hold, and nothing for rep work', () => {
    const S = S0([day('a', '2026-10-01', [plankE([hold(60)]), { id: BENCH, sets: [{ w: 80, r: 5, done: true }] }])])
    expect(motionRecordList(S, PLANK)).toEqual([{ mode: 'time', kind: 'hold', value: 60, d: '2026-10-01' }])
    expect(motionRecordList(S, BENCH)).toEqual([])
  })
  it('shows each value in the profile’s units', () => {
    const km = { unit: 'kg' }, mi = { unit: 'lb' }
    expect(motionRecordValue({ mode: 'time', kind: 'hold', value: 90 }, km)).toBe('1:30')
    expect(motionRecordValue({ mode: 'cardio', kind: 'duration', value: 3000 }, km)).toBe('50:00')
    expect(motionRecordValue({ mode: 'cardio', kind: 'distance', value: 10000 }, km)).toBe('10 km')
    expect(motionRecordValue({ mode: 'cardio', kind: 'distance', value: 16093.44 }, mi)).toBe('10 mi')
    expect(motionRecordValue({ mode: 'cardio', kind: 'pace', value: 300 }, mi)).toBe('8:03 /mi')
    expect(motionRecordValue({ mode: 'distance', kind: 'distance', value: 40 }, km, {})).toBe('40 m')
    expect(motionRecordValue({ mode: 'distance', kind: 'distance', value: 45.72 }, km, { mUnit: 'yd' })).toBe('50 yd')
  })
  it('shows a pace per kilometre or per mile', () => {
    expect(fmtPaceSec(300, 'km')).toBe('5:00 /km')
    expect(fmtPaceSec(300, 'mi')).toBe('8:03 /mi')
    expect(fmtPaceSec(null, 'km')).toBe('')
  })
})
