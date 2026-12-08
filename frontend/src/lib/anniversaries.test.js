import { describe, expect, it } from 'vitest'
import { anniversaries, ANNIVERSARY_DAYS } from './anniversaries.js'

// N6: real moments from the user's own history, on or just before today a year or more back.
const SQUAT = '0043'
const done = (w, r, more = {}) => ({ w, r, done: true, ...more })
const wo = (id, d, entries, prs = []) => ({ id, d, start: Date.parse(d + 'T10:00:00'), entries, prs })
const now = new Date('2026-12-08T09:00:00').getTime()

describe('anniversaries', () => {
  it('finds the first workout and a record set a year or more ago this week, nearest day first', () => {
    const log = [
      wo('first', '2024-12-05', [{ id: SQUAT, sets: [done(60, 5)] }]),
      wo('mid', '2025-06-01', [{ id: SQUAT, sets: [done(90, 5)] }], [SQUAT]),
      wo('pr', '2025-12-08', [{ id: SQUAT, sets: [done(60, 5, { phase: 'warmup' }), done(100, 3), done(95, 5)] }], [SQUAT]),
    ]
    expect(anniversaries(log, { now })).toEqual([
      { kind: 'pr', years: 1, ago: 0, d: '2025-12-08', id: 'pr', exId: SQUAT, w: 100 },
      { kind: 'first', years: 2, ago: 3, d: '2024-12-05', id: 'first' },
    ])
  })

  it('looks back a week, not forward, and not at this year', () => {
    expect(ANNIVERSARY_DAYS).toBe(7)
    const log = [wo('a', '2025-11-30', [{ id: SQUAT, sets: [done(60, 5)] }]), wo('b', '2025-12-09', [], []), wo('c', '2026-12-08', [], [SQUAT])]
    expect(anniversaries(log, { now })).toEqual([])
  })

  it('reaches back across the new year', () => {
    const jan = new Date('2027-01-02T09:00:00').getTime()
    const log = [wo('a', '2025-12-30', [{ id: SQUAT, sets: [done(60, 5)] }])]
    expect(anniversaries(log, { now: jan })).toEqual([{ kind: 'first', years: 1, ago: 3, d: '2025-12-30', id: 'a' }])
  })

  it('keeps 29 February on the 28th in a year without one', () => {
    const log = [wo('a', '2024-02-29', [{ id: SQUAT, sets: [done(60, 5)] }])]
    expect(anniversaries(log, { now: new Date('2025-02-28T09:00:00').getTime() })).toHaveLength(1)
  })

  it('names the least help on an assistance machine, the load that set the record', () => {
    const ASSISTED = '0017' // assisted pull-up, leverage machine: the weight is help
    const log = [
      wo('x', '2025-06-01', [{ id: ASSISTED, sets: [done(30, 8)] }]),
      wo('a', '2025-12-08', [{ id: ASSISTED, sets: [done(40, 8), done(20, 5)] }], [ASSISTED]),
    ]
    expect(anniversaries(log, { now })).toEqual([
      { kind: 'pr', years: 1, ago: 0, d: '2025-12-08', id: 'a', exId: ASSISTED, w: 20 },
    ])
  })

  it('skips a record with no loaded set to name, and an empty history', () => {
    const log = [wo('x', '2024-01-01', []), wo('a', '2025-12-08', [{ id: SQUAT, sets: [done(0, 10)] }], [SQUAT])]
    expect(anniversaries(log, { now })).toEqual([])
    expect(anniversaries(undefined, { now })).toEqual([])
  })
})

describe('anniversary records across repeated exercise entries', () => {
  it('uses the best completed load, even when a later occurrence earned the PR', () => {
    const log = [
      wo('older', '2025-06-01', [{ id: SQUAT, sets: [done(80, 5)] }]),
      wo('pr', '2025-12-08', [
        { id: SQUAT, sets: [done(70, 5)] },
        { id: SQUAT, sets: [done(100, 5), done(120, 5, { phase: 'warmup' }), { w: 130, r: 5, done: false }] },
      ], [SQUAT]),
    ]
    expect(anniversaries(log, { now })).toEqual([
      { kind: 'pr', years: 1, ago: 0, d: '2025-12-08', id: 'pr', exId: SQUAT, w: 100 },
    ])
  })

  it('finds the least positive assistance across entries without duplicating a repeated PR id', () => {
    const ASSISTED = '0017'
    const log = [
      wo('older', '2025-06-01', [{ id: ASSISTED, sets: [done(30, 5)] }]),
      wo('pr', '2025-12-08', [
        { id: ASSISTED, sets: [done(25, 5)] },
        { id: ASSISTED, sets: [done(20, 5), done(0, 5), done(10, 5, { phase: 'warmup' }), { w: 5, r: 5, done: false }] },
      ], [ASSISTED, ASSISTED]),
    ]
    expect(anniversaries(log, { now })).toEqual([
      { kind: 'pr', years: 1, ago: 0, d: '2025-12-08', id: 'pr', exId: ASSISTED, w: 20 },
    ])
  })
})
