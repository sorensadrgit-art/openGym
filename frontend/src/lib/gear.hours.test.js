import { describe, expect, it } from 'vitest'
import { readGear, gearOf, withGear, GEAR_NAME_MAX, GEAR_KM_MAX, GEAR_MIN_MAX } from './gear.js'
import { gearTotals, gearSummary } from './gear-totals.js'

// B08: a gear lifespan in hours beside the km life. The minutes are stored (startMin, lifeMin),
// the person sees hours. Additive: an old reader drops the fields and nothing else moves.

describe('the hours life as stored', () => {
  it('reads the minutes beside the km fields', () => {
    expect(readGear({ name: 'Treadmill belt', kind: 'other', startKm: 100, lifeKm: 700, startMin: 600, lifeMin: 6000, from: '2026-10-01', _ts: 5 }))
      .toEqual({ name: 'Treadmill belt', kind: 'other', startKm: 100, lifeKm: 700, startMin: 600, lifeMin: 6000, from: '2026-10-01' })
  })
  it('keeps whole minutes and drops what is not a number of minutes', () => {
    expect(readGear({ name: 'Bike', kind: 'bike', startMin: 90.6, lifeMin: -5 })).toEqual({ name: 'Bike', kind: 'bike', startMin: 91 })
    expect(readGear({ name: 'Bike', kind: 'bike', lifeMin: GEAR_MIN_MAX })).toEqual({ name: 'Bike', kind: 'bike' })
    expect(readGear({ name: 'Bike', kind: 'bike', startMin: 'x', lifeMin: null })).toEqual({ name: 'Bike', kind: 'bike' })
  })
  it('round trips through the map: what is saved is what is read back', () => {
    const m = withGear({}, 'g1', { name: 'Bike', kind: 'bike', startMin: 120, lifeMin: 6000 }, 10)
    expect(m.g1).toEqual({ name: 'Bike', kind: 'bike', startMin: 120, lifeMin: 6000, _ts: 10 })
    expect(gearOf({ gear: m })[0]).toMatchObject({ startMin: 120, lifeMin: 6000 })
  })
  it('a piece with only an hours life, only a km life, or both, reads as it was written', () => {
    expect(readGear({ name: 'Bike', kind: 'bike', lifeMin: 6000 })).toEqual({ name: 'Bike', kind: 'bike', lifeMin: 6000 })
    expect(readGear({ name: 'Bike', kind: 'bike', lifeKm: 700 })).toEqual({ name: 'Bike', kind: 'bike', lifeKm: 700 })
    expect(readGear({ name: 'Bike', kind: 'bike', lifeKm: 700, lifeMin: 6000 })).toEqual({ name: 'Bike', kind: 'bike', lifeKm: 700, lifeMin: 6000 })
  })
})

describe('an old reader, and the totals', () => {
  // The reader as it was before this item (frontend/src/lib/gear.js at e00607a7): it keeps the
  // fields it knows and drops the ones it does not, which is how an app from before sees new data.
  const readGearBefore = e => {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null
    const name = typeof e.name === 'string' ? e.name.trim().slice(0, GEAR_NAME_MAX).trim() : ''
    if (!name) return null
    const km = v => { const n = Number(v); return n > 0 && n < GEAR_KM_MAX ? Math.round(n * 1000) / 1000 : 0 }
    const startKm = km(e.startKm), lifeKm = km(e.lifeKm)
    const sport = typeof e.sport === 'string' && /^[a-z]{2,16}$/.test(e.sport) ? e.sport : null
    return {
      name, kind: ['shoes', 'bike', 'other'].includes(e.kind) ? e.kind : 'other',
      ...(startKm ? { startKm } : {}),
      ...(lifeKm ? { lifeKm } : {}),
      ...(e.from ? { from: e.from } : {}),
      ...(sport ? { sport } : {}),
      ...(e.retired === true ? { retired: true } : {}),
    }
  }
  const stored = { name: 'Treadmill belt', kind: 'other', startKm: 100, lifeKm: 700, startMin: 600, lifeMin: 6000, from: '2026-10-01', _ts: 5 }

  it('drops the minutes and keeps everything else it knows', () => {
    expect(readGearBefore(stored)).toEqual({ name: 'Treadmill belt', kind: 'other', startKm: 100, lifeKm: 700, from: '2026-10-01' })
    expect(readGearBefore(stored)).not.toHaveProperty('lifeMin')
    expect(readGearBefore(stored)).not.toHaveProperty('startMin')
  })
  it('the new reader keeps what the old one read, and adds the minutes', () => {
    const old = readGearBefore(stored), now = readGear(stored)
    expect({ ...now, startMin: undefined, lifeMin: undefined }).toEqual({ ...old, startMin: undefined, lifeMin: undefined })
    expect(now.lifeMin).toBe(6000)
  })
  it('the totals of a piece without the new fields are the numbers they always were', () => {
    const S = {
      gear: { road: { name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, _ts: 1 } },
      activities: { a: { d: '2026-11-02', sport: 'run', min: 50, km: 12, gear: 'road', src: 'import', _ts: 1 } },
      workouts: [],
    }
    expect(gearTotals(S)).toEqual({ road: { km: 12, min: 50, n: 1 } })
    expect(gearSummary(S)).toEqual([{ id: 'road', name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, km: 112, min: 50, n: 1 }])
  })
  it('the minutes it came with count towards the time, as the distance it came with does', () => {
    const S = {
      gear: { road: { name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, startMin: 600, lifeMin: 6000, _ts: 1 } },
      activities: { a: { d: '2026-11-02', sport: 'run', min: 50, km: 12, gear: 'road', src: 'import', _ts: 1 } },
      workouts: [],
    }
    expect(gearTotals(S)).toEqual({ road: { km: 12, min: 50, n: 1 } })
    expect(gearSummary(S)).toEqual([{ id: 'road', name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, startMin: 600, lifeMin: 6000, km: 112, min: 650, n: 1 }])
  })
})
