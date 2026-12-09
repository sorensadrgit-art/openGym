import { afterEach, describe, expect, it } from 'vitest'
import { readLogText, logTextEntries } from './log-text.js'
import { workoutText } from './workout-text.js'
import { convertExact, EXACT_STORE } from './units.js'
import { EXIDX } from './exercises.js'
import { _setLangState, exerciseNameFor } from './i18n-core.js'
import { setsDone } from './history.js'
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
