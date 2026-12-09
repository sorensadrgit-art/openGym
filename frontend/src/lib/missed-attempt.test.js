// N15: a missed attempt (a done work set logged at 0 reps) is history, not a lift. It never sets a
// load record, the heaviest weight, the live-record baseline or the load progression reads the
// session at. The 1RM and the rep records already left it out; these pin the weight readers.
import { describe, it, expect } from 'vitest'
import { isMissedAttempt } from './workout-model.js'
import { bestWeightForEntry, bestWeightFor } from './history.js'
import { sessionPrs } from './finish-workout.js'
import { recordBaseline } from './set-records.js'
import { readSession } from './progression.js'
import { monthStats } from './month-story.js'
import { best1RM } from './onerm.js'

const BENCH = '0025'
const ASSISTED = '0017'
const set = (w, r, extra = {}) => ({ w, r, done: true, ...extra })
const wo = (id, d, sets, exId = BENCH, extra = {}) => ({ id, d, start: Date.parse(d + 'T10:00:00'), end: Date.parse(d + 'T11:00:00'), entries: [{ id: exId, sets }], ...extra })
const S0 = workouts => ({ unit: 'kg', weekStart: 1, workouts, bodyweight: [], exWeights: {} })

describe('isMissedAttempt', () => {
  it('is a done work set logged at exactly 0 reps', () => {
    expect(isMissedAttempt(set(120, 0))).toBe(true)
    expect(isMissedAttempt(set(120, '0'))).toBe(true)
  })
  it('is not a set with reps, an undone row, a warm-up or a row with no reps entered', () => {
    expect(isMissedAttempt(set(120, 1))).toBe(false)
    expect(isMissedAttempt({ w: 120, r: 0, done: false })).toBe(false)
    expect(isMissedAttempt(set(120, 0, { phase: 'warmup' }))).toBe(false)
    expect(isMissedAttempt(set(120, undefined))).toBe(false)
    expect(isMissedAttempt(set(120, ''))).toBe(false)
  })
  it('is not a timed hold or a cardio row, which carry no reps on purpose', () => {
    expect(isMissedAttempt(set(20, 0, { sec: 45 }))).toBe(false)
    expect(isMissedAttempt(set(0, 0, { min: 20 }))).toBe(false)
    expect(isMissedAttempt(set(0, 0), { sec: 60 })).toBe(false)
  })
})

describe('weight readers leave a missed attempt out', () => {
  const entry = { id: BENCH, sets: [set(100, 5), set(100, 5), set(120, 0)] }

  it('bestWeightForEntry reads the heaviest lift, not the heaviest attempt', () => {
    expect(bestWeightForEntry(entry)).toBe(100)
  })
  it('an entry of nothing but misses has no best weight, and its topW cannot stand in for one', () => {
    expect(bestWeightForEntry({ id: BENCH, sets: [set(120, 0), set(120, 0)], topW: 120 })).toBe(0)
  })
  it('a per-side row counts only the side that was lifted', () => {
    const row = { w: 30, r: 8, done: true, sides: { L: set(30, 8), R: set(34, 0) } }
    expect(bestWeightForEntry({ id: BENCH, sets: [row] })).toBe(30)
  })
  it('a timed hold with an added load still counts its weight', () => {
    expect(bestWeightForEntry({ id: BENCH, target: { sec: 30 }, sets: [set(20, 0, { sec: 30 })] })).toBe(20)
  })
  it('bestWeightFor and the record baseline keep the real best', () => {
    const S = S0([wo('a', '2026-10-01', entry.sets)])
    expect(bestWeightFor(S, BENCH)).toBe(100)
    expect(recordBaseline(S, BENCH).weight).toBe(100)
  })
  it('the 1RM already ignored it, and still does', () => {
    const S = S0([wo('a', '2026-10-01', entry.sets)])
    expect(best1RM(S, BENCH)?.w).toBe(100)
  })
  it('on an assistance machine a miss with less help is no record either', () => {
    const S = S0([wo('a', '2026-10-01', [set(40, 8)], ASSISTED)])
    expect(bestWeightForEntry({ id: ASSISTED, sets: [set(40, 8), set(20, 0)] })).toBe(40)
    expect(sessionPrs(S, [{ id: ASSISTED, sets: [set(40, 8), set(20, 0)] }]).prs).toEqual([])
  })
})

describe('load records', () => {
  const S = S0([wo('a', '2026-10-01', [set(100, 5)])])

  it('a missed heavier attempt is not a load PR', () => {
    expect(sessionPrs(S, [{ id: BENCH, sets: [set(100, 5), set(120, 0)] }]).prs).toEqual([])
  })
  it('a per-side row with one side missed is judged by the side lifted, so a repeat is no PR', () => {
    const row = () => ({ w: 34, r: 8, done: true, sides: { L: set(30, 8), R: set(34, 0) } })
    const H = S0([wo('a', '2026-10-01', [row()])])
    expect(sessionPrs(H, [{ id: BENCH, sets: [row()] }]).prs).toEqual([])
  })
  it('a lifted heavier set still is', () => {
    expect(sessionPrs(S, [{ id: BENCH, sets: [set(100, 5), set(105, 1), set(120, 0)] }]).prs).toEqual([BENCH])
  })
  it('the month story names the weight lifted, not the weight missed', () => {
    const st = monthStats(S0([
      wo('a', '2026-09-20', [set(90, 5)]),
      wo('b', '2026-10-05', [set(95, 3), set(110, 0)]),
    ]), '2026-10')
    expect(st.records).toEqual([expect.objectContaining({ id: BENCH, w: 95, gain: 5 })])
  })
})

describe('the month story reads a per-side row side by side', () => {
  it('a missed side is not the weight the month lifted', () => {
    const row = { w: 34, r: 8, done: true, sides: { L: set(32, 8), R: set(34, 0) } }
    const st = monthStats(S0([
      wo('a', '2026-09-20', [set(30, 5)]),
      wo('b', '2026-10-05', [row], BENCH, { prs: [BENCH] }),
    ]), '2026-10')
    expect(st.records).toEqual([expect.objectContaining({ id: BENCH, w: 32, gain: 2 })])
  })
})

describe('progression reads the load that was lifted', () => {
  it('an extra missed attempt does not raise the session weight', () => {
    // An import or an older session: no target of its own, so every set is read.
    const s = readSession({ id: BENCH, sets: [set(100, 5), set(100, 5), set(100, 5), set(120, 0)] }, { sets: 3, reps: 5 })
    expect(s.weight).toBe(100)
  })
  it('a session of nothing but misses is still read at the load it tried, and as missed', () => {
    const s = readSession({ id: BENCH, target: { sets: 2, reps: 5 }, sets: [set(120, 0), set(120, 0)] })
    expect(s.weight).toBe(120)
    expect(s.ok).toBe(false)
  })
  it('a miss inside the plan still reads the session as missed', () => {
    const s = readSession({ id: BENCH, target: { sets: 3, reps: 5 }, sets: [set(100, 5), set(100, 5), set(100, 0)] })
    expect(s.weight).toBe(100)
    expect(s.ok).toBe(false)
  })
})
