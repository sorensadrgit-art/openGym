// @vitest-environment happy-dom

/* Dumbbell records an older version got wrong are put right once per profile (lib/workout-date.js
   recalcBellRecords). It is not an edit: whatever another device did meanwhile must still win. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/api.js', () => ({ api: vi.fn(), setRemoteAuth: vi.fn() }))
vi.mock('./useUI.js', () => ({ useUI: { getState: () => ({ toast: vi.fn() }) } }))

import { DEF, useStore } from './useStore.js'
import { mergeStates } from '../lib/sync-merge.js'

const clone = v => JSON.parse(JSON.stringify(v))
const DB = '0289'
const T = Date.parse('2026-03-01T18:00:00')
const session = (id, day, kg, dbLoad, prs, extra = {}) => ({
  id, d: `2026-03-0${day}`, start: T + day * 86400000, end: T + day * 86400000 + 3600000, prs, ...extra,
  entries: [{ id: DB, sets: [{ w: kg, r: 8, done: true }], target: { mode: 'reps', dbLoad } }],
})
const history = () => [session('a', 1, 25, 'each', []), session('b', 2, 40, 'total', [DB])]
const prs = S => Object.fromEntries(S.workouts.map(w => [w.id, w.prs]))

beforeEach(() => { localStorage.clear(); useStore.setState({ S: { ...clone(DEF), _ts: 100, workouts: history() }, user: null, ready: true }) })
afterEach(() => { localStorage.clear(); useStore.setState({ S: clone(DEF), user: null, ready: false }) })

describe('correctRecords', () => {
  it('corrects the saved records once, and saves them', () => {
    expect(useStore.getState().correctRecords()).toBe(true)
    const S = useStore.getState().S
    expect(prs(S)).toEqual({ a: [DB], b: [] })
    expect(prs(JSON.parse(localStorage.getItem('gym_state_v1')))).toEqual({ a: [DB], b: [] })
    expect(S.workouts.every(w => w._ts == null)).toBe(true)
    expect(S._ts, 'not a newer copy').toBe(100)
    expect(S.bellRecords).toBe(1)
    expect(useStore.getState().correctRecords()).toBe(false)
    expect(useStore.getState().S).toBe(S)
  })

  it('is not asked again: a badge that is missing later is missing on purpose', () => {
    useStore.getState().correctRecords()
    useStore.setState(s => ({ S: { ...s.S, workouts: s.S.workouts.map(w => ({ ...w, prs: [] })) } }))
    expect(useStore.getState().correctRecords()).toBe(false)
    expect(prs(useStore.getState().S)).toEqual({ a: [], b: [] })
  })

  it('an offline device does not bring back a record another device took away', () => {
    // Both hold squat session x with a badge; the other device then files a heavier, earlier squat,
    // which takes x's badge without a stamp on x (rebuildPrHistory).
    const squat = (id, day, kg, p) => ({ ...session(id, day, kg, undefined, p), entries: [{ id: '0043', sets: [{ w: kg, r: 5, done: true }] }] })
    const x = squat('x', 5, 100, ['0043'])
    useStore.setState(s => ({ S: { ...s.S, workouts: [...s.S.workouts, x] } }))
    const there = { ...clone(useStore.getState().S), _ts: 200 }
    there.workouts = [...there.workouts.filter(w => w.id !== 'x'), squat('y', 4, 120, ['0043']), { ...x, prs: [] }]
    useStore.getState().correctRecords()
    expect(prs(mergeStates(clone(useStore.getState().S), there)).x).toEqual([])
  })

  it('is asked again after a merge that kept badges from a copy not put right yet', () => {
    const there = { ...clone(useStore.getState().S), _ts: 200 }      // newer, from a version without this
    useStore.getState().correctRecords()
    const here = clone(useStore.getState().S)
    for (const merged of [mergeStates(here, there), mergeStates(there, here)]) {
      expect(merged.bellRecords).toBeUndefined()
      useStore.setState({ S: merged })
      expect(useStore.getState().correctRecords()).toBe(true)
      expect(prs(useStore.getState().S)).toEqual({ a: [DB], b: [] })
    }
    // Two copies that are both right stay marked.
    expect(mergeStates(here, { ...clone(here), _ts: 200 }).bellRecords).toBe(1)
  })

  it('passes over an exercise left out of statistics and records', () => {
    useStore.setState(s => ({ S: { ...s.S, exStatsOff: { [DB]: { off: true, _ts: 5 } } } }))
    expect(useStore.getState().correctRecords()).toBe(false)
  })

  it('does not undo a set another device corrected, whichever way the two copies meet', () => {
    const before = clone(useStore.getState().S)
    useStore.getState().correctRecords()
    const here = clone(useStore.getState().S)
    // The other device corrected the reps before this one started, and syncs later.
    const there = { ...before, _ts: 200, workouts: before.workouts.map(w => (w.id === 'b' ? { ...w, _ts: 200, entries: [{ ...w.entries[0], sets: [{ w: 40, r: 12, done: true }] }] } : w)) }
    for (const merged of [mergeStates(here, there), mergeStates(there, here)]) {
      expect(merged.workouts.find(w => w.id === 'b').entries[0].sets[0].r).toBe(12)
    }
  })
})
