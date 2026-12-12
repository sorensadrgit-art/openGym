// N23 step 2: a FIT file as health records (lib/fit-health.js). The files are written with
// lib/fit-export.js's encoder, the way the FIT protocol lays them out; a real watch file is the
// acceptance test still to come (D17).
import { describe, it, expect, afterEach } from 'vitest'
import { encodeFit, fitTime } from './fit-export.js'
import { decodeFit } from './fit-decode.js'
import { fitRecords, fitSport } from './fit-health.js'
import { parseFit, fitParserShape } from './import-fit.js'
import { FIT_EXERCISE_NAMES } from './fit-exercise-names.js'
import { activityFromPreview } from './addon-activity.js'
import { legacyPreviewActivityFile } from './legacy-activity-preview.js'
import { importRecords } from './health-records.js'

const TZ = process.env.TZ
afterEach(() => { process.env.TZ = TZ })

const T0 = Date.UTC(2026, 10, 1, 7, 0)   // 2026-11-01 07:00 UTC
const fileId = (type = 4) => ({ global: 0, fields: [[0, 'enum', type], [1, 'uint16', 1], [2, 'uint16', 3415], [3, 'uint32z', 99], [4, 'uint32', fitTime(T0)]] })

// A 40-minute run: a record a minute, then a lap, a session and the activity, the way a watch closes one.
function runFile({ sport = 1, sub = 0, hrInSession = true, minutes = 40, km = 8.13 } = {}) {
  const T = fitTime(T0)
  const msgs = [fileId()]
  for (let i = 0; i <= minutes; i++) {
    msgs.push({ global: 20, fields: [[253, 'uint32', T + i * 60], [3, 'uint8', 140 + (i % 20)], [5, 'uint32', Math.round(km * 100000 * i / minutes)]] })
  }
  const end = T + minutes * 60
  msgs.push({ global: 19, fields: [[253, 'uint32', end], [2, 'uint32', T], [7, 'uint32', minutes * 60000], [8, 'uint32', minutes * 60000], [9, 'uint32', Math.round(km * 100000)]] })
  msgs.push({ global: 18, fields: [[253, 'uint32', end], [2, 'uint32', T], [5, 'enum', sport], [6, 'enum', sub],
    [7, 'uint32', minutes * 60000], [8, 'uint32', minutes * 60000], [9, 'uint32', Math.round(km * 100000)], [11, 'uint16', 610],
    [16, 'uint8', hrInSession ? 151 : undefined], [17, 'uint8', hrInSession ? 178 : undefined]] })
  msgs.push({ global: 34, fields: [[253, 'uint32', end], [0, 'uint32', minutes * 60000], [1, 'uint16', 1], [2, 'enum', 0], [3, 'enum', 26], [4, 'enum', 1]] })
  return encodeFit(msgs)
}

// A 3 km run with auto-lap at every kilometre and a ten-second pause in the first lap, the way a
// watch closes each lap: lap messages as they end, then the session.
function lapsFile() {
  const T = fitTime(T0)
  const lap = (start, elapsed, timer, hr, up, kcal) => ({ global: 19, fields: [[253, 'uint32', start + elapsed], [2, 'uint32', start],
    [7, 'uint32', elapsed * 1000], [8, 'uint32', timer * 1000], [9, 'uint32', 100000], [11, 'uint16', kcal], [15, 'uint8', hr], [16, 'uint8', hr + 10],
    [21, 'uint16', up]] })
  return encodeFit([fileId(),
    lap(T, 310, 300, 148, 12, 70), lap(T + 310, 290, 290, 156, 4, 72), lap(T + 600, 280, 280, 163, undefined, 75),
    { global: 18, fields: [[253, 'uint32', T + 880], [2, 'uint32', T], [5, 'enum', 1], [6, 'enum', 0], [7, 'uint32', 880000], [8, 'uint32', 870000],
      [9, 'uint32', 300000], [11, 'uint16', 217], [16, 'uint8', 156], [17, 'uint8', 173]] },
  ])
}

const sub = (cat, name) => FIT_EXERCISE_NAMES[cat].split(' ').indexOf(name)
// A strength file the way a watch writes one (as lib/import-fit.test.js): sets with rests between.
function strengthFile(sets) {
  const T = fitTime(T0)
  const msgs = [fileId()]
  let t = T
  sets.forEach((s, i) => {
    const len = s.sec ?? 30
    msgs.push({ global: 225, fields: [
      [254, 'uint32', t + len], [0, 'uint32', len * 1000], [3, 'uint16', s.reps], [4, 'uint16', s.kg != null ? s.kg * 16 : undefined],
      [5, 'uint8', s.rest ? 0 : 1], [6, 'uint32', t], [7, 'uint16', s.cat], [8, 'uint16', s.sub], [10, 'uint16', i],
    ] })
    t += len
  })
  msgs.push({ global: 18, fields: [[254, 'uint16', 0], [253, 'uint32', T + 1200], [2, 'uint32', T], [5, 'enum', 10], [6, 'enum', 20], [7, 'uint32', 1200000], [8, 'uint32', 1200000]] })
  return encodeFit(msgs)
}
const BENCH = [
  { reps: 5, kg: 60, cat: 0, sub: sub('bench_press', 'barbell_bench_press') },
  { rest: true, sec: 90 },
  { reps: 5, kg: 62.5, cat: 0, sub: sub('bench_press', 'barbell_bench_press') },
  { reps: 0, sec: 45, cat: 19, sub: 9999 },
  { reps: 8, kg: 100, cat: 28, sub: sub('squat', 'barbell_front_squat') },
  { reps: 3, cat: 65534 },
]

describe('activities', () => {
  it('a run is one session with its distance, heart rate and energy', () => {
    process.env.TZ = 'Europe/Zurich'
    const { records, source } = fitRecords(runFile(), { name: 'Morning run.fit' })
    expect(source).toBe('fit')
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ kind: 'session', source: 'fit', sport: 'run', start: T0, durS: 2400, km: 8.13, hr: { avg: 151, max: 178 }, kcal: 610, title: 'Morning run' })
    expect(records[0].id).toMatch(/^i/)
  })

  it('a long file cut before its session reads from its records, however many there are', () => {
    const T = fitTime(T0)
    const msgs = [fileId()]
    for (let i = 0; i <= 150000; i++) msgs.push({ global: 20, fields: [[253, 'uint32', T + i], [3, 'uint8', 140], [5, 'uint32', i * 100]] })
    const [s] = fitRecords(encodeFit(msgs)).records
    expect(s).toMatchObject({ kind: 'session', start: T0, durS: 150000, km: 150 })
  }, 30000)

  it('works the heart rate out from the records when the session has none', () => {
    const [s] = fitRecords(runFile({ hrInSession: false })).records
    expect(s.hr).toEqual({ avg: 149, max: 159 })
  })

  it('names the sport from the FIT sport and sub sport', () => {
    expect(fitSport(2, 0)).toBe('ride')
    expect(fitSport(10, 43)).toBe('yoga')
    expect(fitSport(11, 0)).toBe('other')
    expect(fitSport(64, 0)).toBe('racket')
    expect(fitSport(999, 0)).toBe('other')
  })

  it('gives each session of a multisport file its own id', () => {
    const T = fitTime(T0)
    const s = (start, sport) => ({ global: 18, fields: [[253, 'uint32', start + 600], [2, 'uint32', start], [5, 'enum', sport], [7, 'uint32', 600000], [9, 'uint32', 300000]] })
    const { records } = fitRecords(encodeFit([fileId(), s(T, 5), s(T + 700, 2), s(T + 1400, 1)]))
    expect(records.map(r => r.sport)).toEqual(['swim', 'ride', 'run'])
    expect(new Set(records.map(r => r.id)).size).toBe(3)
  })

  it('a run with one lap has no laps: the lap is the run (R12)', () => {
    expect(fitRecords(runFile()).records[0]).not.toHaveProperty('laps')
  })

  it('keeps each lap: start in the run, moving time, distance, heart rate, ascent and energy (R12)', () => {
    const [r] = fitRecords(lapsFile()).records
    expect(r).toMatchObject({ kind: 'session', sport: 'run', durS: 870, km: 3 })
    expect(r.laps).toEqual([
      { o: 0, s: 300, m: 1000, hr: 148, up: 12, kcal: 70 },
      { o: 310, s: 290, m: 1000, hr: 156, up: 4, kcal: 72 },
      { o: 600, s: 280, m: 1000, hr: 163, kcal: 75 },
    ])
  })

  it('reads the laps the way fit-file-parser reads them (R12)', async () => {
    const { default: FitParser } = await import('fit-file-parser')
    const bytes = lapsFile()
    const old = await new FitParser({ force: true, mode: 'list', elapsedRecordField: false }).parseAsync(bytes.slice().buffer)
    const [r] = fitRecords(bytes).records
    expect(r.laps.map(l => [l.s, l.m, l.hr ?? null])).toEqual(old.laps.map(l => [Math.round(l.total_timer_time), Math.round(l.total_distance), l.avg_heart_rate ?? null]))
  })

  it('gives each session of a multisport file its own laps', () => {
    const T = fitTime(T0)
    const s = (start, sport) => ({ global: 18, fields: [[253, 'uint32', start + 600], [2, 'uint32', start], [5, 'enum', sport], [7, 'uint32', 600000], [8, 'uint32', 600000], [9, 'uint32', 300000]] })
    const lap = (start, secs, cm) => ({ global: 19, fields: [[253, 'uint32', start + secs], [2, 'uint32', start], [7, 'uint32', secs * 1000], [8, 'uint32', secs * 1000], [9, 'uint32', cm]] })
    const { records } = fitRecords(encodeFit([fileId(),
      lap(T, 300, 150000), lap(T + 300, 300, 150000), s(T, 2),
      lap(T + 700, 600, 300000), s(T + 700, 1),
      lap(T + 1400, 200, 100000), lap(T + 1600, 200, 100000), lap(T + 1800, 200, 100000), s(T + 1400, 1),
    ]))
    expect(records.map(r => r.laps?.map(l => l.o))).toEqual([[0, 300], undefined, [0, 200, 400]])
  })

  it('takes the same id and numbers the Addons importer gave the same file', async () => {
    process.env.TZ = 'Europe/Zurich'
    const bytes = runFile()
    const file = { name: 'Morning run.fit', size: bytes.length, arrayBuffer: async () => bytes.slice().buffer, text: async () => '' }
    const before = activityFromPreview(await legacyPreviewActivityFile(file, { DOMParserCtor: class {} }))
    const [rec] = fitRecords(bytes, { name: 'Morning run.fit' }).records
    const S = { unit: 'kg', workouts: [], bodyweight: [], measurements: [], activities: {}, vitals: {} }
    importRecords(S, [rec], { now: 1 })
    const after = S.activities[before.id]
    expect(after).toBeTruthy()
    expect({ d: after.d, sport: after.sport, min: after.min, km: after.km, at: after.at, title: after.title })
      .toEqual({ d: before.d, sport: before.sport, min: before.min, km: before.km, at: before.at, title: before.title })
  })
})

describe('strength sets (O9)', () => {
  it('a strength file is a workout, not an activity', () => {
    const { records } = fitRecords(strengthFile(BENCH))
    expect(records.map(r => r.kind)).toEqual(['workout'])
    const w = records[0].workout
    expect(w.entries.length).toBeGreaterThan(0)
  })

  it('reads the sets the way fit-file-parser did, on the same files', async () => {
    const { default: FitParser } = await import('fit-file-parser')
    for (const tz of ['UTC', 'America/New_York', 'Asia/Tokyo']) {
      process.env.TZ = tz
      for (const sets of [BENCH, BENCH.slice(0, 2), [{ reps: 12, kg: 20.5, cat: 7, sub: 1 }]]) {
        const bytes = strengthFile(sets)
        const old = await new FitParser({ force: true, mode: 'list' }).parseAsync(bytes.slice().buffer)
        expect(parseFit(fitParserShape(decodeFit(bytes)))).toEqual(parseFit(old))
      }
    }
  })
})

describe('daily vitals', () => {
  // 2026-11-02 in UTC: monitoring at noon and evening, resting HR, HRV, a night's sleep ending that morning.
  const day = Date.UTC(2026, 10, 2)
  const at = (h, m = 0) => fitTime(day + (h * 60 + m) * 60000)
  const monitoring = () => encodeFit([
    fileId(32),
    { global: 55, fields: [[253, 'uint32', at(12)], [5, 'enum', 6], [3, 'uint32', 4200]] },
    { global: 55, fields: [[253, 'uint32', at(18)], [5, 'enum', 6], [3, 'uint32', 8100]] },
    { global: 55, fields: [[253, 'uint32', at(18, 30)], [5, 'enum', 1], [3, 'uint32', 1500]] },
    { global: 55, fields: [[253, 'uint32', at(19)], [5, 'enum', 2], [3, 'uint32', 900]] },
    { global: 211, fields: [[253, 'uint32', at(20)], [0, 'uint8', 55], [1, 'uint8', 53]] },
    { global: 370, fields: [[253, 'uint32', at(8)], [0, 'uint16', 60 * 128], [1, 'uint16', 62 * 128]] },
    { global: 275, fields: [[253, 'uint32', at(0, 0) - 3600], [0, 'enum', 2]] },   // 23:00 light
    { global: 275, fields: [[253, 'uint32', at(2)], [0, 'enum', 3]] },             // 02:00 deep
    { global: 275, fields: [[253, 'uint32', at(3)], [0, 'enum', 1]] },             // 03:00 awake
    { global: 275, fields: [[253, 'uint32', at(3, 20)], [0, 'enum', 4]] },         // 03:20 rem
    { global: 275, fields: [[253, 'uint32', at(6, 30)], [0, 'enum', 1]] },         // 06:30 awake, the end
  ])

  it('steps, resting heart rate, HRV and sleep, one vital per day', () => {
    process.env.TZ = 'UTC'
    const { records } = fitRecords(monitoring())
    expect(records).toEqual([{ kind: 'vital', source: 'fit', d: '2026-11-02', steps: 9600, rhr: 53, hrv: 62, hrvKind: 'rmssd', sleepMin: 430 }])
  })

  it('reads the device local time when the file gives it', () => {
    process.env.TZ = 'UTC'
    const bytes = encodeFit([
      fileId(32),
      { global: 103, fields: [[253, 'uint32', at(23)], [0, 'uint32', at(23) + 3 * 3600]] },   // the watch is 3 h ahead
      { global: 55, fields: [[253, 'uint32', at(23)], [5, 'enum', 6], [3, 'uint32', 500]] },
    ])
    expect(fitRecords(bytes).records[0]).toMatchObject({ d: '2026-11-03', steps: 500 })
  })

  it('puts sleep on the watch\'s clock when the file gives it, keeping its length', () => {
    process.env.TZ = 'UTC'
    // 14:00 to 22:00 UTC is 23:00 to 07:00 on a watch 9 h ahead: the night ends on the 3rd there.
    const bytes = encodeFit([
      fileId(32),
      { global: 103, fields: [[253, 'uint32', at(14)], [0, 'uint32', at(14) + 9 * 3600]] },
      { global: 275, fields: [[253, 'uint32', at(14)], [0, 'enum', 2]] },
      { global: 275, fields: [[253, 'uint32', at(22)], [0, 'enum', 1]] },
    ])
    expect(fitRecords(bytes).records).toEqual([{ kind: 'vital', source: 'fit', d: '2026-11-03', sleepMin: 480 }])
  })

  it('a night across this device\'s clock change keeps its length, its stages shifted as one', () => {
    process.env.TZ = 'Europe/Zurich'
    // Clocks here go forward at 01:00 UTC on 29 March 2026; the watch says it is on UTC + 1 h.
    const t = iso => fitTime(Date.parse(iso))
    const bytes = encodeFit([
      fileId(32),
      { global: 103, fields: [[253, 'uint32', t('2026-03-28T22:00:00Z')], [0, 'uint32', t('2026-03-28T22:00:00Z') + 3600]] },
      { global: 275, fields: [[253, 'uint32', t('2026-03-28T22:00:00Z')], [0, 'enum', 2]] },
      { global: 275, fields: [[253, 'uint32', t('2026-03-28T23:30:00Z')], [0, 'enum', 3]] },
      { global: 275, fields: [[253, 'uint32', t('2026-03-29T02:00:00Z')], [0, 'enum', 4]] },
      { global: 275, fields: [[253, 'uint32', t('2026-03-29T05:00:00Z')], [0, 'enum', 1]] },
    ])
    expect(fitRecords(bytes).records).toEqual([{ kind: 'vital', source: 'fit', d: '2026-03-29', sleepMin: 420 }])
  })

  it('reads a timestamp_16 against the last full one', () => {
    process.env.TZ = 'UTC'
    const full = at(10)
    const bytes = encodeFit([
      fileId(32),
      { global: 55, fields: [[253, 'uint32', full], [5, 'enum', 6], [3, 'uint32', 100]] },
      { global: 55, fields: [[26, 'uint16', (full + 60000) & 0xFFFF], [5, 'enum', 6], [3, 'uint32', 700]] },
    ])
    const { records } = fitRecords(bytes)
    expect(records.map(r => [r.d, r.steps])).toEqual([['2026-11-02', 100], ['2026-11-03', 700]])
  })

  it('chains each timestamp_16 from the one before it, not only from the last full one', () => {
    process.env.TZ = 'UTC'
    const full = at(10)
    // 50,000 s apart each (under the 65,536 s one timestamp_16 can span): the later ones lie further
    // than that from the full one, so each has to be read against the one before it.
    const step = 50000
    const r16 = (k, steps) => ({ global: 55, fields: [[26, 'uint16', (full + k * step) & 0xFFFF], [5, 'enum', 6], [3, 'uint32', steps]] })
    const bytes = encodeFit([
      fileId(32),
      { global: 55, fields: [[253, 'uint32', full], [5, 'enum', 6], [3, 'uint32', 100]] },
      r16(1, 700), r16(2, 900), r16(3, 1100),
    ])
    const { records } = fitRecords(bytes)
    expect(records.map(r => [r.d, r.steps])).toEqual([['2026-11-02', 700], ['2026-11-03', 900], ['2026-11-04', 1100]])
  })
})

describe('session length', () => {
  it('counts the moving time, not the time paused at a light', () => {
    const T = fitTime(T0)
    const s = { global: 18, fields: [[253, 'uint32', T + 3600], [2, 'uint32', T], [5, 'enum', 1], [7, 'uint32', 3600000], [8, 'uint32', 1800000], [9, 'uint32', 500000]] }
    const [r] = fitRecords(encodeFit([fileId(), s])).records
    expect(r.durS).toBe(1800)
  })
})

describe('a scale', () => {
  it('a weigh-in with body fat', () => {
    process.env.TZ = 'UTC'
    const t = fitTime(Date.UTC(2026, 10, 2, 6, 45))
    const { records } = fitRecords(encodeFit([fileId(9), { global: 30, fields: [[253, 'uint32', t], [0, 'uint16', 8012], [1, 'uint16', 1840]] }]))
    expect(records).toEqual([
      { kind: 'weight', source: 'fit', d: '2026-11-02', at: '06:45', kg: 80.12 },
      { kind: 'bodyFat', source: 'fit', d: '2026-11-02', pct: 18.4 },
    ])
  })
})

describe('what it cannot read', () => {
  it('says so for bytes that are not FIT', () => {
    expect(fitRecords(new TextEncoder().encode('hello')).error).toBe('unrecognised')
  })

  it('a FIT file with nothing it knows is no records', () => {
    expect(fitRecords(encodeFit([fileId(2)])).records).toEqual([])
  })
})
