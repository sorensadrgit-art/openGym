// N23 step 5: any CSV of sessions, body or daily vitals, read through a column mapping
// (lib/health-csv.js) that is guessed from the header, confirmed by the person and remembered per
// header. Synthetic files in the shapes Strava, spreadsheets and other apps write (D17).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  HEALTH_CSV_FIELDS, csvTable, guessMapping, csvRecords, mappingProblem,
  headerKey, mappingFor, rememberMapping,
} from './health-csv.js'
import { importRecords } from './health-records.js'
import { activitiesCSV, ACTIVITY_COLUMNS } from './export-csv.js'
import { SPORTS } from './activities.js'

const TZ = process.env.TZ
beforeEach(() => { process.env.TZ = 'UTC' })
afterEach(() => { process.env.TZ = TZ })

const strava = [
  'Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Max Heart Rate,Calories',
  '101,"Nov 10, 2026, 7:00:00 AM",Morning Run,Run,1830,5.21,171,320',
  '102,"Nov 11, 2026, 6:15:00 PM",Evening Ride,Ride,3720,24.6,165,610',
  '103,"Nov 12, 2026, 12:00:00 PM",Lunch Swim,Swim,2400,1.5,,280',
].join('\n')
const sessions = r => r.records.filter(x => x.kind === 'session')

describe('guessing the columns', () => {
  it('headers with the unit after an underscore or a space, as our own activities CSV writes them', () => {
    const m = guessMapping(ACTIVITY_COLUMNS, [])
    expect(m.columns).toMatchObject({ date: 0, time: 1, sport: 2, name: 3, duration: 4, distance: 5, hrAvg: 6, hrMax: 7, kcal: 8 })
    expect(m.units.duration).toBe('min')
    expect(m.units.distance).toBe('km')
    const mi = guessMapping(['Date', 'Distance mi', 'Duration (s)'], [])
    expect(mi.columns).toMatchObject({ distance: 1, duration: 2 })
    expect(mi.units).toMatchObject({ distance: 'mi', duration: 's' })
  })

  it('the activities CSV this app exports reads back as the same sessions', () => {
    const S = { unit: 'kg', activities: {
      a1: { id: 'a1', d: '2026-11-10', at: Date.UTC(2026, 10, 10, 7), sport: 'run', title: 'Morning run', min: 31, km: 5.21, hr: { avg: 150, max: 171 }, kcal: 320 },
      a2: { id: 'a2', d: '2026-11-11', at: Date.UTC(2026, 10, 11, 18, 15), sport: 'ride', min: 62, km: 24.6 },
    } }
    const t = csvTable(activitiesCSV(S))
    const r = csvRecords(t, guessMapping(t.header, t.rows))
    const got = sessions(r)
    expect(got).toHaveLength(2)
    expect(got.map(x => [x.min, x.km])).toEqual([[31, 5.21], [62, 24.6]])
  })

  it('every sport the activities CSV writes reads back as the same sport', () => {
    const activities = {}
    SPORTS.forEach((sport, i) => { activities['s' + i] = { id: 's' + i, d: '2026-11-10', at: new Date(2026, 10, 10, 6, i).getTime(), sport, min: 30 } })
    const t = csvTable(activitiesCSV({ unit: 'kg', activities }))
    const got = sessions(csvRecords(t, guessMapping(t.header, t.rows))).map(x => x.sport)
    expect(got).toEqual(SPORTS)
  })

  it('an exported start time (a whole date and time in start_time) comes back as the start, not a date-only row', () => {
    const at1 = new Date(2026, 10, 10, 7, 0).getTime(), at2 = new Date(2026, 10, 11, 18, 15).getTime()
    const S = { unit: 'kg', activities: {
      a1: { id: 'a1', d: '2026-11-10', at: at1, sport: 'run', min: 31, km: 5.21 },
      a2: { id: 'a2', d: '2026-11-11', at: at2, sport: 'ride', min: 62 },
      a3: { id: 'a3', d: '2026-11-12', sport: 'walk', min: 20 },
    } }
    const t = csvTable(activitiesCSV(S))
    const got = sessions(csvRecords(t, guessMapping(t.header, t.rows)))
    expect(got.map(x => [x.d, x.start, !!x.timeless])).toEqual([
      ['2026-11-10', at1, false], ['2026-11-11', at2, false], ['2026-11-12', new Date(2026, 10, 12, 12).getTime(), true],
    ])
    // Two like runs on one day at different times stay two sessions (the start is in the id).
    const twin = { unit: 'kg', activities: {
      b1: { id: 'b1', d: '2026-11-10', at: new Date(2026, 10, 10, 7).getTime(), sport: 'run', min: 30, km: 5 },
      b2: { id: 'b2', d: '2026-11-10', at: new Date(2026, 10, 10, 18).getTime(), sport: 'run', min: 30, km: 5 },
    } }
    const tt = csvTable(activitiesCSV(twin))
    const ids = sessions(csvRecords(tt, guessMapping(tt.header, tt.rows))).map(x => x.id)
    expect(new Set(ids).size).toBe(2)
    // A plain clock in the time column still reads as before.
    const plain = csvTable('date,start time,sport,duration_min\n2026-11-10,07:30,run,30')
    expect(sessions(csvRecords(plain, guessMapping(plain.header, plain.rows)))[0].start).toBe(new Date(2026, 10, 10, 7, 30).getTime())
  })

  it('a Strava export: date, sport, duration in seconds, distance, heart rate and calories', () => {
    const t = csvTable(strava)
    const m = guessMapping(t.header, t.rows)
    expect(m.columns).toMatchObject({ date: 1, sport: 3, duration: 4, distance: 5, hrMax: 6, kcal: 7 })
    expect(m.columns.name).toBe(2)
    expect(m.units.duration).toBe('s')
    expect(m.units.distance).toBe('km')
  })

  it('reads a unit in the header: pounds, miles, hours of sleep', () => {
    const t = csvTable('Date,Weight (lb),Body Fat %,Distance (mi),Sleep (hours),Steps\n2026-11-10,176,18,3,7.5,9000')
    const m = guessMapping(t.header, t.rows)
    expect(m.columns).toMatchObject({ date: 0, weight: 1, bodyFat: 2, distance: 3, sleep: 4, steps: 5 })
    expect(m.units).toMatchObject({ weight: 'lb', distance: 'mi', sleep: 'h' })
  })

  it('knows the common names in German, French and Spanish too', () => {
    const t = csvTable('Datum;Gewicht;Ruhepuls;Schritte\n10.11.2026;80,5;52;9000')
    expect(guessMapping(t.header, t.rows).columns).toMatchObject({ date: 0, weight: 1, rhr: 2, steps: 3 })
    const f = csvTable('Date;Poids;Pas\n2026-11-10;80;9000')
    expect(guessMapping(f.header, f.rows).columns).toMatchObject({ date: 0, weight: 1, steps: 2 })
  })

  it('every field it can guess is one the screen offers', () => {
    const t = csvTable(strava)
    for (const f of Object.keys(guessMapping(t.header, t.rows).columns)) expect(HEALTH_CSV_FIELDS).toContain(f)
  })
})

describe('sessions', () => {
  it('each row a session: start with its afternoon time, minutes, km, heart rate, calories and title', () => {
    const t = csvTable(strava)
    const r = csvRecords(t, guessMapping(t.header, t.rows))
    const [run, ride, swim] = sessions(r)
    expect(run).toMatchObject({ kind: 'session', source: 'csv', sport: 'run', start: Date.UTC(2026, 10, 10, 7), min: 31, km: 5.21, kcal: 320, title: 'Morning Run' })
    expect(run.hr).toEqual({ max: 171 })
    expect(ride).toMatchObject({ sport: 'ride', start: Date.UTC(2026, 10, 11, 18, 15), min: 62 })
    expect(swim).toMatchObject({ sport: 'swim', km: 1.5 })
    expect(swim.hr).toBeUndefined()
  })

  it('the same row is the same session in another file; a different row is another', () => {
    const t = csvTable(strava)
    const m = guessMapping(t.header, t.rows)
    const again = csvTable(strava.split('\n').filter((_, i) => i !== 2).join('\n'))
    const a = sessions(csvRecords(t, m)), b = sessions(csvRecords(again, m))
    expect(b[0].id).toBe(a[0].id)
    expect(b[1].id).toBe(a[2].id)
    expect(new Set(a.map(s => s.id)).size).toBe(3)
  })

  it('reads clock durations and miles', () => {
    const t = csvTable('Date,Type,Time,Distance (mi)\n2026-11-10,Running,1:02:30,6.2\n2026-11-11,Cycling,45:00,')
    const [a, b] = sessions(csvRecords(t, guessMapping(t.header, t.rows)))
    expect(a).toMatchObject({ sport: 'run', min: 63 })
    expect(a.km).toBeCloseTo(9.98, 2)
    expect(b).toMatchObject({ sport: 'ride', min: 45 })
    expect(b.km).toBeUndefined()
  })

  it('a sport it does not know is other; a session without a sport column is other too', () => {
    const t = csvTable('Date,Sport,Minutes\n2026-11-10,Curling,40\n2026-11-11,Padel with Tom,60')
    expect(sessions(csvRecords(t, guessMapping(t.header, t.rows))).map(s => s.sport)).toEqual(['other', 'racket'])
    const u = csvTable('Date,Minutes\n2026-11-10,40')
    expect(sessions(csvRecords(u, guessMapping(u.header, u.rows)))[0].sport).toBe('other')
  })
})

describe('sessions across a clock change', () => {
  it('a session late on the day the clocks go forward keeps its time and its day', () => {
    process.env.TZ = 'Europe/Zurich'
    const t = csvTable('Date,Start Time,Activity Type,Duration\n2026-03-29,23:30,Run,30:00\n2026-10-25,20:00,Run,30:00')
    const [a, b] = sessions(csvRecords(t, guessMapping(t.header, t.rows)))
    expect(a.start).toBe(Date.parse('2026-03-29T23:30:00+02:00'))
    expect(b.start).toBe(Date.parse('2026-10-25T20:00:00+01:00'))
    const S = { unit: 'kg' }
    importRecords(S, [a, b], { now: 1 })
    expect(Object.values(S.activities).map(x => x.d).sort()).toEqual(['2026-03-29', '2026-10-25'])
  })
})

describe('sessions with a date and no time', () => {
  it('two on one day are two sessions, not one read twice', () => {
    const t = csvTable('Date,Activity Type,Duration\n2026-11-10,Run,30:00\n2026-11-10,Swim,30:00')
    const S = { unit: 'kg' }
    expect(importRecords(S, sessions(csvRecords(t, guessMapping(t.header, t.rows))), { now: 1 }).activities).toBe(2)
    // And they claim no start time, so a timed session at noon from a watch is not taken for one.
    expect(Object.values(S.activities).every(a => !(a.at > 0))).toBe(true)
  })
})

describe('body and daily vitals', () => {
  it('weight in the unit chosen, body fat as a percentage or a fraction', () => {
    const t = csvTable('Date,Weight (lb),Body fat\n2026-11-10,176.4,18.5\n2026-11-11,175,0.185')
    const r = csvRecords(t, guessMapping(t.header, t.rows))
    const w = r.records.filter(x => x.kind === 'weight')
    expect(w[0].kg).toBeCloseTo(80.01, 2)
    expect(r.records.filter(x => x.kind === 'bodyFat').map(x => x.pct)).toEqual([18.5, 18.5])
  })

  it('a weight with no unit in the header is in the profile’s unit', () => {
    const t = csvTable('Date,Weight\n2026-11-10,176.4')
    const r = csvRecords(t, guessMapping(t.header, t.rows), { unit: 'lb' })
    expect(r.records[0].kg).toBeCloseTo(80.01, 2)
  })

  it('resting heart rate, HRV of the kind chosen, sleep in hours or h:mm, steps with separators', () => {
    const t = csvTable('Date,Resting HR,HRV,Sleep (h),Steps\n2026-11-10,52,61,7.5,"12,345"\n2026-11-11,53,58,7:30,9.876')
    const m = guessMapping(t.header, t.rows)
    m.units.hrv = 'rmssd'
    const v = csvRecords(t, m).records.filter(x => x.kind === 'vital')
    expect(v[0]).toEqual({ kind: 'vital', source: 'csv', d: '2026-11-10', rhr: 52, hrv: 61, hrvKind: 'rmssd', sleepMin: 450, steps: 12345 })
    expect(v[1]).toMatchObject({ d: '2026-11-11', sleepMin: 450, steps: 9876 })
  })

  it('an HRV of no named kind is stored without one', () => {
    const t = csvTable('Date,HRV\n2026-11-10,61')
    const [v] = csvRecords(t, guessMapping(t.header, t.rows)).records
    expect(v).toEqual({ kind: 'vital', source: 'csv', d: '2026-11-10', hrv: 61 })
  })

  it('a step count written with decimals is that count, and thousands separators still read', () => {
    const t = csvTable('Date,Steps\n2026-11-10,8000.0\n2026-11-11,"8000,00"\n2026-11-12,"12,345"\n2026-11-13,12.345\n2026-11-14,12 345\n2026-11-15,8000.5')
    const v = csvRecords(t, guessMapping(t.header, t.rows)).records.filter(x => x.kind === 'vital')
    expect(v.map(x => [x.d, x.steps])).toEqual([['2026-11-10', 8000], ['2026-11-11', 8000], ['2026-11-12', 12345], ['2026-11-13', 12345], ['2026-11-14', 12345]])
  })

  it('two rows of one day: one vital record, the later row winning', () => {
    const t = csvTable('Date,Resting HR,Steps\n2026-11-10,55,\n2026-11-10,52,8000')
    const v = csvRecords(t, guessMapping(t.header, t.rows)).records.filter(x => x.kind === 'vital')
    expect(v).toEqual([{ kind: 'vital', source: 'csv', d: '2026-11-10', rhr: 52, steps: 8000 }])
  })
})

describe('what it will not read', () => {
  it('rows without a date, or with nothing in them, are skipped and counted', () => {
    const t = csvTable('Date,Weight\n,80\nnot a date,80\n2026-11-10,\n2026-11-11,80')
    const r = csvRecords(t, guessMapping(t.header, t.rows))
    expect(r.records).toHaveLength(1)
    expect(r.skipped).toBe(3)
  })

  it('a mapping needs a date column and at least one value', () => {
    expect(mappingProblem({ columns: { weight: 1 }, units: {} })).toBe('date')
    expect(mappingProblem({ columns: { date: 0 }, units: {} })).toBe('nothing')
    expect(mappingProblem({ columns: { date: 0, steps: 2 }, units: {} })).toBe(null)
    expect(mappingProblem(null)).toBe('date')
  })

  it('an empty or one-line file is empty', () => {
    expect(csvTable('')).toEqual({ error: 'empty' })
    expect(csvTable('Date,Weight')).toEqual({ error: 'empty' })
  })
})

describe('remembering the mapping per header', () => {
  it('the same header in another case or spacing is the same key; another header is not', () => {
    expect(headerKey(['Date', 'Weight (lb)'])).toBe(headerKey([' date', 'WEIGHT (LB) ']))
    expect(headerKey(['Date', 'Weight (lb)'])).not.toBe(headerKey(['Date', 'Weight (kg)']))
  })

  it('a remembered mapping comes back for its header, a guess for any other', () => {
    const t = csvTable('Date,Value\n2026-11-10,52')
    const mine = { columns: { date: 0, rhr: 1 }, units: {} }
    const saved = rememberMapping({}, t.header, mine)
    expect(mappingFor(saved, t.header, t.rows)).toEqual(mine)
    expect(mappingFor(saved, ['Date', 'Other'], t.rows).columns).toEqual({ date: 0 })
  })

  it('a remembered mapping that names a column the file lacks is not used', () => {
    const saved = { [headerKey(['Date', 'Value'])]: { columns: { date: 0, rhr: 7 }, units: {} } }
    expect(mappingFor(saved, ['Date', 'Value'], []).columns).toEqual({ date: 0 })
  })

  it('keeps the last twenty headers only', () => {
    let saved = {}
    for (let i = 0; i < 25; i++) saved = rememberMapping(saved, ['Date', 'Col ' + i], { columns: { date: 0, steps: 1 }, units: {} })
    expect(Object.keys(saved)).toHaveLength(20)
    expect(mappingFor(saved, ['Date', 'Col 24'], []).columns).toEqual({ date: 0, steps: 1 })
    expect(saved[headerKey(['Date', 'Col 0'])]).toBeUndefined()
  })
})

describe('into the app', () => {
  it('importing the same CSV twice adds nothing the second time', () => {
    const t = csvTable('Date,Activity Type,Minutes,Weight,Resting HR\n2026-11-10,Run,30,80,52')
    const { records } = csvRecords(t, guessMapping(t.header, t.rows))
    const S = { unit: 'kg' }
    expect(importRecords(S, records, { now: 1 })).toMatchObject({ activities: 1, weights: 1, vitals: 1 })
    expect(importRecords(S, records, { now: 2 })).toMatchObject({ activities: 0, weights: 0, vitals: 0 })
  })
})
