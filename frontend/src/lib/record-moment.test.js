import { describe, expect, it } from 'vitest'
import { recordMoment } from './record-moment.js'

const BENCH = '0025', PULL = '0017' // barbell bench press, assisted pull-up
const done = (w, r, more) => ({ w, r, done: true, ...more })
const state = (sets, { id = BENCH, past = [done(80, 8)], target = { mode: 'reps' }, ...patch } = {}) => ({
  unit: 'kg',
  workouts: [{ id: 'old', d: '2026-10-01', start: 1, entries: [{ id, target, sets: past }] }],
  active: { id: 'a', d: '2026-10-09', start: 2, entries: [{ id, target, sets }] },
  ...patch,
})

describe('recordMoment', () => {
  it('is the set that beat the record, with the plates it was done with', () => {
    const m = recordMoment(state([done(100, 8, { rir: 1 })]), 0, 0)
    expect(m).toMatchObject({ first: true, assisted: false, label: '100×8', iron: { kind: 'pairs', plates: [25, 15] } })
    expect(m.kinds).toContain('weight')
  })
  it('is nothing for a set that beats nothing, a first-ever log, or with trophies off', () => {
    expect(recordMoment(state([done(80, 8)]), 0, 0)).toBeNull()
    expect(recordMoment(state([done(100, 8)], { past: [] }), 0, 0)).toBeNull()
    expect(recordMoment(state([done(100, 8)], { liveRecords: false }), 0, 0)).toBeNull()
    expect(recordMoment(state([done(100, 8)]), 0, 3)).toBeNull()
  })
  it('is there for more reps at the same weight too', () => {
    expect(recordMoment(state([done(80, 11)]), 0, 0)).toMatchObject({ kinds: expect.arrayContaining(['reps']), label: '80×11', first: true })
  })
  it('is the first only once per exercise', () => {
    const S = state([done(90, 8), done(100, 8)])
    expect(recordMoment(S, 0, 1).first).toBe(false)
    // The same exercise added to the session a second time.
    const twice = state([done(90, 8)])
    twice.active.entries.push({ id: BENCH, target: { mode: 'reps' }, sets: [done(100, 8)] })
    expect(recordMoment(twice, 1, 0)).toMatchObject({ first: false, label: '100×8' })
  })
  it('is held against the slot above when an exercise is in the workout twice', () => {
    const twice = state([done(110, 5)], { past: [done(100, 5)] })
    twice.active.entries.push({ id: BENCH, target: { mode: 'reps' }, sets: [done(105, 5), done(112.5, 5)] })
    expect(recordMoment(twice, 0, 0).kinds).toContain('weight')
    expect(recordMoment(twice, 1, 0)).toBeNull()
    expect(recordMoment(twice, 1, 1).kinds).toContain('weight')
  })
  it('reads both sides of a left/right set, and draws no bar for two different loads', () => {
    const sides = (L, R) => ({ w: 0, r: 0, done: true, sides: { L: done(...L), R: done(...R) } })
    const even = recordMoment(state([sides([100, 8], [100, 7])]), 0, 0)
    expect(even.label).toMatch(/100×8.*100×7/)
    expect(even.iron.plates).toEqual([25, 15])
    expect(recordMoment(state([sides([100, 8], [90, 8])]), 0, 0).iron).toBeNull()
  })
  it('has no bar on an assistance machine, for a hold, or with plates switched off', () => {
    const help = recordMoment(state([done(20, 8)], { id: PULL, past: [done(30, 8)] }), 0, 0)
    expect(help).toMatchObject({ assisted: true, iron: null })
    const hold = recordMoment(state([{ sec: 60, done: true }], { id: '0464', target: { mode: 'time' }, past: [{ sec: 40, done: true }] }), 0, 0)
    expect(hold).toMatchObject({ kinds: ['hold'], iron: null })
    expect(recordMoment(state([done(100, 8)], { modules: { plates: false } }), 0, 0).iron).toBeNull()
  })
  it('reads an exercise pinned to the other unit in that unit', () => {
    const m = recordMoment(state([done(100, 8)], { exUnit: { [BENCH]: { unit: 'lb', _ts: 1 } } }), 0, 0)
    expect(m.label).toMatch(/^220.*×8.*\(lb\)$/)
  })
})
