import { describe, expect, it } from 'vitest'
import { gearTotals, gearSummary, workoutGear } from './gear-totals.js'

// R13: how far and how long each piece of gear has gone, from the activities and workouts linked
// to it, plus the distance it had on it when it was added.
const at = (d, h = 7) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime()
const wo = (id, d, entries, mins = 60, gear) => ({ id, d, start: at(d), end: at(d) + mins * 60000, entries, ...(gear ? { gear } : {}) })
const done = o => ({ ...o, done: true })

const S0 = () => ({
  unit: 'kg',
  gear: {
    road: { name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, _ts: 1 },
    trail: { name: 'Trail shoes', kind: 'shoes', retired: true, _ts: 1 },
    bike: { name: 'Road bike', kind: 'bike', _ts: 1 },
    gone: { _ts: 2 },
  },
  activities: {
    r1: { d: '2026-11-01', sport: 'run', min: 42, km: 8.1, gear: 'road', src: 'import', _ts: 1 },
    r2: { d: '2026-11-03', sport: 'run', min: 50, km: 10.25, gear: 'road', src: 'import', _ts: 1 },
    t1: { d: '2026-10-03', sport: 'run', min: 90, km: 15, gear: 'trail', src: 'manual', _ts: 1 },
    b1: { d: '2026-11-02', sport: 'ride', min: 120, km: 60, gear: 'bike', src: 'import', _ts: 1 },
    // Removed: a stamped empty entry, so it is no session and counts nothing.
    r3: { _ts: 5 },
    // Not linked, and linked to gear that was removed since.
    r4: { d: '2026-11-04', sport: 'run', min: 30, km: 5, src: 'import', _ts: 1 },
    r5: { d: '2026-11-05', sport: 'run', min: 30, km: 5, gear: 'gone', src: 'import', _ts: 1 },
  },
  workouts: [
    // A treadmill run in the road shoes: the cardio distance, the length of the session.
    wo('w1', '2026-11-06', [{ id: '0685', sets: [done({ min: 25, km: 4 }), { min: 10, km: 2, done: false }] }], 35, 'road'),
    // A lift in them: time but no distance.
    wo('w2', '2026-11-07', [{ id: '0025', sets: [done({ w: 100, r: 5 })] }], 50, 'road'),
    // A timer left running all night adds no time; its distance still counts.
    wo('w3', '2026-11-08', [{ id: '0685', sets: [done({ min: 20, km: 3 })] }], 600, 'road'),
    // Not linked.
    wo('w4', '2026-11-09', [{ id: '0685', sets: [done({ min: 20, km: 3 })] }], 30),
  ],
})

describe('the sums', () => {
  it('adds up distance and time per gear from what is linked to it, removed sessions left out', () => {
    const T = gearTotals(S0())
    expect(T.road).toEqual({ km: 25.35, min: 42 + 50 + 35 + 50, n: 5 })
    expect(T.trail).toEqual({ km: 15, min: 90, n: 1 })
    expect(T.bike).toEqual({ km: 60, min: 120, n: 1 })
    expect(T.gone).toEqual({ km: 5, min: 30, n: 1 })
  })
  it('the list adds the distance already on it; retired gear keeps its totals', () => {
    const rows = gearSummary(S0())
    expect(rows.map(g => [g.id, g.km, g.min])).toEqual([['road', 125.35, 177], ['bike', 60, 120], ['trail', 15, 90]])
    expect(rows.find(g => g.id === 'road')).toMatchObject({ name: 'Road shoes', lifeKm: 700, startKm: 100 })
    expect(rows.find(g => g.id === 'trail').retired).toBe(true)
  })
  it('gear with nothing linked yet shows what it came with', () => {
    expect(gearSummary({ gear: { g: { name: 'New', kind: 'shoes', startKm: 12.5, _ts: 1 } } })).toEqual([
      { id: 'g', name: 'New', kind: 'shoes', startKm: 12.5, km: 12.5, min: 0, n: 0 },
    ])
  })
  it('a profile without gear, or from before it, has nothing to sum', () => {
    expect(gearTotals({})).toEqual({})
    expect(gearSummary({})).toEqual([])
    expect(gearSummary({ workouts: [wo('w', '2026-11-01', [], 30)], activities: { a: { d: '2026-11-01', sport: 'run', min: 30, _ts: 1 } } })).toEqual([])
  })
  it('a workout\'s link is a plain id', () => {
    expect(workoutGear({ gear: 'road' })).toBe('road')
    expect(workoutGear({ gear: 5 })).toBe(null)
    expect(workoutGear({})).toBe(null)
    expect(workoutGear(null)).toBe(null)
  })
})
