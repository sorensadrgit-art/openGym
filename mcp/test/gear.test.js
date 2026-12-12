// Shoes and kit (R13, frontend/src/lib/gear.js and gear-totals.js): list_gear reads the same sums
// the app shows, in km, with the expected life the user set and no verdict.
import { beforeEach, describe, expect, test } from 'vitest'
import { _seedStateForTests } from '../src/state.js'
import { TOOLS } from '../src/tools.js'
import { toolAllowed } from '../src/server.js'

const byName = Object.fromEntries(TOOLS.map(t => [t.name, t.handler]))
const call = (name, params = {}) => byName[name](params)

const state = () => ({
  unit: 'lb',
  routines: [],
  gear: {
    road: { name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, from: '2026-10-01', sport: 'run', _ts: 1 },
    old: { name: 'Old trail shoes', kind: 'shoes', retired: true, _ts: 1 },
    gone: { _ts: 3 },
  },
  activities: {
    a: { d: '2026-11-02', sport: 'run', min: 50, km: 12, gear: 'road', src: 'import', _ts: 1 },
    b: { d: '2026-09-02', sport: 'run', min: 70, km: 20, gear: 'old', src: 'import', _ts: 1 },
    c: { _ts: 4 },
  },
  workouts: [{ id: 'w1', d: '2026-11-03', start: 1, end: 1 + 30 * 60000, gear: 'road', entries: [{ id: '0685', sets: [{ min: 30, km: 5, done: true }] }] }],
})

describe('list_gear (R13)', () => {
  beforeEach(() => _seedStateForTests(state()))

  test('each piece with its distance (km), time, sessions and the user\'s own expected life; retired ones too', () => {
    const r = call('list_gear')
    expect(r.distance_unit).toBe('km')
    expect(r.profile_distance_unit).toBe('mi')
    expect(r.gear).toEqual([
      { id: 'road', name: 'Road shoes', kind: 'shoes', distance_km: 117, time_min: 80, sessions: 2, starting_km: 100, starting_min: 0, expected_life_km: 700, expected_life_min: null, in_use_since: '2026-10-01', default_for: 'run', retired: false },
      { id: 'old', name: 'Old trail shoes', kind: 'shoes', distance_km: 20, time_min: 70, sessions: 1, starting_km: 0, starting_min: 0, expected_life_km: null, expected_life_min: null, in_use_since: null, default_for: null, retired: true },
    ])
  })
  test('leaves retired gear out when asked', () => {
    expect(call('list_gear', { include_retired: false }).gear.map(g => g.id)).toEqual(['road'])
  })
  test('a profile without gear has an empty list, and no profile an error', () => {
    _seedStateForTests({ unit: 'kg', workouts: [] })
    expect(call('list_gear')).toEqual({ distance_unit: 'km', profile_distance_unit: 'km', gear: [] })
    _seedStateForTests(null)
    expect(call('list_gear')).toHaveProperty('error')
  })
  test('a scoped token reaches it with the workout history, not with plans alone', () => {
    expect(toolAllowed('list_gear', { workouts: 'view' })).toBe(true)
    expect(toolAllowed('list_gear', { plans: 'apply', bodyweight: 'apply' })).toBe(false)
  })
})
