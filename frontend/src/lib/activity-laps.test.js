// R12: the laps of an imported run or ride as the activity sheet's table (lib/activity-laps.js).
import { describe, it, expect } from 'vitest'
import { lapTable } from './activity-laps.js'

const run = laps => ({ sport: 'run', laps })
const LAPS = [{ o: 0, s: 300, m: 1000, hr: 150 }, { o: 300, s: 290, m: 1000, hr: 156, up: 8 }, { o: 590, s: 120, m: 400 }]

describe('lapTable', () => {
  it('a run: each lap\'s time, distance and pace per km, and its heart rate', () => {
    expect(lapTable(run(LAPS), { unit: 'kg' })).toEqual({
      rate: 'pace', hasHr: true, rows: [
        { n: 1, time: '5:00', dist: '1 km', rate: '5:00 /km', hr: 150 },
        { n: 2, time: '4:50', dist: '1 km', rate: '4:50 /km', hr: 156 },
        { n: 3, time: '2:00', dist: '0.4 km', rate: '5:00 /km', hr: null },
      ],
    })
  })

  it('follows the profile\'s distance unit: miles with pounds, or with mph chosen', () => {
    const rows = lapTable(run(LAPS), { unit: 'lb' }).rows
    expect(rows.map(r => [r.dist, r.rate])).toEqual([['0.62 mi', '8:03 /mi'], ['0.62 mi', '7:47 /mi'], ['0.25 mi', '8:03 /mi']])
    expect(lapTable(run(LAPS), { unit: 'kg', speedUnit: 'mph' }).rows[0].rate).toBe('8:03 /mi')
    expect(lapTable(run(LAPS), { unit: 'lb', speedUnit: 'kmh' }).rows[0].rate).toBe('5:00 /km')
  })

  it('a ride shows speed, the way a cyclist reads a lap', () => {
    const ride = { sport: 'ride', laps: [{ o: 0, s: 120, m: 1000 }, { o: 120, s: 600, m: 4000 }] }
    expect(lapTable(ride, { unit: 'kg' })).toMatchObject({ rate: 'speed', hasHr: false })
    expect(lapTable(ride, { unit: 'kg' }).rows.map(r => r.rate)).toEqual(['30 km/h', '24 km/h'])
    expect(lapTable(ride, { unit: 'lb' }).rows.map(r => r.rate)).toEqual(['18.6 mph', '14.9 mph'])
  })

  it('a lap with no distance has no pace; a long lap reads in minutes', () => {
    const t = lapTable(run([{ o: 0, s: 3725 }, { o: 3725, s: 60, m: 200 }]), { unit: 'kg' })
    expect(t.rows[0]).toEqual({ n: 1, time: '62:05', dist: '', rate: '', hr: null })
    expect(t.hasHr).toBe(false)
  })

  it('no table for fewer than two laps, or none', () => {
    expect(lapTable(run([LAPS[0]]), { unit: 'kg' })).toBe(null)
    expect(lapTable({ sport: 'run' }, { unit: 'kg' })).toBe(null)
    expect(lapTable(null, { unit: 'kg' })).toBe(null)
  })
})
