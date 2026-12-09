import { describe, expect, it } from 'vitest'
import { effortAtLoad, effortReadsOf, risingEffort, CREEP_SESSIONS, CREEP_DROP, CREEP_END } from './effort-creep.js'

const BENCH = '0025', ASSISTED_DIP = '0009'
const entry = (sets, extra = {}) => ({ id: BENCH, target: { sets: 3, reps: 5, weight: 100 }, sets, ...extra })
const set = (w, r, rir, extra = {}) => ({ w, r, done: true, ...(rir == null ? {} : { rir }), ...extra })
const read = (d, weight, reps, rir) => ({ d, weight, reps, rir })

describe('effortAtLoad (R1): one session read at its working load', () => {
  it('averages the rated sets at the heaviest load, with the best reps there', () => {
    expect(effortAtLoad(entry([set(100, 5, 3), set(100, 5, 2), set(100, 5, 1)]))).toEqual({ weight: 100, reps: 5, rir: 2 })
  })

  it('reads RPE and a failure set on the same RIR scale', () => {
    expect(effortAtLoad(entry([set(100, 5, null, { rpe: 9 }), set(100, 5, null, { rpe: 10 })]))).toEqual({ weight: 100, reps: 5, rir: 0.5 })
    expect(effortAtLoad(entry([set(100, 5, null, { failure: true })])).rir).toBe(0)
  })

  it('leaves out warm-ups, missed attempts and lighter sets', () => {
    const e = entry([
      set(60, 5, 5, { phase: 'warmup' }),
      set(110, 0, 0),             // a missed attempt at a heavier weight is not the working load
      set(100, 5, 2),
      set(80, 10, 4),             // a back-off set is not the working load either
    ])
    expect(effortAtLoad(e)).toEqual({ weight: 100, reps: 5, rir: 2 })
  })

  it('is null when nothing at the working load was rated: an unrated set is never guessed', () => {
    expect(effortAtLoad(entry([set(100, 5), set(100, 5)]))).toBeNull()
    expect(effortAtLoad(entry([set(100, 5), set(90, 5, 1)]))).toBeNull()
  })

  it('is null for undone sets, holds and an empty entry', () => {
    expect(effortAtLoad(entry([{ w: 100, r: 5, rir: 1, done: false }]))).toBeNull()
    expect(effortAtLoad({ id: BENCH, target: { sets: 3, sec: 30 }, sets: [{ sec: 30, done: true, rir: 1 }] })).toBeNull()
    expect(effortAtLoad(entry([]))).toBeNull()
    expect(effortAtLoad(null)).toBeNull()
  })
})

describe('risingEffort (R1): the rule', () => {
  it('needs three sessions in a row, RIR down by 2 or more overall, ending at 1 or less', () => {
    expect([CREEP_SESSIONS, CREEP_DROP, CREEP_END]).toEqual([3, 2, 1])
    const hit = risingEffort([read('2026-11-01', 100, 5, 3), read('2026-11-04', 100, 5, 2), read('2026-11-07', 100, 5, 0)])
    expect(hit).toEqual({ weight: 100, reps: 5, rirs: [3, 2, 0], since: '2026-11-01', last: '2026-11-07' })
  })

  it('reads only the last three sessions', () => {
    const older = [read('2026-10-20', 90, 5, 4), read('2026-10-25', 95, 5, 4)]
    expect(risingEffort([...older, read('2026-11-01', 100, 5, 3), read('2026-11-04', 100, 5, 2), read('2026-11-07', 100, 5, 1)]).rirs).toEqual([3, 2, 1])
    expect(risingEffort([read('2026-11-04', 100, 5, 2), read('2026-11-07', 100, 5, 0)])).toBeNull()
  })

  it('a flat step still counts when the overall drop is 2 or more', () => {
    expect(risingEffort([read('a', 100, 5, 2), read('b', 100, 5, 2), read('c', 100, 5, 0)]).rirs).toEqual([2, 2, 0])
  })

  it('is not rising when the drop is too small, it ends with reps in reserve, or it eases on the way', () => {
    expect(risingEffort([read('a', 100, 5, 2), read('b', 100, 5, 1.5), read('c', 100, 5, 1)])).toBeNull()
    expect(risingEffort([read('a', 100, 5, 5), read('b', 100, 5, 4), read('c', 100, 5, 2)])).toBeNull()
    expect(risingEffort([read('a', 100, 5, 3), read('b', 100, 5, 4), read('c', 100, 5, 0)])).toBeNull()
  })

  it('more weight or more reps explains the effort: not creep', () => {
    expect(risingEffort([read('a', 100, 5, 3), read('b', 102.5, 5, 2), read('c', 102.5, 5, 0)])).toBeNull()
    expect(risingEffort([read('a', 100, 5, 3), read('b', 100, 6, 2), read('c', 100, 6, 0)])).toBeNull()
  })

  it('the same or less weight and reps still counts', () => {
    expect(risingEffort([read('a', 100, 5, 3), read('b', 97.5, 5, 2), read('c', 97.5, 4, 0)])).toEqual({ weight: 97.5, reps: 4, rirs: [3, 2, 0], since: 'a', last: 'c' })
    // A converted weight stored to four places is still the same weight.
    expect(risingEffort([read('a', 20.4117, 5, 3), read('b', 20.41, 5, 2), read('c', 20.4117, 5, 1)])).not.toBeNull()
  })

  it('an unrated session in the run gives no signal', () => {
    expect(risingEffort([read('a', 100, 5, 3), null, read('c', 100, 5, 0)])).toBeNull()
    expect(risingEffort([])).toBeNull()
    expect(risingEffort(null)).toBeNull()
  })
})

describe('effortReadsOf (R1): the sessions of one lift, oldest first', () => {
  const w = (d, en, extra = {}) => ({ d, routineIds: ['r1'], entries: [en], ...extra })
  it('one read per counted session, null for an unrated one, in the routine given', () => {
    const S = { workouts: [
      w('2026-11-01', entry([set(100, 5, 3)])),
      w('2026-11-02', entry([set(100, 5)])),
      w('2026-11-03', entry([set(100, 5, 1)]), { routineIds: ['r2'] }),
      w('2026-11-04', entry([set(100, 5, 1)]), { excludeFromProgression: true }),
      w('2026-11-05', entry([set(100, 5, 1)], { block: 'cooldown' })),
      w('2026-11-06', entry([{ w: 100, r: 5, rir: 1, phase: 'warmup', done: true }])),
      w('2026-11-07', { id: '0043', sets: [set(140, 5, 1)] }),
    ] }
    expect(effortReadsOf(S, BENCH, 'r1')).toEqual([{ d: '2026-11-01', weight: 100, reps: 5, rir: 3 }, null])
    expect(effortReadsOf(S, BENCH, null).map(r => r && r.d)).toEqual(['2026-11-01', null, '2026-11-03'])
  })
  it('skips an assisted exercise, where less weight is more work', () => {
    const S = { workouts: [w('2026-11-01', { id: ASSISTED_DIP, sets: [set(20, 8, 1)] })] }
    expect(effortReadsOf(S, ASSISTED_DIP, null)).toEqual([])
  })
})
