// B08: list_gear gains the hours life beside the km one; the keys it already had stay as they were.
import { beforeEach, describe, expect, test } from 'vitest'
import { _seedStateForTests } from '../src/state.js'
import { TOOLS } from '../src/tools.js'

const byName = Object.fromEntries(TOOLS.map(t => [t.name, t.handler]))
const call = (name, params = {}) => byName[name](params)

const state = () => ({
  unit: 'kg',
  routines: [],
  gear: {
    road: { name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, startMin: 600, lifeMin: 6000, _ts: 1 },
    old: { name: 'Old trail shoes', kind: 'shoes', retired: true, _ts: 1 },
  },
  activities: {
    a: { d: '2026-11-02', sport: 'run', min: 50, km: 12, gear: 'road', src: 'import', _ts: 1 },
    b: { d: '2026-09-02', sport: 'run', min: 70, km: 20, gear: 'old', src: 'import', _ts: 1 },
  },
  workouts: [],
})

describe('list_gear with an hours life (B08)', () => {
  beforeEach(() => _seedStateForTests(state()))

  test('the new keys are there, and the old ones are the numbers they were', () => {
    const road = call('list_gear').gear.find(g => g.id === 'road')
    expect(road.starting_min).toBe(600)
    expect(road.expected_life_min).toBe(6000)
    expect(road.expected_life_km).toBe(700)
    expect(road.starting_km).toBe(100)
    expect(road.distance_km).toBe(112)
    expect(road.time_min).toBe(650)
    expect(road.sessions).toBe(1)
    expect(road.name).toBe('Road shoes')
    expect(road.kind).toBe('shoes')
    expect(road.in_use_since).toBe(null)
    expect(road.default_for).toBe(null)
    expect(road.retired).toBe(false)
  })
  test('a piece without an hours life reports none, and its own numbers do not move', () => {
    const old = call('list_gear').gear.find(g => g.id === 'old')
    expect(old.starting_min).toBe(0)
    expect(old.expected_life_min).toBe(null)
    expect(old.expected_life_km).toBe(null)
    expect(old.distance_km).toBe(20)
    expect(old.time_min).toBe(70)
    expect(old.sessions).toBe(1)
  })
  test('every piece carries the two new keys', () => {
    for (const g of call('list_gear').gear) {
      expect(Object.hasOwn(g, 'starting_min'), g.id).toBe(true)
      expect(Object.hasOwn(g, 'expected_life_min'), g.id).toBe(true)
    }
  })
})
