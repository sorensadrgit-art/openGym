// Garmin strength workouts from a .fit activity file (O9). The files here are written with
// lib/fit-export.js, whose output is checked against the FIT protocol by its own decoder test,
// and read back with lib/fit-decode.js, the reader the import uses (lib/fit-health.test.js checks
// it reads them as fit-file-parser did). A real watch file is the
// acceptance test still to come (docs/roadmap, D5).
import { describe, it, expect, afterEach } from 'vitest'
import { encodeFit, workoutFit, fitTime } from './fit-export.js'
import { isFitBytes, fitExerciseName, readFitFile, parseFit } from './import-fit.js'
import { FIT_EXERCISE_NAMES } from './fit-exercise-names.js'
import { matchExercise } from './import-csv.js'

const TZ = process.env.TZ
afterEach(() => { process.env.TZ = TZ })
const inTz = (tz, fn) => { process.env.TZ = tz; return fn() }
const hhmm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') }
const sub = (cat, name) => FIT_EXERCISE_NAMES[cat].split(' ').indexOf(name)
const CAT = { benchPress: 0, plank: 19, squat: 28, unknown: 65534 }

// 2026-11-01 17:00 UTC: a bench press workout as openGym exports it, two sets ticked 3 min apart.
const T0 = Date.UTC(2026, 10, 1, 17, 0)
const BENCH = { n: 'Barbell Bench Press', tg: 'pectorals', bp: 'chest' }
const exported = (unit = 'kg') => workoutFit({
  id: 'w1', d: '2026-11-01', start: T0, end: T0 + 30 * 60000,
  entries: [{ id: 'bench', sets: [{ w: 60, r: 5, done: true, at: T0 + 120000 }, { w: 62.5, r: 5, done: true, at: T0 + 300000 }] }],
}, { unit, exOf: () => BENCH })

// A file the way a watch writes one: sets with a category and its subtype, rests between them.
function watchFile(sets, { start = T0, sessionMs = 20 * 60000 } = {}) {
  const T = fitTime(start)
  const msgs = [{ global: 0, fields: [[0, 'enum', 4], [1, 'uint16', 1], [2, 'uint16', 3415], [3, 'uint32z', 7], [4, 'uint32', T]] }]
  let t = T
  sets.forEach((s, i) => {
    const len = s.sec ?? 30
    msgs.push({ global: 225, fields: [
      [254, 'uint32', t + len], [0, 'uint32', len * 1000], [3, 'uint16', s.reps], [4, 'uint16', s.kg != null ? s.kg * 16 : undefined],
      [5, 'uint8', s.rest ? 0 : 1], [6, 'uint32', t], [7, 'uint16', s.cat], [8, 'uint16', s.sub], [10, 'uint16', i],
    ] })
    t += len
  })
  msgs.push({ global: 18, fields: [[254, 'uint16', 0], [253, 'uint32', T + sessionMs / 1000], [2, 'uint32', T],
    [5, 'enum', 10], [6, 'enum', 20], [7, 'uint32', sessionMs], [8, 'uint32', sessionMs]] })
  return encodeFit(msgs)
}

describe('telling a FIT file', () => {
  it('knows a .fit file by its header', () => {
    expect(isFitBytes(exported())).toBe(true)
    expect(isFitBytes(new TextEncoder().encode('Date,Exercise,Reps\n2026-01-01,Squat,5\n'))).toBe(false)
    expect(isFitBytes(new Uint8Array(0))).toBe(false)
  })

  it('says it cannot read bytes that are not a FIT file', async () => {
    expect(await readFitFile(new TextEncoder().encode('not a fit file at all').buffer)).toEqual({ error: 'unrecognised' })
  })

  it('says a file cut off inside its records is damaged, rather than importing the sets before the cut', async () => {
    const bytes = exported()
    expect(await readFitFile(bytes.slice(0, Math.floor(bytes.length * 0.45)).buffer)).toEqual({ error: 'truncated' })
  })
})

describe('naming a FIT exercise', () => {
  it('reads the subtype from its category, then the category, then says it is unknown', () => {
    expect(fitExerciseName(['bench_press'], [sub('bench_press', 'barbell_bench_press')])).toBe('Barbell bench press')
    expect(fitExerciseName(['squat'], [sub('squat', 'barbell_front_squat')])).toBe('Barbell front squat')
    expect(fitExerciseName(['bench_press'], [9999])).toBe('Bench press')
    expect(fitExerciseName(['bench_press'], undefined)).toBe('Bench press')
    expect(fitExerciseName([null], [3])).toBe('Unknown exercise')
    expect(fitExerciseName(undefined, undefined)).toBe('Unknown exercise')
  })
})

describe('reading a Garmin strength workout', () => {
  it('reads openGym\'s own export back: one workout, its sets, no rests', async () => {
    const fit = await readFitFile(exported().buffer)
    const p = inTz('Europe/Zurich', () => parseFit(fit, { unit: 'kg' }))
    expect(p.source).toBe('Garmin')
    expect(p.workouts).toHaveLength(1)
    const [w] = p.workouts
    expect(w.d).toBe('2026-11-01')
    expect(hhmm(w.start)).toBe('18:00')
    expect(w.end - w.start).toBe(30 * 60000)
    expect(w.entries).toHaveLength(1)
    // The exporter writes the category alone, so the set is a "Bench press" (no subtype).
    expect(w.entries[0].sets.map(s => [s.w, s.r])).toEqual([[60, 5], [62.5, 5]])
    expect(p.sets).toBe(2)
  })

  it('names each set by its subtype and matches it to the catalogue', async () => {
    const bytes = watchFile([
      { cat: CAT.benchPress, sub: sub('bench_press', 'barbell_bench_press'), reps: 8, kg: 80 },
      { rest: true, sec: 120 },
      { cat: CAT.benchPress, sub: sub('bench_press', 'barbell_bench_press'), reps: 6, kg: 85 },
      { rest: true, sec: 120 },
      { cat: CAT.squat, sub: sub('squat', 'barbell_front_squat'), reps: 5, kg: 70.5 },
    ])
    const p = parseFit(await readFitFile(bytes.buffer), { unit: 'kg' })
    const [w] = p.workouts
    const bench = matchExercise('barbell bench press'), front = matchExercise('barbell front squat')
    expect(bench).toBeTruthy()
    expect(front).toBeTruthy()
    expect(w.entries.map(e => e.id)).toEqual([bench, front])
    expect(w.entries[0].sets.map(s => [s.w, s.r])).toEqual([[80, 8], [85, 6]])
    expect(w.entries[1].sets[0]).toMatchObject({ w: 70.5, r: 5 })
    expect(p.matched).toBe(2)
  })

  it('keeps a timed set by its time, and a set with neither reps nor time is skipped', async () => {
    const bytes = watchFile([
      { cat: CAT.plank, sub: sub('plank', 'plank'), sec: 45 },
      { cat: CAT.squat, sub: sub('squat', 'squat'), sec: 0 },
      // A hold the watch could not name is still a hold, not a minute of cardio.
      { cat: CAT.unknown, sec: 30 },
    ])
    const p = parseFit(await readFitFile(bytes.buffer), { unit: 'kg' })
    const sets = p.workouts[0].entries.flatMap(e => e.sets)
    expect(sets).toHaveLength(2)
    expect(sets.map(s => s.sec)).toEqual([45, 30])
    expect(sets.every(s => s.min == null)).toBe(true)
    expect(p.skipped).toBe(1)
  })

  it('brings sets with no exercise under one name for you to choose', async () => {
    const bytes = watchFile([{ cat: CAT.unknown, reps: 10, kg: 20 }, { cat: CAT.unknown, reps: 10, kg: 20 }])
    const p = parseFit(await readFitFile(bytes.buffer), { unit: 'kg' })
    expect(p.workouts[0].entries).toHaveLength(1)
    expect(p.unmatchedNames).toEqual(['Unknown exercise'])
  })

  it('converts the kilograms FIT stores for a profile in pounds', async () => {
    const p = parseFit(await readFitFile(exported().buffer), { unit: 'lb' })
    expect(p.workouts[0].entries[0].sets[0].w).toBeCloseTo(132.3, 1)
  })

  it('finds nothing to import in an activity with no strength sets', async () => {
    const run = workoutFit({
      id: 'r', d: '2026-11-02', start: T0, end: T0 + 1800000,
      entries: [{ id: 'run', target: { mode: 'cardio' }, sets: [{ min: 30, km: 5, done: true, at: T0 + 1800000 }] }],
    }, { exOf: () => ({ n: 'Running', bp: 'cardio' }) })
    const p = parseFit(await readFitFile(run.buffer), { unit: 'kg' })
    expect(p.workouts).toEqual([])
  })
})
