// N8: choosing which of a session's changes go back into the routine. A set added or taken away in
// the workout is offered as one more change, and the user picks which changes to keep.
import { describe, it, expect } from 'vitest'
import { routineChangesFromEntry, updateRoutineFromEntry } from './routines.js'

const BENCH = '0025'
const PLANK = '0464'

const work = n => Array.from({ length: n }, () => ({ w: 60, r: 5, done: false }))
const entry = (id, sets, target = {}) => ({ id, rid: 'A', sets, target: { id, ...target } })
const routineWith = slot => ({ id: 'A', ex: [{ id: BENCH, sets: 3, mode: 'reps', reps: 5, weight: 60, ...slot }] })
const setsChange = found => found?.changes.find(c => c.key === 'sets')

describe('routineChangesFromEntry: the work-set count', () => {
  it('offers a set added in the session', () => {
    const found = routineChangesFromEntry(routineWith({}), [entry(BENCH, work(4), { sets: 3, reps: 5 })], 0)
    expect(setsChange(found)).toEqual({ key: 'sets', from: 3, to: 4 })
  })

  it('offers a set taken away', () => {
    const found = routineChangesFromEntry(routineWith({}), [entry(BENCH, work(2), { sets: 3, reps: 5 })], 0)
    expect(setsChange(found)).toEqual({ key: 'sets', from: 3, to: 2 })
  })

  it('counts work sets, not warm-ups', () => {
    const rows = [{ w: 30, r: 5, phase: 'warmup' }, ...work(3)]
    expect(setsChange(routineChangesFromEntry(routineWith({}), [entry(BENCH, rows, { sets: 3, reps: 5 })], 0))).toBeUndefined()
  })

  it('is not offered when the session was planned with another count (a deload, a wave, a rule)', () => {
    const found = routineChangesFromEntry(routineWith({}), [entry(BENCH, work(5), { sets: 4, reps: 5 })], 0)
    expect(setsChange(found)).toBeUndefined()
  })

  it('is not offered for rest-pause, which the planner trains as one work set whatever the count', () => {
    const rp = { intensifier: { type: 'restpause', totalReps: 20, restSec: 15 } }
    const rows = [{ w: 60, r: 5, phase: 'warmup' }, { w: 60, r: 20, done: false, type: 'restpause', clusters: [{ r: 8 }, { r: 5 }] }]
    const found = routineChangesFromEntry(routineWith(rp), [entry(BENCH, rows, { sets: 3, reps: 5, ...rp })], 0)
    expect(setsChange(found)).toBeUndefined()
  })

  it('is not offered for a pyramid, a set range or cardio', () => {
    const pyr = routineWith({ pyramid: [{ r: 12 }, { r: 8 }, { r: 6 }] })
    expect(setsChange(routineChangesFromEntry(pyr, [entry(BENCH, work(4), { sets: 3 })], 0))).toBeUndefined()
    const range = routineWith({ setsMax: 5 })
    expect(setsChange(routineChangesFromEntry(range, [entry(BENCH, work(4), { sets: 3, setsMax: 5 })], 0))).toBeUndefined()
    const bike = { id: 'A', ex: [{ id: '2138', sets: 1, mode: 'cardio', min: 20 }] }
    expect(setsChange(routineChangesFromEntry(bike, [entry('2138', [{ min: 20 }, { min: 10 }], { sets: 1, mode: 'cardio' })], 0))).toBeUndefined()
  })

  it('reads a per-side hold as one set for its left and right rows', () => {
    const routine = { id: 'A', ex: [{ id: PLANK, sets: 2, mode: 'time', sec: 30, side: true }] }
    const rows = n => Array.from({ length: n }, (_, i) => ({ sec: 30, side: i % 2 ? 'R' : 'L' }))
    const target = { sets: 2, mode: 'time', sec: 30, side: true }
    expect(setsChange(routineChangesFromEntry(routine, [entry(PLANK, rows(4), target)], 0))).toBeUndefined()
    expect(setsChange(routineChangesFromEntry(routine, [entry(PLANK, rows(6), target)], 0))).toEqual({ key: 'sets', from: 2, to: 3 })
  })
})

describe('updateRoutineFromEntry: only the chosen changes', () => {
  const session = () => [entry(BENCH, work(4), { sets: 3, reps: 5, restSec: 150, note: 'elbows in' })]

  it('applies every change when none were chosen, as before', () => {
    const routine = routineWith({ restSec: 90 })
    const applied = updateRoutineFromEntry(routine, session(), 0)
    expect(applied.map(c => c.key).sort()).toEqual(['note', 'restSec', 'sets'])
    expect(routine.ex[0]).toMatchObject({ sets: 4, restSec: 150, note: 'elbows in' })
  })

  it('applies only the keys picked', () => {
    const routine = routineWith({ restSec: 90 })
    const applied = updateRoutineFromEntry(routine, session(), 0, 0, ['sets'])
    expect(applied).toEqual([{ key: 'sets', from: 3, to: 4 }])
    expect(routine.ex[0]).toMatchObject({ sets: 4, restSec: 90 })
    expect(routine.ex[0].note).toBeUndefined()
  })

  it('changes nothing when nothing was picked', () => {
    const routine = routineWith({ restSec: 90 })
    const before = structuredClone(routine)
    expect(updateRoutineFromEntry(routine, session(), 0, 0, [])).toBeNull()
    expect(routine).toEqual(before)
  })
})
