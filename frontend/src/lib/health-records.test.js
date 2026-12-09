// N23 step 1: the one record model every watch or app import goes through (lib/health-records.js),
// and the synced S.vitals map it fills.
import { describe, it, expect } from 'vitest'
import { importRecords, previewRecords, vitalsStore, moveVitals, cleanVital } from './health-records.js'
import { readActivity } from './activities.js'
import { vitalsSummary } from './vitals.js'
import { mergeStates, STAMPED_MAPS } from './sync-merge.js'
import { STAMPED_MAPS as API_STAMPED_MAPS } from '../../../api/sync-stamps.js'

const NOW = 1765200000000 // 2025-12-08
const base = (extra = {}) => ({ unit: 'kg', workouts: [], bodyweight: [], measurements: [], activities: {}, vitals: {}, exWeights: {}, customEx: [], ...extra })
const vital = (d, v) => ({ kind: 'vital', source: 'fit', d, ...v })

describe('vitals records', () => {
  it('land in S.vitals, one stamped entry per day', () => {
    const S = base()
    const res = importRecords(S, [vital('2025-12-07', { rhr: 52, hrv: 61, hrvKind: 'rmssd', sleepMin: 431, steps: 9120 })], { now: NOW })
    expect(S.vitals['2025-12-07']).toEqual({ rhr: 52, hrv: 61, hrvKind: 'rmssd', sleepMin: 431, steps: 9120, src: 'fit', _ts: NOW })
    expect(res.vitals).toBe(1)
  })

  it('drop a value outside the plausible range, keep the rest', () => {
    expect(cleanVital({ rhr: 300, steps: 5000 })).toEqual({ steps: 5000 })
    expect(cleanVital({ rhr: 0, hrv: 'x' })).toBe(null)
  })

  it('do not restamp a day the file says the same about', () => {
    const S = base()
    const rec = vital('2025-12-07', { rhr: 52 })
    importRecords(S, [rec], { now: NOW })
    const res = importRecords(S, [rec], { now: NOW + 1000 })
    expect(S.vitals['2025-12-07']._ts).toBe(NOW)
    expect(res.vitals).toBe(0)
  })

  it('a day moved to a device only is not a removed one', () => {
    const S = base({ vitals: { '2025-12-07': { _ts: NOW - 5, local: 1 } } })
    importRecords(S, [vital('2025-12-07', { rhr: 52 })], { now: NOW })
    expect(S.vitals['2025-12-07']).toMatchObject({ rhr: 52, _ts: NOW })
  })

  it('never bring back a removed day', () => {
    const S = base({ vitals: { '2025-12-07': { _ts: NOW - 5 } } })
    importRecords(S, [vital('2025-12-07', { rhr: 52 })], { now: NOW })
    expect(S.vitals['2025-12-07']).toEqual({ _ts: NOW - 5 })
  })

  it('merge another kind into the same day', () => {
    const S = base()
    importRecords(S, [vital('2025-12-07', { rhr: 52 })], { now: NOW })
    importRecords(S, [{ ...vital('2025-12-07', { steps: 8000 }), source: 'apple' }], { now: NOW + 1 })
    expect(S.vitals['2025-12-07']).toMatchObject({ rhr: 52, steps: 8000, _ts: NOW + 1 })
  })

  it('feed the Daily form card through vitalsStore', () => {
    const S = base()
    importRecords(S, [vital('2025-12-07', { rhr: 52, hrv: 61, hrvKind: 'sdnn', sleepMin: 431 })], { now: NOW })
    const store = vitalsStore(S)
    expect(store).toEqual({ days: { '2025-12-07': { rhr: 52, hrv: 61, sleepMin: 431 } }, hrvKind: 'sdnn' })
    expect(vitalsSummary(store, '2025-12-08').rhr).toMatchObject({ v: 52, d: '2025-12-07' })
    expect(vitalsStore(base())).toBe(null)
  })
})

describe('HRV of different kinds', () => {
  it('the baseline only uses readings of the kind shown', () => {
    const S = base()
    const days = ['2025-12-01', '2025-12-02', '2025-12-03', '2025-12-04', '2025-12-05', '2025-12-06', '2025-12-07']
    importRecords(S, days.map(d => vital(d, { hrv: 100, hrvKind: 'sdnn' })), { now: NOW })
    importRecords(S, [vital('2025-12-08', { hrv: 50, hrvKind: 'rmssd' })], { now: NOW })
    const store = vitalsStore(S)
    expect(store.hrvKind).toBe('rmssd')
    expect(Object.entries(store.days).filter(([, v]) => v.hrv).map(([d]) => d)).toEqual(['2025-12-08'])
  })

  it('a reading of no named kind is not shown under another kind', () => {
    const S = base()
    importRecords(S, [vital('2025-12-01', { hrv: 100, hrvKind: 'sdnn' }), vital('2025-12-02', { hrv: 40 })], { now: NOW })
    const store = vitalsStore(S)
    expect(store.hrvKind).toBe(null)
    expect(store.days['2025-12-01'].hrv).toBeUndefined()
    expect(store.days['2025-12-02'].hrv).toBe(40)
  })
})

describe('keep vitals on this device only (D13)', () => {
  it('writes vitals to the local map, not to S', () => {
    const S = base({ vitalsLocal: true })
    const res = importRecords(S, [vital('2025-12-07', { rhr: 52 })], { now: NOW, local: {} })
    expect(S.vitals).toEqual({})
    expect(res.local['2025-12-07']).toMatchObject({ rhr: 52 })
    expect(vitalsStore(S, res.local).days['2025-12-07'].rhr).toBe(52)
  })

  it('moving to the device clears the synced days with a stamp, and back again', () => {
    const S = base({ vitals: { '2025-12-07': { rhr: 52, src: 'fit', _ts: NOW - 10 } } })
    const local = moveVitals(S, {}, true, NOW)
    expect(S.vitals['2025-12-07']).toEqual({ _ts: NOW, local: 1 })
    expect(local['2025-12-07']).toMatchObject({ rhr: 52 })
    const after = moveVitals(S, local, false, NOW + 5)
    expect(after).toEqual({})
    expect(S.vitals['2025-12-07']).toMatchObject({ rhr: 52, _ts: NOW + 5 })
  })

  it('moving back never brings back a day removed on another device since', () => {
    const S = base({ vitals: { '2025-12-07': { rhr: 52, src: 'fit', _ts: NOW - 10 } } })
    const local = moveVitals(S, {}, true, NOW)
    S.vitals['2025-12-07'] = { _ts: NOW + 3 }   // removed elsewhere, synced in
    moveVitals(S, local, false, NOW + 5)
    expect(S.vitals['2025-12-07']).toEqual({ _ts: NOW + 3 })
  })
})

describe('sessions, weights and body fat', () => {
  const run = { kind: 'session', id: 'ifit1', source: 'fit', start: new Date(2025, 11, 7, 7, 30).getTime(), min: 42, sport: 'run', km: 8.13, hr: { avg: 151, max: 178 }, kcal: 610 }

  it('a session becomes an activity with heart rate and energy, once', () => {
    const S = base()
    expect(importRecords(S, [run], { now: NOW }).activities).toBe(1)
    expect(S.activities.ifit1).toMatchObject({ d: '2025-12-07', sport: 'run', min: 42, km: 8.13, hr: { avg: 151, max: 178 }, kcal: 610, via: 'fit', src: 'import' })
    expect(importRecords(S, [run], { now: NOW + 1 }).activities).toBe(0)
  })

  it('a session keeps its laps; the same file again adds no second set of them (R12)', () => {
    const laps = [{ o: 0, s: 1260, m: 4000, hr: 148 }, { o: 1260, s: 1260, m: 4130, hr: 154, up: 20, kcal: 300 }]
    const S = base()
    importRecords(S, [{ ...run, laps }], { now: NOW })
    expect(S.activities.ifit1.laps).toEqual(laps)
    const first = structuredClone(S.activities.ifit1)
    expect(previewRecords(S, [{ ...run, laps }]).kinds.session).toEqual({ total: 1, fresh: 0 })
    expect(importRecords(S, [{ ...run, laps }], { now: NOW + 1 }).activities).toBe(0)
    expect(S.activities.ifit1).toEqual(first)
  })

  it('readActivity keeps plausible heart rate and energy only', () => {
    const a = readActivity({ d: '2025-12-07', sport: 'run', min: 30, hr: { avg: 400, max: 180 }, kcal: -3, via: 'nope' })
    expect(a.hr).toEqual({ max: 180 })
    expect(a.kcal).toBeUndefined()
    expect(a.via).toBeUndefined()
  })

  it('a weight in kg lands in the profile unit, and twice is once', () => {
    const S = base({ unit: 'lb' })
    const w = { kind: 'weight', source: 'apple', d: '2025-12-07', at: '07:10', kg: 80 }
    expect(importRecords(S, [w], { now: NOW }).weights).toBe(1)
    expect(S.bodyweight[0]).toMatchObject({ d: '2025-12-07', w: 176.4 })
    expect(importRecords(S, [w], { now: NOW }).weights).toBe(0)
    expect(S.bodyweight[0].ins.length).toBe(1)
  })

  it('body fat becomes a check-in; a day that has one keeps it', () => {
    const S = base()
    importRecords(S, [{ kind: 'bodyFat', source: 'apple', d: '2025-12-07', pct: 18.4 }], { now: NOW })
    expect(S.measurements.find(m => m.d === '2025-12-07').bodyFat).toBe(18.4)
    importRecords(S, [{ kind: 'bodyFat', source: 'apple', d: '2025-12-07', pct: 30 }], { now: NOW })
    expect(S.measurements.filter(m => m.d === '2025-12-07').map(m => m.bodyFat)).toEqual([18.4])
  })

  it('preview counts what is new per kind and the date range, writing nothing', () => {
    const S = base({ activities: { ifit1: { d: '2025-12-07', sport: 'run', min: 42, src: 'import', _ts: 1 } } })
    const recs = [run, { ...run, id: 'ifit2', start: new Date(2025, 11, 1, 9).getTime() }, vital('2025-12-05', { steps: 4000 }), { kind: 'weight', source: 'apple', d: '2025-12-03', kg: 80 }, { kind: 'bogus' }]
    const p = previewRecords(S, recs)
    expect(p.kinds.session).toEqual({ total: 2, fresh: 1 })
    expect(p.kinds.vital).toEqual({ total: 1, fresh: 1 })
    expect(p.kinds.weight).toEqual({ total: 1, fresh: 1 })
    expect(p.from).toBe('2025-12-01')
    expect(p.to).toBe('2025-12-07')
    expect(p.skipped).toBe(1)
    expect(S.vitals).toEqual({})
    expect(S.bodyweight).toEqual([])
  })
})

describe('the same session from two sources', () => {
  const at = new Date(2025, 11, 7, 7, 30).getTime()
  const garmin = { kind: 'session', id: 'ifit1', source: 'fit', start: at, min: 42, sport: 'run', km: 8.13 }
  // Health Connect's copy of the run: its own id, a start a minute off, its own sport name.
  const hc = { kind: 'session', id: 'ihc1', source: 'healthconnect', start: at + 60e3, min: 41, sport: 'walk' }

  it('is stored once, whichever comes first', () => {
    const S = base()
    importRecords(S, [garmin], { now: NOW })
    expect(importRecords(S, [hc], { now: NOW + 1 }).activities).toBe(0)
    expect(Object.keys(S.activities)).toEqual(['ifit1'])
  })

  it('is stored once when both are in one file', () => {
    const S = base()
    expect(importRecords(S, [garmin, hc], { now: NOW }).activities).toBe(1)
    expect(previewRecords(base(), [garmin, hc]).kinds.session).toEqual({ total: 2, fresh: 1 })
  })

  it('preview does not count it as new', () => {
    const S = base()
    importRecords(S, [garmin], { now: NOW })
    expect(previewRecords(S, [hc]).kinds.session).toEqual({ total: 1, fresh: 0 })
  })

  it('a session starting more than two minutes apart, or twice as long, is another one', () => {
    const S = base()
    importRecords(S, [garmin], { now: NOW })
    const later = { ...hc, id: 'ihc2', start: at + 3 * 60e3 }
    const longer = { ...hc, id: 'ihc3', min: 90 }
    expect(importRecords(S, [later, longer], { now: NOW + 1 }).activities).toBe(2)
  })

  it('an activity logged by hand, with no start time, never hides an import', () => {
    const S = base({ activities: { m1: { d: '2025-12-07', sport: 'run', min: 42, _ts: 1 } } })
    expect(importRecords(S, [hc], { now: NOW }).activities).toBe(1)
  })
})

describe('sync', () => {
  it('vitals is a stamped map on both sides', () => {
    expect(STAMPED_MAPS).toContain('vitals')
    expect(API_STAMPED_MAPS).toEqual(STAMPED_MAPS)
  })

  it('the later edit of a day wins, other days are kept', () => {
    const a = { _ts: 2, vitals: { '2025-12-06': { rhr: 50, _ts: 1 }, '2025-12-07': { rhr: 52, _ts: 5 } } }
    const b = { _ts: 1, vitals: { '2025-12-07': { rhr: 55, _ts: 9 }, '2025-12-08': { steps: 1, _ts: 3 } } }
    const m = mergeStates(a, b)
    expect(m.vitals).toEqual({ '2025-12-06': { rhr: 50, _ts: 1 }, '2025-12-07': { rhr: 55, _ts: 9 }, '2025-12-08': { steps: 1, _ts: 3 } })
  })

  it('an activity\'s laps travel whole with it: the newer copy wins, laps and all (R12)', () => {
    const laps = [{ o: 0, s: 300, m: 1000, hr: 150 }, { o: 300, s: 290, m: 1000, hr: 156 }]
    const imported = { d: '2025-12-07', sport: 'run', min: 10, at: 1, src: 'import', via: 'fit', laps, _ts: 5 }
    const phone = { _ts: 9, activities: { i1: { ...imported, note: 'windy', _ts: 9 } } }
    const laptop = { _ts: 5, activities: { i1: imported } }
    for (const [a, b] of [[phone, laptop], [laptop, phone]]) {
      expect(mergeStates(a, b).activities.i1).toEqual({ ...imported, note: 'windy', _ts: 9 })
    }
    // A removal on the newer side takes the laps with it.
    const gone = { _ts: 12, activities: { i1: { _ts: 12 } } }
    expect(mergeStates(laptop, gone).activities.i1).toEqual({ _ts: 12 })
  })
})

describe('how much of an import was usable', () => {
  const start = new Date(2025, 11, 7, 7, 30).getTime()
  const run = { kind: 'session', id: 'ifit9', source: 'gpx', start, min: 42, sport: 'run', km: 8.13 }
  it('counts the records it could read, new or already here, next to what came in', () => {
    const S = base()
    const first = importRecords(S, [run], { now: NOW })
    expect(first).toMatchObject({ activities: 1, usable: 1 })
    const again = importRecords(S, [run], { now: NOW + 1000 })
    expect(again).toMatchObject({ activities: 0, usable: 1 })
  })
  it('a file of nothing it could keep (a 20 s track rounds to 0 min) has none usable', () => {
    const S = base()
    const res = importRecords(S, [{ ...run, id: 'igpx20', min: undefined, durS: 20 }, { kind: 'weight', d: '2025-12-07', kg: 3 }], { now: NOW })
    expect(res).toMatchObject({ activities: 0, weights: 0, usable: 0 })
    expect(Object.keys(S.activities)).toHaveLength(0)
  })
})
