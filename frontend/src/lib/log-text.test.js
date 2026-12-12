import { afterEach, describe, expect, it } from 'vitest'
import { readLogText, logTextEntries } from './log-text.js'
import { workoutText } from './workout-text.js'
import { convertExact, EXACT_STORE } from './units.js'
import { EXIDX } from './exercises.js'
import { _setLangState, exerciseNameFor } from './i18n-core.js'
import { setsDone, setsFromRows } from './history.js'
import { setKnownBands } from './bands.js'
import { fmtDate } from './format.js'
import de from '../exercise-names/de.js'
import deUi from '../locales/de.js'
import arUi from '../locales/ar.js'

const profile = (over = {}) => ({ unit: 'kg', workouts: [], routines: [], customEx: [], exWeights: {}, exAliases: {}, ...over })
const read = (text, S = profile(), opts) => readLogText(S, text, opts)
const exercises = r => r.items.filter(i => i.kind === 'exercise')
const reps = (w, r, n = 1) => Array.from({ length: n }, () => ({ w, r }))
const lb = w => convertExact(w, 'lb', 'kg', EXACT_STORE)
const kg = w => convertExact(w, 'kg', 'lb', EXACT_STORE)

describe('one exercise per line', () => {
  it('reads "Squat 140x5x3" as three sets of the catalogue squat', () => {
    const [squat] = exercises(read('Squat 140x5x3'))
    expect(squat).toMatchObject({ id: '0043', name: 'Squat', mode: 'reps', at: 0, text: 'Squat 140x5x3' })
    expect(squat.sets).toEqual(reps(140, 5, 3))
  })

  it('reads a list of sets after the name, with commas, a colon or × between', () => {
    const r = read('Bench 80x8, 80x7, 75x8\nDeadlift: 180×5; 200×3\nSquat 100x5,100x5,102,5x5')
    const [bench, dl, squat] = exercises(r)
    expect(bench.id).toBe('0025')
    expect(bench.sets).toEqual([{ w: 80, r: 8 }, { w: 80, r: 7 }, { w: 75, r: 8 }])
    expect(dl).toMatchObject({ id: '0032', name: 'Deadlift', sets: [{ w: 180, r: 5 }, { w: 200, r: 3 }] })
    // a comma with no space after it separates sets too, and is still a decimal comma inside one
    expect(squat.sets).toEqual([{ w: 100, r: 5 }, { w: 100, r: 5 }, { w: 102.5, r: 5 }])
  })

  it('reads bare numbers as reps on a bodyweight exercise, "+10x8" as added weight', () => {
    const [pull, dip] = exercises(read('Pull-up 10, 8, 7\nDips +10x8x2'))
    expect(pull).toMatchObject({ id: '0652', bodyweight: true, sets: [{ w: 0, r: 10 }, { w: 0, r: 8 }, { w: 0, r: 7 }] })
    expect(dip).toMatchObject({ id: '0814', sets: reps(10, 8, 2) })
  })

  it('stores the profile unit, converting a line that says kg or lb', () => {
    expect(exercises(read('Squat 225x5 lb\nBench 100kg x 5'))[0].sets).toEqual([{ w: lb(225), r: 5 }])
    expect(exercises(read('Squat 225x5 lb\nBench 100kg x 5'))[1].sets).toEqual([{ w: 100, r: 5 }])
    const inLb = exercises(read('Squat 225x5\nBench 100kg x 5\nBarbell row 60x10 (kg)', profile({ unit: 'lb' })))
    expect(inLb.map(e => e.sets[0].w)).toEqual([225, kg(100), kg(60)])
  })

  it('reads a failure mark, an effort and a drop-set', () => {
    const [bench] = exercises(read('Bench press 100x5 F, 100x5 (RIR 2), 100x5 @8, 100×8 ↘ 80×6'))
    expect(bench.sets).toEqual([
      { w: 100, r: 5, failure: true }, { w: 100, r: 5, rir: 2 }, { w: 100, r: 5, rpe: 8 },
      { w: 100, r: 8, type: 'dropset', drops: [{ w: 80, r: 6 }] },
    ])
  })

  it('reads timed holds as minutes and seconds', () => {
    const [plank] = exercises(read('Plank 0:45, 1:00 · 10'))
    expect(plank).toMatchObject({ id: '0463', mode: 'time', sets: [{ sec: 45, w: 0 }, { sec: 60, w: 10 }] })
  })

  it('reads sets x reps @ a weight with its unit, and @ alone as an effort', () => {
    const r = read('Squat 3x8 @ 60kg\nBench 3x8 @60 kg\nDeadlift 3 x 5 @ 135 lb\nBarbell row 2x10 @ 50 LBS\nOverhead press 60x5 @8')
    const [squat, bench, dl, row, ohp] = exercises(r)
    expect(squat).toMatchObject({ id: '0043', sets: reps(60, 8, 3) })
    expect(bench.sets).toEqual(reps(60, 8, 3))
    expect(dl.sets).toEqual(reps(lb(135), 5, 3))
    expect(row.sets).toEqual(reps(lb(50), 10, 2))
    expect(ohp.sets).toEqual([{ w: 60, r: 5, rpe: 8 }])
    // in a pound profile the weight stays as typed, and an effort can follow the weight
    expect(exercises(read('Squat 3x8 @ 135 lb @8', profile({ unit: 'lb' })))[0].sets).toEqual(Array(3).fill({ w: 135, r: 8, rpe: 8 }))
    // with no unit "@ 60" is an effort, and 60 is not one
    expect(read('Squat 3x8 @ 60').items[0].kind).not.toBe('exercise')
  })
})

describe('cardio, carries, rest-pause, sides and bands', () => {
  it('reads a run by its distance and time, by minutes, and by speed', () => {
    const r = read('Run 5 km 25:00\nWalking 30 min\nRun 20 min @ 9 km/h\nRun 3.1 mi 1:02:00')
    const [run, walk, steady, long] = exercises(r)
    expect(run).toMatchObject({ id: '0685', mode: 'cardio', sets: [{ min: 25, km: 5, speed: 12 }] })
    expect(walk).toMatchObject({ id: '2258', mode: 'cardio', sets: [{ min: 30, speed: 0 }] })
    expect(steady.sets).toEqual([{ min: 20, speed: 9 }])
    expect(long.sets[0]).toMatchObject({ min: 62, km: 4.989 })
  })

  it('says when a cardio line has no time, rather than guessing one', () => {
    const r = read('Run 5 km\nRun 100x5')
    expect(r.items.map(i => i.kind)).toEqual(['badsets', 'badsets'])
    expect(r.items[0]).toMatchObject({ id: '0685', cardio: true })
  })

  it('reads a carry as its distance and its load', () => {
    const [carry, sled] = exercises(read("Farmer's walk 40 m · 32, 40 m · 32\nPower sled push 20 m"))
    expect(carry).toMatchObject({ id: '2133', mode: 'distance', sets: [{ m: 40, w: 32 }, { m: 40, w: 32 }] })
    expect(sled).toMatchObject({ mode: 'distance', sets: [{ m: 20, w: 0 }] })
  })

  it('reads rest-pause bursts, the reps adding up to the set', () => {
    const [bench, pull] = exercises(read('Bench 60x10+4+2, 60x8\nPull-up 8+3+2'))
    expect(bench.sets).toEqual([
      { w: 60, r: 16, type: 'restpause', clusters: [{ r: 4, restSec: 15 }, { r: 2, restSec: 15 }] },
      { w: 60, r: 8 },
    ])
    expect(pull.sets).toEqual([{ w: 0, r: 13, type: 'restpause', clusters: [{ r: 3, restSec: 15 }, { r: 2, restSec: 15 }] }])
  })

  it('reads sets per side, and each side on its own', () => {
    const r = read('Lunge 20x10x3 per side\nLunge 20x8 each side\nDumbbell one arm bent-over row L 20×10 · R 20×8', profile(), { picks: { 2: '0292' } })
    const [lunge, again, row] = exercises(r)
    expect(lunge).toMatchObject({ id: '0054', side: true, sets: reps(20, 10, 3) })
    expect(again).toMatchObject({ side: true, sets: [{ w: 20, r: 8 }] })
    expect(row.sets).toEqual([{ w: 20, r: 18, sides: { L: { w: 20, r: 10, done: true }, R: { w: 20, r: 8, done: true } } }])
    const entries = logTextEntries(profile(), r.items)
    // "per side" makes the exercise one logged per side, the reps on each side
    expect(entries[1].target.side).toBe(true)
    expect(entries[1].sets[0].sides).toMatchObject({ L: { w: 20, r: 8, done: true }, R: { w: 20, r: 8, done: true } })
    expect(entries[2].sets[0]).toMatchObject({ r: 18, done: true, sides: { L: { r: 10, done: true }, R: { r: 8, done: true } } })
  })

  it('reads bands by the names you gave them', () => {
    const S = profile({ bands: [{ id: 'b-red', name: 'Red', color: '#eb5757' }, { id: 'b-yel', name: 'Yellow', color: '#f2c94c' }] })
    const r = read('Band pull-apart 15 × Red + Yellow, 12 × red\nSquat 60×10 + Red\nBand pull-apart 15 × Purple', S)
    const [apart, squat, unknown] = r.items
    expect(apart).toMatchObject({ kind: 'exercise', id: '1503', sets: [{ w: 0, r: 15, bands: ['b-red', 'b-yel'] }, { w: 0, r: 12, bands: ['b-red'] }] })
    expect(squat).toMatchObject({ kind: 'exercise', sets: [{ w: 60, r: 10, bands: ['b-red'] }] })
    // a band you do not have is not made up: the line is not understood
    expect(unknown.kind).toBe('unknown')
    const entries = logTextEntries(S, [apart, squat])
    expect(entries[0].sets.map(s => s.bands)).toEqual([['b-red', 'b-yel'], ['b-red']])
    expect(entries[1].sets[0]).toMatchObject({ w: 60, r: 10, bands: ['b-red'], done: true })
  })

  it('a note that ends in a distance or a time stays a note', () => {
    const r = read('Squat 100x5\nfelt easy for 30 min')
    expect(exercises(r)[0].note).toBe('felt easy for 30 min')
  })

  it('a note that ends in seconds stays a note, keeping the sets around it', () => {
    const r = read('Squat 100x5\nRest 30 seconds\n* belt on\n100x4')
    const [squat] = exercises(r)
    expect(squat.sets).toEqual([{ w: 100, r: 5 }, { w: 100, r: 4 }])
    expect(squat.note).toBe('Rest 30 seconds\nbelt on')
    expect(r.items.some(i => i.name === 'Rest')).toBe(false)
    expect(logTextEntries(profile(), r.items).map(e => e.id)).toEqual(['0043'])
  })
})

describe('what was not understood is said, and nothing is guessed', () => {
  it('says a name matched nothing, and takes the exercise the person picks', () => {
    const r = read('Zzyzx frobnicate 80x8\nSquat 100x5')
    expect(r.items[0]).toMatchObject({ kind: 'nomatch', name: 'Zzyzx frobnicate', at: 0 })
    const picked = read('Zzyzx frobnicate 80x8\nSquat 100x5', profile(), { picks: { 0: '0025' } })
    expect(picked.items[0]).toMatchObject({ kind: 'exercise', id: '0025', picked: true, sets: [{ w: 80, r: 8 }] })
    // a pick made for one name does not carry over to another name typed on that line
    const moved = read('Squat 100x5\nZzyzx frobnicate 80x8', profile(), { picks: { 0: { id: '0025', name: 'Zzyzx frobnicate' } } })
    expect(moved.items.map(i => [i.kind, i.id])).toEqual([['exercise', '0043'], ['nomatch', undefined]])
  })

  it('keeps the note under a name that matched nothing, shown until an exercise is picked (browser check)', () => {
    const r = read('Flibbertigibbet 50x5\n* rest was short\nSquat 100x5')
    expect(r.items[0]).toMatchObject({ kind: 'nomatch', name: 'Flibbertigibbet', note: 'rest was short' })
    const picked = read('Flibbertigibbet 50x5\n* rest was short\nSquat 100x5', profile(), { picks: { 0: '0025' } })
    expect(picked.items[0]).toMatchObject({ kind: 'exercise', id: '0025', note: 'rest was short' })
  })

  it('says when several exercises share the name', () => {
    const S = profile({ customEx: [{ id: 'c1', n: 'Cable thing', custom: true, bp: 'back' }, { id: 'c2', n: 'Cable thing', custom: true, bp: 'chest' }] })
    const [item] = read('Cable thing 20x10', S).items
    expect(item).toMatchObject({ kind: 'several', candidates: ['c1', 'c2'] })
  })

  it('says when sets do not fit the exercise, and when a line is not understood at all', () => {
    // sets with no exercise above them, bare reps on a loaded squat, a set cut short, a name alone
    const r = read('80x8\nSquat 10, 8\nSquat 140x\nLeg press\n\nBench 80x8')
    expect(r.items.map(i => i.kind)).toEqual(['unknown', 'badsets', 'unknown', 'nosets', 'exercise'])
    expect(r.items[1]).toMatchObject({ id: '0043', bodyweight: false })
  })

  it('matches the person\'s own exercises and the other names they gave one', () => {
    const S = profile({ customEx: [{ id: 'c1', n: 'Landmine thing', custom: true, bp: 'back' }], exAliases: { '0043': ['Kniebeuge'] } })
    expect(exercises(read('Landmine thing 40x10\nKniebeuge 100x5', S)).map(e => e.id)).toEqual(['c1', '0043'])
  })

  it('an exact name wins over a looser match', () => {
    expect(exercises(read('Pull up 8'))[0].id).toBe('0652')
    expect(exercises(read('Chin-up 8'))[0].id).toBe('1326')
  })
})

describe('notes, supersets and the heading', () => {
  it('keeps a note under its exercise, a closing block as the workout note, the heading as the name', () => {
    const r = read('Monday push\nsomething else\n\nBench 80x8\nnarrower grip\n\nGood session overall.')
    expect(r.name).toBe('Monday push')
    expect(r.items.map(i => i.kind)).toEqual(['name', 'skipped', 'exercise', 'note'])
    expect(exercises(r)[0].note).toBe('narrower grip')
    expect(r.note).toBe('Good session overall.')
  })

  it('groups the exercises under a Superset line', () => {
    const r = read('Superset\nDumbbell curl 12x10\nBench 80x8\n\nSquat 100x5')
    const [curl, bench, squat] = exercises(r)
    expect(curl.sg).toBeTruthy()
    expect(bench.sg).toBe(curl.sg)
    expect(squat.sg).toBeUndefined()
  })
})

describe('Traindown', () => {
  it('reads movements, load reps sets, bodyweight, failures, the unit and notes', () => {
    const r = read([
      '@ 2026-12-01 6pm',
      '# unit: lbs',
      '# bw: 180',
      'Squat:',
      '  225 5r 3s',
      '  245 3r',
      'Pull-up: bw 10r 2s',
      '  * felt good',
      'Dips: bw+25 8r 2s 1f',
      'Bench press: 135 10r 135 8r',
    ].join('\n'))
    const [squat, pull, dips, bench] = exercises(r)
    expect(squat).toMatchObject({ id: '0043', sets: [...reps(lb(225), 5, 3), { w: lb(245), r: 3 }] })
    expect(pull).toMatchObject({ id: '0652', sets: reps(0, 10, 2), note: 'felt good' })
    expect(dips.sets).toEqual([{ w: lb(25), r: 8 }, { w: lb(25), r: 8, failure: true }])
    expect(bench.sets).toEqual([{ w: lb(135), r: 10 }, { w: lb(135), r: 8 }])
    // the date line and metadata other than the unit are left out, and said so
    expect(r.items.filter(i => i.kind === 'skipped').map(i => i.text)).toEqual(['@ 2026-12-01 6pm', '# bw: 180'])
  })

  it('pairs a "+" movement with the one before it', () => {
    const [curl, bench, squat] = exercises(read('Dumbbell curl: 12 10r\n+ Bench press: 80 8r\nSquat: 100 5r'))
    expect(curl.sg).toBeTruthy()
    expect(bench).toMatchObject({ id: '0025', sg: curl.sg })
    expect(squat.sg).toBeUndefined()
  })

  it('takes a load with no reps as one rep, as the format says', () => {
    expect(exercises(read('Deadlift:\n  405'))[0].sets).toEqual([{ w: 405, r: 1 }])
  })
})

describe('Copy as text reads back', () => {
  const S = profile()
  const w = {
    id: 'w1', d: '2026-09-03', start: 0, end: 58 * 60000, name: 'Push', vol: 0, note: 'Felt strong.',
    entries: [
      { id: '0025', target: { id: '0025', mode: 'reps' }, note: 'narrower grip', sets: [
        { w: 40, r: 8, done: true, phase: 'warmup' },
        { w: 60, r: 8, done: true },
        { w: 62.5, r: 6, done: true, failure: true },
        { w: 60, r: 6, done: true, type: 'dropset', drops: [{ w: 45, r: 6 }] },
        { w: 50, r: 10, done: true, rir: 2 },
      ] },
      { id: '0294', sg: 'sg1', target: { id: '0294', mode: 'reps', dbLoad: 'each' }, sets: [{ w: 12, r: 10, done: true }] },
      { id: '0652', sg: 'sg1', target: { id: '0652', mode: 'reps', bodyweight: true }, sets: [{ w: 0, r: 10, done: true }, { w: 10, r: 6, done: true }] },
      { id: '0463', target: { id: '0463', mode: 'time', bodyweight: true }, sets: [{ sec: 45, w: 0, done: true }] },
    ],
  }
  const nameOf = e => exerciseNameFor(EXIDX[e.id])
  afterEach(() => _setLangState('en', {}, null, null))

  const roundTrip = () => {
    const text = workoutText(w, { unit: 'kg', nameOf, state: S })
    const r = read(text, S)
    expect(r.items.filter(i => !['exercise', 'name', 'skipped', 'note'].includes(i.kind))).toEqual([])
    return r
  }

  it('gives back the exercises, sets, supersets, notes and name', () => {
    const r = roundTrip()
    expect(r.name).toBe('Push')
    expect(r.note).toBe('Felt strong.')
    const [bench, curl, pull, plank] = exercises(r)
    expect(bench).toMatchObject({ id: '0025', note: 'narrower grip' })
    expect(bench.sets).toEqual([
      { w: 60, r: 8 }, { w: 62.5, r: 6, failure: true }, { w: 60, r: 6, type: 'dropset', drops: [{ w: 45, r: 6 }] }, { w: 50, r: 10, rir: 2 },
    ])
    expect(curl).toMatchObject({ id: '0294', dbLoad: 'each', sets: [{ w: 12, r: 10 }] })
    expect(pull).toMatchObject({ id: '0652', sets: [{ w: 0, r: 10 }, { w: 10, r: 6 }] })
    expect(curl.sg).toBeTruthy()
    expect(pull.sg).toBe(curl.sg)
    expect(plank).toMatchObject({ id: '0463', mode: 'time', sets: [{ sec: 45, w: 0 }] })
  })

  // The heading's second line is the app's own facts (duration, volume, body weight): read and
  // dropped without a word, never a note, a name or an exercise, in whatever language it was copied.
  const factsOf = text => text.split('\n')[1]
  const silent = (wk, S0 = S) => {
    const text = workoutText(wk, { unit: S0.unit || 'kg', nameOf, state: S0 })
    const r = read(text, S0)
    expect(r.items.some(i => i.text === factsOf(text) || i.text?.includes(factsOf(text)))).toBe(false)
    expect(r.items.filter(i => !['exercise', 'name', 'note'].includes(i.kind))).toEqual([])
    expect(r.note).toBe(wk.note || '')
    return r
  }

  it('drops the facts line of the heading without a word', () => {
    expect(silent(w).name).toBe('Push')
    // over an hour, with a body weight
    expect(exercises(silent({ ...w, end: 75 * 60000, bw: 80.5 }))).toHaveLength(4)
    // an import without a clock has the volume alone, and a profile in lb
    silent({ ...w, start: 0, end: 0 }, profile({ unit: 'lb' }))
    // a big volume, with a thousands separator
    silent({ ...w, vol: 12345.5 })
  })

  it('drops the facts line in the language it was copied in', () => {
    _setLangState('de', deUi, null, de, false)
    expect(silent({ ...w, end: 75 * 60000, bw: 80.5, vol: 12345.5 }).name).toBe('Push')
    _setLangState('ar', arUi, null, null, false)
    expect(silent({ ...w, end: 75 * 60000, bw: 80.5, vol: 12345.5 }).name).toBe('Push')
  })

  it('a workout with no name reads its date as the date, not as the name', () => {
    const text = workoutText({ ...w, name: '' }, { unit: 'kg', nameOf, state: S })
    expect(text.split('\n')[0]).toBe(fmtDate('2026-09-03', true, true))
    const r = read(text, S)
    expect(r.name).toBeNull()
    expect(r.date).toBe('2026-09-03')
    expect(r.items[0]).toMatchObject({ kind: 'date', date: '2026-09-03', at: 0 })
    expect(exercises(r).map(e => e.id)).toEqual(['0025', '0294', '0652', '0463'])
    // with a name, the name is the name and the date is still read
    const named = roundTrip()
    expect(named).toMatchObject({ name: 'Push', date: '2026-09-03' })
  })

  it('reads a date in the language it was copied in, and an ISO date', () => {
    _setLangState('de', {}, null, de, false)
    const text = workoutText({ ...w, name: '' }, { unit: 'kg', nameOf, state: S })
    expect(read(text, S)).toMatchObject({ name: null, date: '2026-09-03' })
    _setLangState('en', {}, null, null)
    expect(read('2026-09-03\n\nSquat 100x5')).toMatchObject({ name: null, date: '2026-09-03' })
    // a name that only has a year in it is still a name
    expect(read('Block 2026\n\nSquat 100x5')).toMatchObject({ name: 'Block 2026', date: null })
  })

  it('a second workout in the text is not merged into the first, and says so', () => {
    const one = workoutText(w, { unit: 'kg', nameOf, state: S })
    const two = workoutText({ ...w, name: '', d: '2026-09-05' }, { unit: 'kg', nameOf, state: S })
    const r = read(one + '\n\n' + two, S)
    expect(exercises(r)).toHaveLength(4)
    const later = r.items.filter(i => i.kind === 'later')
    expect(later).toHaveLength(1)
    expect(later[0].text.split('\n')[0]).toBe(fmtDate('2026-09-05', true, true))
    expect(later[0].text).toContain('Superset')
    expect(r.note).toBe('Felt strong.')
    // a second Traindown date too
    const td = read('@ 2026-12-01\nSquat: 100 5r\n\n@ 2026-12-03\nBench press: 80 8r')
    expect(td.items.map(i => i.kind)).toEqual(['skipped', 'exercise', 'later'])
  })

  it('gives back cardio, carries, rest-pause, sides and bands', () => {
    const bands = [{ id: 'b-red', name: 'Red', color: '#eb5757' }]
    const S2 = profile({ bands })
    setKnownBands(bands)
    const more = {
      ...w, entries: [
        { id: '0685', target: { id: '0685', mode: 'cardio' }, sets: [{ min: 25, speed: 12, km: 5, done: true }, { min: 10, speed: 8.5, done: true }] },
        { id: '2133', target: { id: '2133', mode: 'distance' }, sets: [{ m: 40, w: 32, done: true }] },
        { id: '0025', target: { id: '0025', mode: 'reps' }, sets: [{ w: 60, r: 16, done: true, type: 'restpause', clusters: [{ r: 4, restSec: 15 }, { r: 2, restSec: 15 }] }] },
        { id: '0292', target: { id: '0292', mode: 'reps', side: true }, sets: [{ w: 20, r: 18, done: true, sides: { L: { w: 20, r: 10, done: true }, R: { w: 20, r: 8, done: true } } }] },
        { id: '1503', target: { id: '1503', mode: 'reps' }, sets: [{ w: 0, r: 15, done: true, bands: ['b-red'] }] },
      ],
    }
    try {
      const r = read(workoutText(more, { unit: 'kg', nameOf, state: S2 }), S2, { picks: {} })
      const left = r.items.filter(i => !['exercise', 'name', 'skipped', 'note'].includes(i.kind))
      // the one-arm row's name is the catalogue's twice over: picked by hand, the rest reads back
      expect(left.map(i => [i.kind, i.name])).toEqual([['several', 'Dumbbell One Arm Bent-Over Row']])
      const [run, carry, bench, apart] = exercises(r)
      expect(run).toMatchObject({ mode: 'cardio', sets: [{ min: 25, km: 5, speed: 12 }, { min: 10, speed: 8.5 }] })
      expect(carry).toMatchObject({ mode: 'distance', sets: [{ m: 40, w: 32 }] })
      expect(bench.sets).toEqual(more.entries[2].sets.map(({ done, ...s }) => s))
      expect(apart.sets).toEqual([{ w: 0, r: 15, bands: ['b-red'] }])
      const at = left[0].at
      const [, , , row] = exercises(read(workoutText(more, { unit: 'kg', nameOf, state: S2 }), S2, { picks: { [at]: '0292' } }))
      expect(row.sets).toEqual([{ w: 20, r: 18, sides: { L: { w: 20, r: 10, done: true }, R: { w: 20, r: 8, done: true } } }])
    } finally { setKnownBands([]) }
  })

  it('reads back in the language it was copied in', () => {
    _setLangState('de', {}, null, de, false)
    const [bench] = exercises(roundTrip())
    expect(bench.id).toBe('0025')
    expect(bench.name).toBe('Bankdrücken mit Langhantel')
  })
})

describe('the entries a backfilled session opens with', () => {
  it('are ordinary session entries, every set ticked', () => {
    // the catalogue has two one-arm rows by this name: the person picked one
    const r = read('Bench 80x8, 80x7\nDumbbell curl 12 each x 10\nPull-up 10, 8\nPlank 0:45\nDumbbell one arm bent-over row 20x10', profile(), { picks: { 4: '0292' } })
    const entries = logTextEntries(profile(), r.items)
    expect(entries.map(e => e.id)).toEqual(['0025', '0294', '0652', '0463', '0292'])
    expect(entries[0].sets).toEqual([{ w: 80, r: 8, done: true }, { w: 80, r: 7, done: true }])
    expect(entries[0].topW).toBe(80)
    expect(entries[0].target).toMatchObject({ mode: 'reps' })
    expect(entries[1].target.dbLoad).toBe('each')
    expect(entries[2].sets).toEqual([{ w: 0, r: 10, done: true }, { w: 0, r: 8, done: true }])
    expect(entries[3]).toMatchObject({ target: { mode: 'time' }, sets: [{ sec: 45, w: 0, done: true }] })
    // a one-arm exercise is logged per side, the reps on each side
    expect(entries[4].sets[0].sides).toMatchObject({ L: { w: 20, r: 10, done: true }, R: { w: 20, r: 10, done: true } })
    // seven sets, the one-arm row's counting once per side, as a set ticked on the screen does
    expect(setsDone({ entries })).toBe(8)
    expect(entries.every(e => e.sets.every(x => x.done))).toBe(true)
  })

  it('leave out every line that is not a matched exercise with sets', () => {
    const r = read('Squat 10\nZzyzx frobnicate 80x8\nBench 80x8')
    expect(logTextEntries(profile(), r.items).map(e => e.id)).toEqual(['0025'])
  })

  it('carry the note and the superset', () => {
    const r = read('Superset\nDumbbell curl 12x10\nnarrow\nBench 80x8')
    const [curl, bench] = logTextEntries(profile(), r.items)
    expect(curl.note).toBe('narrow')
    expect(curl.sg).toBe(bench.sg)
  })
})

describe('the date the text names (A03)', () => {
  const TODAY = '2026-12-09'
  afterEach(() => _setLangState('en', {}, null, null))

  it('proposes an explicit ISO date as the workout date', () => {
    expect(read('2026-09-03\n\nSquat 100x5', profile(), { today: TODAY }))
      .toMatchObject({ date: '2026-09-03', proposedDate: '2026-09-03', dateConflict: null, dateInFuture: false })
  })

  it('proposes a localized date, in the language it was copied in', () => {
    _setLangState('de', {}, null, de, false)
    const head = fmtDate('2026-09-03', true, true)
    expect(read(head + '\n\nSquat 100x5', profile(), { today: TODAY }))
      .toMatchObject({ date: '2026-09-03', proposedDate: '2026-09-03', dateConflict: null })
  })

  it('proposes nothing when the text names no date', () => {
    expect(read('Push day\n\nSquat 100x5', profile(), { today: TODAY }))
      .toMatchObject({ name: 'Push day', date: null, proposedDate: null, dateConflict: null })
  })

  it('proposes nothing for an invalid date, which stays a name', () => {
    expect(read('Gym 2026-13-40\n\nSquat 100x5', profile(), { today: TODAY }))
      .toMatchObject({ name: 'Gym 2026-13-40', date: null, proposedDate: null })
  })

  it('proposes nothing for a future date, and says it is one', () => {
    const r = read('2026-09-03\n\nSquat 100x5', profile(), { today: '2026-09-01' })
    expect(r.date).toBe('2026-09-03')
    expect(r.dateInFuture).toBe(true)
    expect(r.proposedDate).toBeNull()
  })

  it('proposes nothing when the text names two different days', () => {
    const r = read('Push · ' + fmtDate('2026-09-03', true, true) + '\n' + fmtDate('2026-09-05', true, true) + '\n\nSquat 100x5', profile(), { today: TODAY })
    expect(r.date).toBe('2026-09-03')
    expect(r.dateConflict).toEqual(['2026-09-03', '2026-09-05'])
    expect(r.proposedDate).toBeNull()
    // the lines themselves read as before: a name, then a date
    expect(r.items.slice(0, 2).map(i => i.kind)).toEqual(['name', 'date'])
  })

  it('reads localized dates on daylight-saving boundaries as the day they name', () => {
    // the EU spring forward and fall back in 2026, read in German
    _setLangState('de', {}, null, de, false)
    for (const iso of ['2026-03-29', '2026-10-25']) {
      const r = read(fmtDate(iso, true, true) + '\n\nSquat 100x5', profile(), { today: '2026-12-31' })
      expect(r.date, iso).toBe(iso)
      expect(r.proposedDate, iso).toBe(iso)
    }
    // the US spring forward and fall back, read in English
    _setLangState('en', {}, null, null)
    for (const iso of ['2026-03-08', '2026-11-01']) {
      const r = read(fmtDate(iso, true, true) + '\n\nSquat 100x5', profile(), { today: '2026-12-31' })
      expect(r.date, iso).toBe(iso)
      expect(r.proposedDate, iso).toBe(iso)
    }
  })
})

describe('timed holds per side and durations in words (A04)', () => {
  it('reads "Side plank, 30 seconds per side"', () => {
    const [plank] = exercises(read('Side plank, 30 seconds per side'))
    expect(plank).toMatchObject({ id: '0715', mode: 'time', side: true, sets: [{ sec: 30, w: 0 }] })
  })

  it('reads "Single-leg balance, 45 seconds each side"', () => {
    // the name is several exercises: the person picked one, the duration reads on it
    const [bal] = exercises(read('Single-leg balance, 45 seconds each side', profile(), { picks: { 0: '5975' } }))
    expect(bal).toMatchObject({ id: '5975', mode: 'time', side: true, sets: [{ sec: 45, w: 0 }] })
  })

  it('reads "Isometric hold, 3 sets of 20 seconds"', () => {
    const [hold] = exercises(read('Isometric hold, 3 sets of 20 seconds', profile(), { picks: { 0: '9325' } }))
    expect(hold).toMatchObject({ id: '9325', mode: 'time', sets: [{ sec: 20, w: 0 }, { sec: 20, w: 0 }, { sec: 20, w: 0 }] })
    expect(hold.side).toBeUndefined()
  })

  it('reads a clock hold per side in every supported side writing', () => {
    for (const mark of ['per side', 'each side', '/side']) {
      const [plank] = exercises(read(`Side plank 0:30 ${mark}`))
      expect(plank, mark).toMatchObject({ id: '0715', mode: 'time', side: true, sets: [{ sec: 30, w: 0 }] })
    }
    // with a load, as Copy as text writes it
    const [loaded] = exercises(read('Side plank 1:00 · 10 per side'))
    expect(loaded).toMatchObject({ mode: 'time', side: true, sets: [{ sec: 60, w: 10 }] })
  })

  it('reads each side on its own ("L 0:30 · R 0:45")', () => {
    const [plank] = exercises(read('Side plank L 0:30 · R 0:45'))
    expect(plank).toMatchObject({ mode: 'time', side: true })
    expect(plank.sets).toEqual([{ sec: 30, w: 0, side: 'L' }, { sec: 45, w: 0, side: 'R' }])
  })

  it('opens per-side holds as left and right rows, the way the session stores them', () => {
    const r = read('Side plank, 30 seconds per side\nSide plank L 0:30 · R 0:45')
    const [marked, split] = logTextEntries(profile(), r.items)
    expect(marked.target.side).toBe(true)
    expect(marked.sets).toEqual([
      { sec: 30, w: 0, done: true, side: 'L' }, { sec: 30, w: 0, done: true, side: 'R' },
    ])
    // sides written out keep their own durations
    expect(split.target.side).toBe(true)
    expect(split.sets).toEqual([
      { sec: 30, w: 0, done: true, side: 'L' }, { sec: 45, w: 0, done: true, side: 'R' },
    ])
  })

  it('Copy as text of per-side holds still reads back as holds', () => {
    const S = profile()
    const nameOf = e => exerciseNameFor(EXIDX[e.id])
    const w = {
      id: 'w1', d: '2026-09-03', start: 0, end: 60 * 60000, name: 'Core', vol: 0,
      entries: [{ id: '0715', target: { id: '0715', mode: 'time', side: true }, sets: [
        { sec: 30, w: 0, done: true, side: 'L' }, { sec: 30, w: 0, done: true, side: 'R' },
      ] }],
    }
    const [plank] = exercises(read(workoutText(w, { unit: 'kg', nameOf, state: S }), S))
    expect(plank).toMatchObject({ id: '0715', mode: 'time', sets: [{ sec: 30, w: 0 }, { sec: 30, w: 0 }] })
  })
})

describe('a band that is not one of yours, named (A04)', () => {
  const banded = () => profile({ bands: [{ id: 'b-red', name: 'Red', color: '#eb5757' }] })

  it('names the unfamiliar band instead of only saying the line was not understood', () => {
    const [item] = read('Band pull-apart 15 × Purple', banded()).items
    expect(item).toMatchObject({ kind: 'unknown', bandNames: ['Purple'] })
    expect(item).not.toHaveProperty('bands')
  })

  it('names only the unfamiliar ones when mixed with yours', () => {
    const [item] = read('Band pull-apart 15 × Red + Purple', banded()).items
    expect(item).toMatchObject({ kind: 'unknown', bandNames: ['Purple'] })
  })

  it('names the band on a loaded set too ("Squat 60×10 + Purple")', () => {
    const [item] = read('Squat 60×10 + Purple', banded()).items
    expect(item).toMatchObject({ kind: 'unknown', bandNames: ['Purple'] })
  })

  it('names the band on a sets line under its exercise', () => {
    const r = read('Band pull-apart\n15 × Purple', banded())
    expect(r.items.map(i => i.kind)).toEqual(['nosets', 'unknown'])
    expect(r.items[1]).toMatchObject({ bandNames: ['Purple'] })
  })

  it('once added, the unfamiliar band logs with the rest, with no resistance invented', () => {
    const S = profile({ bands: [...banded().bands, { id: 'b-purple', name: 'Purple', color: '#9b51e0' }] })
    const [apart] = exercises(read('Band pull-apart 15 × Red + Purple', S))
    expect(apart.sets).toEqual([{ w: 0, r: 15, bands: ['b-red', 'b-purple'] }])
    const [entry] = logTextEntries(S, [apart])
    expect(entry.sets).toEqual([{ w: 0, r: 15, done: true, bands: ['b-red', 'b-purple'] }])
  })

  it('a note that only looks band-shaped stays a note', () => {
    const r = read('Squat 100x5\ndid 3 + paused', banded())
    expect(exercises(r)[0].note).toBe('did 3 + paused')
  })
})

describe('several sessions in one text (A05)', () => {
  const S = profile()
  const TODAY = '2026-12-31'
  const nameOf = e => exerciseNameFor(EXIDX[e.id])
  const wk = (over = {}) => ({
    id: 'w1', d: '2026-09-03', start: 0, end: 58 * 60000, name: 'Push', vol: 0, note: '',
    entries: [{ id: '0043', target: { id: '0043', mode: 'reps' }, sets: [{ w: 100, r: 5, done: true }] }],
    ...over,
  })
  const textOf = w => workoutText(w, { unit: 'kg', nameOf, state: S })

  it('a single session reads as one session, as before', () => {
    const r = read('Push day\n\nSquat 100x5', S)
    expect(r.sessions).toHaveLength(1)
    expect(r.sessions[0]).toMatchObject({ name: 'Push day', date: null, note: '' })
    expect(r.sessions[0].items).toEqual(r.items)
    expect(r.items.some(i => i.kind === 'later')).toBe(false)
  })

  it('two sessions on different dates read as two, never merged', () => {
    const r = read(textOf(wk({ note: 'Felt strong.' })) + '\n\n' + textOf(wk({
      id: 'w2', d: '2026-09-05', name: 'Pull', note: 'Tired.',
      entries: [{ id: '0025', target: { id: '0025', mode: 'reps' }, note: 'wide', sets: [{ w: 80, r: 8, done: true }] }],
    })), S, { today: TODAY })
    expect(r.sessions).toHaveLength(2)
    const [push, pull] = r.sessions
    expect(push).toMatchObject({ name: 'Push', date: '2026-09-03', note: 'Felt strong.', proposedDate: '2026-09-03' })
    expect(pull).toMatchObject({ name: 'Pull', date: '2026-09-05', note: 'Tired.', proposedDate: '2026-09-05' })
    expect(push.items.filter(i => i.kind === 'exercise').map(i => i.id)).toEqual(['0043'])
    expect(pull.items.filter(i => i.kind === 'exercise')).toEqual([expect.objectContaining({ id: '0025', note: 'wide', sets: [{ w: 80, r: 8 }] })])
    expect(pull.items.map(i => i.kind)).toEqual(['name', 'exercise', 'note'])
    // the top level stays as before: the first session, plus one later item
    expect(r.items.filter(i => i.kind === 'later')).toHaveLength(1)
    expect(exercises(r).map(e => e.id)).toEqual(['0043'])
  })

  it('two sessions on the same date stay two sessions', () => {
    const r = read(textOf(wk({ name: 'Morning' })) + '\n\n' + textOf(wk({ id: 'w2', name: 'Evening' })), S)
    expect(r.sessions).toHaveLength(2)
    expect(r.sessions.map(s => s.date)).toEqual(['2026-09-03', '2026-09-03'])
    expect(r.sessions.map(s => s.name)).toEqual(['Morning', 'Evening'])
  })

  it('two Traindown dates read as two sessions', () => {
    const r = read('@ 2026-12-01\nSquat: 100 5r\n\n@ 2026-12-03\nBench press: 80 8r')
    expect(r.sessions).toHaveLength(2)
    expect(r.sessions[0].items.map(i => i.kind)).toEqual(['skipped', 'exercise'])
    expect(r.sessions[1].items.map(i => i.kind)).toEqual(['skipped', 'exercise'])
    expect(r.sessions[1].items[1]).toMatchObject({ id: '0025', sets: [{ w: 80, r: 8 }] })
  })

  it('a session with nothing understood in it is still its own session', () => {
    const r = read('2026-09-03\n\nSquat 100x5\n\n2026-09-05\n\nblah blah 3x\n???', S, { today: TODAY })
    expect(r.sessions).toHaveLength(2)
    expect(r.sessions[0].items.some(i => i.kind === 'exercise')).toBe(true)
    expect(r.sessions[1]).toMatchObject({ date: '2026-09-05', proposedDate: '2026-09-05' })
    expect(r.sessions[1].items.some(i => i.kind === 'exercise')).toBe(false)
    // the good session is intact: nothing lost to the bad one
    expect(exercises(r).map(e => e.id)).toEqual(['0043'])
  })

  it('two identical sessions are both kept, never deduped silently', () => {
    const one = textOf(wk())
    const r = read(one + '\n\n' + one, S)
    expect(r.sessions).toHaveLength(2)
    expect(r.sessions[1].items.map(i => [i.kind, i.id])).toEqual(r.sessions[0].items.map(i => [i.kind, i.id]))
  })

  it('each session opens its own entries, as one session does', () => {
    const r = read('2026-09-03\n\nSquat 100x5\n\n2026-09-05\n\nBench 80x8', S)
    expect(logTextEntries(S, r.sessions[0].items).map(e => e.id)).toEqual(['0043'])
    expect(logTextEntries(S, r.sessions[1].items).map(e => e.id)).toEqual(['0025'])
  })

  it('an unknown band still starts the session, so the next date opens a new one', () => {
    const S2 = profile({ bands: [{ id: 'b-red', name: 'Red', color: '#eb5757' }] })
    const r = read('2026-09-03\nBand pull-apart 15 \u00d7 Purple\n2026-09-05\nSquat 100x5', S2, { today: TODAY })
    expect(r.sessions).toHaveLength(2)
    expect(r.sessions[1]).toMatchObject({ date: '2026-09-05', proposedDate: '2026-09-05' })
    expect(r.sessions[0].items.filter(i => i.kind === 'unknown')).toMatchObject([{ bandNames: ['Purple'] }])
    expect(logTextEntries(S2, r.sessions[0].items)).toEqual([])
    expect(logTextEntries(S2, r.sessions[1].items).map(e => e.id)).toEqual(['0043'])
  })
})

// Review findings on PR #245: an unfamiliar band must not leave the exercise above it open, and a
// file's unit declaration belongs to the whole file, not only the session it is written under.
describe('review fixes', () => {
  it('ends the exercise above an unknown band, so a later set cannot be logged against it', () => {
    const S = profile({ bands: [{ id: 'b-red', name: 'Red', color: '#eb5757' }] })
    const r = read('Squat 100x5\nBand pull-apart 15 \u00d7 Purple\n12 \u00d7 Red', S)
    const [squat] = exercises(r)
    expect(squat.sets).toEqual([{ w: 100, r: 5 }])
  })

  it('keeps the exercise open past a set-only line with an unfamiliar band', () => {
    const S = profile({ bands: [{ id: 'b-red', name: 'Red', color: '#eb5757' }] })
    const r = read('Band pull-apart\n15 × Red\n15 × Purple\n* keep elbows straight\n12 × Red', S)
    const [apart] = exercises(r)
    expect(exercises(r)).toHaveLength(1)
    expect(apart.sets).toEqual([{ w: 0, r: 15, bands: ['b-red'] }, { w: 0, r: 12, bands: ['b-red'] }])
    expect(apart.note).toBe('keep elbows straight')
    expect(r.items.filter(i => i.kind === 'unknown')).toMatchObject([{ bandNames: ['Purple'] }])
  })

  it('carries a file\'s "# unit: lbs" into a later session', () => {
    const r = read('# unit: lbs\n2026-01-05\nSquat 225x5\n2026-01-07\nBench 135x5', profile({ unit: 'kg' }))
    expect(r.sessions).toHaveLength(2)
    const first = r.sessions[0].items.filter(i => i.kind === 'exercise')
    const second = r.sessions[1].items.filter(i => i.kind === 'exercise')
    expect(first[0].sets[0].w).toBeCloseTo(lb(225), 3)
    expect(second[0].sets[0].w).toBeCloseTo(lb(135), 3)
  })

  it('keeps a skipped timed side as an unchecked placeholder, so two sets stay two', () => {
    const r = read('Side plank L 0:30 · R –, L 0:40 · R –')
    const [entry] = logTextEntries(profile(), r.items)
    expect(entry.sets).toEqual([
      { sec: 30, w: 0, done: true, side: 'L' },
      { sec: 0, w: 0, done: false, side: 'R' },
      { sec: 40, w: 0, done: true, side: 'L' },
      { sec: 0, w: 0, done: false, side: 'R' },
    ])
    expect(setsFromRows(entry.target, entry.sets.length)).toBe(2)
  })
})
