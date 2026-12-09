import { describe, expect, it } from 'vitest'
import {
  readGear, gearOf, withGear, newGearId, gearIdOf, gearChoices, defaultGearFor, withDefaultGear,
  GEAR_NAME_MAX, GEAR_KM_MAX,
} from './gear.js'
import { readActivity, withActivity, activitiesOf, mergeImportedActivities, mergeHealthActivities } from './activities.js'
import { mergeStates, stampChange, STAMPED_MAPS } from './sync-merge.js'
import { STAMPED_MAPS as API_STAMPED_MAPS } from '../../../api/sync-stamps.js'
import { convertStateUnit } from './units.js'

// R13: shoes and kit (S.gear, a stamped map), each with the distance already on it, an expected
// life and a default sport, linked from an activity or a workout by its id.

describe('one piece of gear as stored', () => {
  it('reads a clean entry: name, kind, the km already on it, the expected life, since when, a default sport, retired', () => {
    expect(readGear({ name: '  Pegasus 41 ', kind: 'shoes', startKm: 120.12345, lifeKm: 700, from: '2026-10-01', sport: 'run', _ts: 5 }))
      .toEqual({ name: 'Pegasus 41', kind: 'shoes', startKm: 120.123, lifeKm: 700, from: '2026-10-01', sport: 'run' })
    expect(readGear({ name: 'Old trail shoes', kind: 'shoes', retired: true })).toEqual({ name: 'Old trail shoes', kind: 'shoes', retired: true })
  })
  it('makes do with what a broken or older entry holds, and drops what is no gear', () => {
    expect(readGear({ name: 'Wetsuit', kind: 'diving' })).toEqual({ name: 'Wetsuit', kind: 'other' })
    expect(readGear({ name: 'Bike', kind: 'bike', startKm: -3, lifeKm: GEAR_KM_MAX, from: '2026-02-30', sport: 'Run!', retired: 'yes' }))
      .toEqual({ name: 'Bike', kind: 'bike' })
    expect(readGear({ name: 'x'.repeat(GEAR_NAME_MAX + 10), kind: 'shoes' }).name).toHaveLength(GEAR_NAME_MAX)
    for (const bad of [null, undefined, 'shoes', [], { _ts: 9 }, { name: '   ', kind: 'shoes' }, { kind: 'shoes' }]) expect(readGear(bad)).toBe(null)
  })
  it('a link is a plain id, nothing else', () => {
    expect(gearIdOf('g0abc')).toBe('g0abc')
    for (const bad of [null, '', 7, {}, 'has space', 'x'.repeat(41), '__proto__', 'constructor']) expect(gearIdOf(bad)).toBe(null)
  })
})

describe('the list', () => {
  const S = { gear: {
    a: { name: 'Pegasus', kind: 'shoes', _ts: 1 },
    b: { name: 'Old trail shoes', kind: 'shoes', retired: true, _ts: 1 },
    c: { name: 'Road bike', kind: 'bike', _ts: 1 },
    gone: { _ts: 9 },
  } }
  it('in use first, then retired; newest first within each, a removed one left out', () => {
    expect(gearOf(S).map(g => g.id)).toEqual(['c', 'a', 'b'])
    expect(gearOf({})).toEqual([])
    expect(gearOf({ gear: [] })).toEqual([])
  })
  it('offers what is in use for a new link, and keeps a retired one that is already linked', () => {
    expect(gearChoices(S).map(g => g.id)).toEqual(['c', 'a'])
    expect(gearChoices(S, 'b').map(g => g.id)).toEqual(['c', 'a', 'b'])
    expect(gearChoices(S, 'gone').map(g => g.id)).toEqual(['c', 'a'])
  })
})

describe('adding, changing and removing', () => {
  it('stamps the entry; a removal is a stamped empty entry', () => {
    let m = withGear({}, 'g1', { name: 'Pegasus', kind: 'shoes', lifeKm: 700 }, 10)
    expect(m.g1).toEqual({ name: 'Pegasus', kind: 'shoes', lifeKm: 700, _ts: 10 })
    m = withGear(m, 'g1', null, 20)
    expect(m.g1).toEqual({ _ts: 20 })
    expect(gearOf({ gear: m })).toEqual([])
  })
  it('one default per sport: a new default takes it from the gear that had it, stamped so it syncs', () => {
    let m = withGear({}, 'old', { name: 'Old', kind: 'shoes', sport: 'run' }, 10)
    m = withGear(m, 'bike', { name: 'Bike', kind: 'bike', sport: 'ride' }, 10)
    m = withGear(m, 'new', { name: 'New', kind: 'shoes', sport: 'run' }, 30)
    expect(m.old).toEqual({ name: 'Old', kind: 'shoes', _ts: 30 })
    expect(m.bike._ts).toBe(10)
    expect(m.new.sport).toBe('run')
  })
  it('ids are unique and in the order they were made', () => {
    const a = newGearId(1000), b = newGearId(1000), c = newGearId(2000)
    expect(a).not.toBe(b)
    expect(gearIdOf(a)).toBe(a)
    expect(c > a).toBe(true)
  })
})

describe('the default for a new activity', () => {
  const S = { gear: {
    road: { name: 'Road shoes', kind: 'shoes', sport: 'run', from: '2026-10-01', _ts: 5 },
    spare: { name: 'Spare', kind: 'shoes', sport: 'run', _ts: 3 },
    worn: { name: 'Worn out', kind: 'shoes', sport: 'ride', retired: true, _ts: 9 },
  } }
  it('is the gear in use for that sport, the one set last when two devices each picked one', () => {
    expect(defaultGearFor(S, 'run', '2026-11-02')).toBe('road')
    expect(defaultGearFor(S, 'swim', '2026-11-02')).toBe(null)
    expect(defaultGearFor({}, 'run', '2026-11-02')).toBe(null)
  })
  it('never a retired one, and never for a session from before the gear was in use (an import of old runs)', () => {
    expect(defaultGearFor(S, 'ride', '2026-11-02')).toBe(null)
    expect(defaultGearFor(S, 'run', '2026-09-30')).toBe('spare')
  })
  it('fills in only an activity that names none', () => {
    const run = { d: '2026-11-02', sport: 'run', min: 40 }
    expect(withDefaultGear(S, run)).toEqual({ ...run, gear: 'road' })
    expect(withDefaultGear(S, { ...run, gear: 'spare' }).gear).toBe('spare')
    expect(withDefaultGear({}, run)).toBe(run)
  })
})

describe('the link on an activity', () => {
  it('travels with the activity and survives an edit; an activity without one is what it was', () => {
    expect(readActivity({ d: '2026-11-02', sport: 'run', min: 42, gear: 'g1' })).toEqual({ d: '2026-11-02', sport: 'run', min: 42, gear: 'g1', src: 'manual' })
    expect(readActivity({ d: '2026-11-02', sport: 'run', min: 42 })).toEqual({ d: '2026-11-02', sport: 'run', min: 42, src: 'manual' })
    expect(readActivity({ d: '2026-11-02', sport: 'run', min: 42, gear: { id: 'x' } })).not.toHaveProperty('gear')
    const m = withActivity({}, 'a1', { d: '2026-11-02', sport: 'run', min: 42, km: 8, gear: 'g1' }, 10)
    expect(activitiesOf({ activities: m })[0].gear).toBe('g1')
  })
  it('an import links each new session to the sport\'s default gear, from the day it was in use', () => {
    const S = { gear: { road: { name: 'Road shoes', kind: 'shoes', sport: 'run', from: '2026-10-01', _ts: 1 } }, activities: {} }
    mergeImportedActivities(S, [
      { id: 'i1', d: '2026-11-02', sport: 'run', min: 40, km: 8, src: 'import' },
      { id: 'i2', d: '2026-09-02', sport: 'run', min: 40, km: 8, src: 'import' },
      { id: 'i3', d: '2026-11-03', sport: 'ride', min: 60, km: 30, src: 'import' },
    ], 99)
    expect(S.activities.i1.gear).toBe('road')
    expect(S.activities.i2).not.toHaveProperty('gear')
    expect(S.activities.i3).not.toHaveProperty('gear')
    const H = { gear: S.gear, activities: {}, workouts: [] }
    const start = new Date('2026-11-04T07:00:00').getTime()
    mergeHealthActivities(H, [{ id: 'h1', sport: 'run', start, end: start + 30 * 60e3, km: 5 }], { src: 'hc', now: start + 3600e3 })
    expect(Object.values(H.activities)[0].gear).toBe('road')
  })
  it('a profile without gear imports exactly as before', () => {
    const S = { activities: {} }
    mergeImportedActivities(S, [{ id: 'i1', d: '2026-11-02', sport: 'run', min: 40, km: 8, src: 'import' }], 99)
    expect(S.activities.i1).toEqual({ d: '2026-11-02', sport: 'run', min: 40, km: 8, src: 'import', _ts: 99 })
  })
})

describe('gear in sync and on a unit switch', () => {
  const clone = o => JSON.parse(JSON.stringify(o))
  const edit = (S, fn, wall) => { const next = clone(S); fn(next); next._ts = stampChange(S, next, wall); return next }
  const base = { _ts: 1000, unit: 'kg', workouts: [], routines: [] }

  it('is a stamped map on both sides', () => {
    expect(STAMPED_MAPS).toContain('gear')
    expect(API_STAMPED_MAPS).toEqual(STAMPED_MAPS)
  })
  it('keeps the gear two devices added, and a removal wins over an older copy that still had it', () => {
    const phone = edit(base, s => { s.gear = withGear(s.gear, 'p', { name: 'Pegasus', kind: 'shoes' }, 3000) }, 3000)
    const desk = edit(base, s => { s.gear = withGear(s.gear, 'd', { name: 'Road bike', kind: 'bike' }, 5000) }, 5000)
    for (const [a, b] of [[phone, desk], [desk, phone]]) expect(gearOf(mergeStates(a, b)).map(g => g.id).sort()).toEqual(['d', 'p'])
    const both = mergeStates(phone, desk)
    const removed = edit(both, s => { s.gear = withGear(s.gear, 'p', null, 9000) }, 9000)
    for (const [a, b] of [[removed, phone], [phone, removed]]) expect(gearOf(mergeStates(a, b)).map(g => g.id)).toEqual(['d'])
  })
  it('retiring on one device wins over the copy it was retired from, in either order', () => {
    const prev = { ...clone(base), gear: withGear({}, 'p', { name: 'Pegasus', kind: 'shoes', lifeKm: 700 }, 2000) }
    const retired = edit(prev, s => { s.gear = withGear(s.gear, 'p', { ...s.gear.p, retired: true }, 6000) }, 7000)
    for (const [a, b] of [[prev, retired], [retired, prev]]) expect(gearOf(mergeStates(a, b))[0].retired).toBe(true)
  })
  it('a kg to lb switch leaves it alone: distances are stored in km', () => {
    const S = { ...clone(base), gear: withGear({}, 'p', { name: 'Pegasus', kind: 'shoes', startKm: 50, lifeKm: 700 }, 1) }
    expect(convertStateUnit(S, 'lb').gear).toEqual(S.gear)
  })
})
