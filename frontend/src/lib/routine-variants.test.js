import { describe, it, expect } from 'vitest'
import {
  BASE_VARIANT, MAX_VARIANTS, variantsOf, hasVariants, routineAs, variantOf, lastVariant, nextVariant,
  addVariant, removeVariant, sessionVariants, variantLine,
} from './routine-variants.js'
import { buildCombinedEntries } from './session-merge.js'
import { buildCompletedWorkout } from './finish-workout.js'
import { buildSessionEntries } from './session-start.js'
import { stampChange, mergeStates } from './sync-merge.js'
import { keepUnknown } from '../../../api/sync-stamps.js'

const bench = { id: '0025', sets: 5, reps: 5, weight: 100 }
const row = { id: '0027', sets: 3, reps: 8, weight: 60 }
const press = { id: '0426', sets: 3, reps: 8, weight: 40 }

const withVariants = () => ({
  id: 'push', name: 'Push', ex: [bench, row],
  variants: [{ id: 'vb', name: 'B', ex: [{ ...bench, sets: 3, reps: 8, weight: 80 }, press] }],
})
const plain = () => ({ id: 'legs', name: 'Legs', ex: [{ id: '0043', sets: 3, reps: 5, weight: 100 }] })

const done = (id, w, r) => ({ w, r, done: true })
const workout = (id, d, rid, variant, entries, start = 1) => ({
  id, d, start, routineIds: [rid], name: 'Push', entries: entries.map(e => ({ ...e, rid })),
  ...(variant ? { variants: { [rid]: variant } } : {}),
})

describe('variantsOf / hasVariants / routineAs', () => {
  it('a routine without variants is its own one variant, A', () => {
    const r = plain()
    expect(hasVariants(r)).toBe(false)
    expect(variantsOf(r)).toEqual([{ id: BASE_VARIANT, name: 'A', ex: r.ex }])
    expect(routineAs(r, 'vb')).toBe(r)
    expect(routineAs(r, BASE_VARIANT)).toBe(r)
  })

  it('lists the base first, then each variant, and skips malformed ones', () => {
    const r = withVariants()
    r.variants.push({ id: 'bad' }, null, { id: BASE_VARIANT, ex: [] })
    expect(hasVariants(r)).toBe(true)
    expect(variantsOf(r).map(v => [v.id, v.name])).toEqual([[BASE_VARIANT, 'A'], ['vb', 'B']])
  })

  it('a variant view keeps the routine (id, name, policy) and trains the variant’s exercises', () => {
    const r = withVariants()
    const view = routineAs(r, 'vb')
    expect(view.id).toBe('push')
    expect(view.name).toBe('Push')
    expect(view.ex).toBe(r.variants[0].ex)
    // An unknown variant (deleted on another device) trains the routine itself.
    expect(routineAs(r, 'gone')).toBe(r)
  })
})

describe('which variant comes next', () => {
  it('reads the variant of the latest workout of that routine, A when none was recorded', () => {
    const r = withVariants()
    expect(lastVariant({ workouts: [] }, 'push')).toBe(null)
    expect(nextVariant({ workouts: [], routines: [r] }, r)).toBe(BASE_VARIANT)
    const S = { routines: [r], workouts: [workout('w1', '2026-12-01', 'push', null, [])] }
    expect(lastVariant(S, 'push')).toBe(BASE_VARIANT)
    expect(nextVariant(S, r)).toBe('vb')
  })

  it('alternates A, B, A, B and goes round a third variant too', () => {
    const r = withVariants()
    const S = { routines: [r], workouts: [workout('w1', '2026-12-01', 'push', 'vb', [])] }
    expect(nextVariant(S, r)).toBe(BASE_VARIANT)
    r.variants.push({ id: 'vc', name: 'C', ex: [row] })
    expect(nextVariant(S, r)).toBe('vc')
    S.workouts.push(workout('w2', '2026-12-03', 'push', 'vc', []))
    expect(nextVariant(S, r)).toBe(BASE_VARIANT)
  })

  it('goes by date and start time, not by where a workout sits in the list', () => {
    const r = withVariants()
    const S = { routines: [r], workouts: [workout('w2', '2026-12-05', 'push', 'vb', []), workout('w1', '2026-12-01', 'push', null, [])] }
    expect(lastVariant(S, 'push')).toBe('vb')
    S.workouts.push(workout('w3', '2026-12-05', 'push', null, [], 5))
    expect(lastVariant(S, 'push')).toBe(BASE_VARIANT)
  })

  it('a workout of another routine says nothing; a deleted variant starts over at A', () => {
    const r = withVariants()
    const S = { routines: [r], workouts: [workout('w1', '2026-12-01', 'push', 'gone', []), workout('w2', '2026-12-02', 'legs', null, [])] }
    expect(nextVariant(S, r)).toBe(BASE_VARIANT)
  })

  it('a routine without variants always trains A', () => {
    const r = plain()
    expect(nextVariant({ routines: [r], workouts: [workout('w1', '2026-12-01', 'legs', 'vb', [])] }, r)).toBe(BASE_VARIANT)
  })

  it('variantOf reads a session or saved workout, A when it has no record', () => {
    expect(variantOf({ variants: { push: 'vb' } }, 'push')).toBe('vb')
    expect(variantOf({ variants: { push: 'vb' } }, 'legs')).toBe(BASE_VARIANT)
    expect(variantOf({}, 'push')).toBe(BASE_VARIANT)
    expect(variantOf(null, 'push')).toBe(BASE_VARIANT)
  })
})

describe('addVariant / removeVariant', () => {
  it('copies the exercises of the variant shown, names it with the next free letter', () => {
    const r = plain()
    const id = addVariant(r)
    expect(typeof id).toBe('string')
    expect(r.variants).toHaveLength(1)
    expect(r.variants[0]).toMatchObject({ id, name: 'B', ex: r.ex })
    expect(r.variants[0].ex).not.toBe(r.ex)
    expect(r.variants[0].ex[0]).not.toBe(r.ex[0])
    r.variants[0].ex[0].sets = 9
    const c = addVariant(r, id)
    expect(r.variants[1]).toMatchObject({ id: c, name: 'C' })
    expect(r.variants[1].ex[0].sets).toBe(9)
  })

  it('stops at the most variants, and reuses a letter a removed variant freed', () => {
    const r = plain()
    for (let i = 1; i < MAX_VARIANTS; i++) expect(addVariant(r)).toBeTruthy()
    expect(addVariant(r)).toBe(null)
    expect(variantsOf(r)).toHaveLength(MAX_VARIANTS)
    removeVariant(r, r.variants[0].id)
    expect(r.variants.map(v => v.name)).toEqual(['C', 'D'])
    addVariant(r)
    expect(r.variants.map(v => v.name)).toEqual(['C', 'D', 'B'])
  })

  it('removing the last variant leaves no empty list behind', () => {
    const r = withVariants()
    removeVariant(r, 'vb')
    expect('variants' in r).toBe(false)
    expect(removeVariant(r, BASE_VARIANT)).toBe(false)
  })
})

describe('sessionVariants', () => {
  it('records only routines that train a variant other than A, picked or next up', () => {
    const r = withVariants()
    const S = { routines: [r, plain()], workouts: [workout('w1', '2026-12-01', 'push', null, [])] }
    expect(sessionVariants(S, ['push', 'legs'])).toEqual({ push: 'vb' })
    expect(sessionVariants(S, ['push', 'legs'], { push: BASE_VARIANT })).toEqual({})
    expect(sessionVariants(S, ['legs'])).toEqual({})
    // A pick that names no variant of the routine falls back to the next one.
    expect(sessionVariants(S, ['push'], { push: 'gone' })).toEqual({ push: 'vb' })
  })
})

describe('starting and saving a session of a variant', () => {
  const S0 = () => ({ unit: 'kg', exWeights: {}, routines: [withVariants(), plain()], workouts: [] })

  it('builds the next variant’s exercises and says which it built', () => {
    const S = S0()
    S.workouts.push(workout('w1', '2026-12-01', 'push', null, [{ id: '0025', target: { ...bench }, planned: { sets: 5, reps: 5, weight: 100 }, sets: [done('0025', 100, 5)] }]))
    const built = buildCombinedEntries(S, ['push', 'legs'])
    expect(built.entries.map(e => [e.id, e.rid])).toEqual([['0025', 'push'], ['0426', 'push'], ['0043', 'legs']])
    expect(built.variants).toEqual({ push: 'vb' })
    expect(built.routines[0].id).toBe('push')
  })

  it('a picked variant wins over the next one', () => {
    const built = buildCombinedEntries(S0(), ['push'], { variants: { push: BASE_VARIANT } })
    expect(built.entries.map(e => e.id)).toEqual(['0025', '0027'])
    expect(built.variants).toEqual({})
  })

  it('a routine without variants builds exactly as before', () => {
    const S = S0()
    const built = buildCombinedEntries(S, ['legs'])
    expect(built.entries.map(({ rid, ...e }) => e)).toEqual(buildSessionEntries(S, S.routines[1]))
    expect(built.variants).toEqual({})
  })

  it('the saved workout keeps which variant ran, and only when one other than A did', () => {
    const active = { id: 'a1', d: '2026-12-08', start: 1, routineIds: ['push'], name: 'Push', bw: null,
      entries: [{ id: '0025', rid: 'push', target: {}, sets: [done('0025', 80, 8)] }] }
    expect(buildCompletedWorkout({ ...active, variants: { push: 'vb' } }, { end: 2 }).variants).toEqual({ push: 'vb' })
    expect('variants' in buildCompletedWorkout(active, { end: 2 })).toBe(false)
    expect('variants' in buildCompletedWorkout({ ...active, variants: {} }, { end: 2 })).toBe(false)
  })
})

describe('variantLine: each rep scheme of a lift keeps its own progress', () => {
  const benchA = { id: '0025', sets: 5, reps: 5, weight: 100 }
  const benchB = { id: '0025', sets: 3, reps: 8, weight: 80 }
  const entry = (cfg, w, r) => ({ id: '0025', target: { ...cfg }, planned: { sets: cfg.sets, reps: cfg.reps, weight: cfg.weight }, sets: [done('0025', w, r)] })
  const routine = { id: 'push', name: 'Push', ex: [benchA], variants: [{ id: 'vb', name: 'B', ex: [benchB] }] }

  it('hides the routine’s sessions of the lift planned another way, once one planned this way exists', () => {
    const S = { workouts: [
      workout('w1', '2026-12-01', 'push', null, [entry(benchA, 100, 5)]),
      workout('w2', '2026-12-03', 'push', 'vb', [entry(benchB, 80, 8)]),
      workout('w3', '2026-12-05', 'push', null, [entry(benchA, 102.5, 5)]),
    ] }
    const forB = variantLine(S, benchB, routineAs(routine, 'vb'))
    expect(forB.workouts.flatMap(w => w.entries.map(e => e.sets[0].w))).toEqual([80])
    const forA = variantLine(S, benchA, routine)
    expect(forA.workouts.flatMap(w => w.entries.map(e => e.sets[0].w))).toEqual([100, 102.5])
  })

  it('keeps the whole line when the lift is planned the same way in both, or never was this way', () => {
    const S = { workouts: [workout('w1', '2026-12-01', 'push', null, [entry(benchA, 100, 5)])] }
    // B has no session of its own planned 3 x 8 yet: it starts from the routine's line, as a plan edit does.
    expect(variantLine(S, benchB, routineAs(routine, 'vb'))).toBe(S)
    // The same plan in both variants: one line.
    expect(variantLine(S, benchA, routine)).toBe(S)
  })

  it('leaves a routine without variants, and other routines’ sessions, alone', () => {
    const S = { workouts: [
      workout('w1', '2026-12-01', 'push', null, [entry(benchA, 100, 5)]),
      workout('w2', '2026-12-02', 'push', null, [entry(benchB, 80, 8)]),
      workout('w3', '2026-12-03', 'other', null, [entry(benchA, 90, 5)]),
    ] }
    expect(variantLine(S, benchB, { id: 'push', ex: [benchB] })).toBe(S)
    const forB = variantLine(S, benchB, routineAs(routine, 'vb'))
    expect(forB.workouts.map(w => w.entries.length)).toEqual([0, 1, 1])
  })

  it('a session of B progresses from the last B session, not from A’s 5 x 5', () => {
    const S = { unit: 'kg', exWeights: {}, routines: [{ ...routine, prog: 'linear' }], workouts: [
      workout('w1', '2026-12-01', 'push', null, [entry(benchA, 100, 5)]),
      workout('w2', '2026-12-03', 'push', 'vb', [{ ...entry(benchB, 80, 8), sets: [done('0025', 80, 8), done('0025', 80, 8), done('0025', 80, 8)] }]),
      workout('w3', '2026-12-05', 'push', null, [entry(benchA, 102.5, 5)]),
    ] }
    const [b] = buildSessionEntries(S, routineAs(S.routines[0], 'vb'), { day: '2026-12-08' })
    expect(b.plan.kind).not.toBe('hold')
    expect(b.plan.why?.[0]).not.toBe('Plan changed, so starting from your new target.')
    expect(b.target.weight).toBeGreaterThan(80)
    expect(b.target.weight).toBeLessThan(100)
  })
})

describe('variants sync like any other routine field', () => {
  const clone = o => JSON.parse(JSON.stringify(o))
  const edit = (S, fn, wall) => { const next = clone(S); fn(next); next._ts = stampChange(S, next, wall); return next }
  const base = () => ({ _ts: 1000, unit: 'kg', workouts: [], bodyweight: [], customEx: [],
    routines: [{ id: 'r1', name: 'Push', ex: [{ id: '0025', sets: 3, reps: 8 }], _ts: 900 }] })

  for (const order of ['phone newer', 'laptop newer']) {
    it(`a variant added on one device and a rename on the other are both kept (${order})`, () => {
      const S = base()
      const phone = edit(S, s => { addVariant(s.routines[0]); s.routines[0].variants[0].ex[0].reps = 12 }, order === 'phone newer' ? 5000 : 3000)
      const laptop = edit(S, s => { s.routines[0].name = 'Push day'; s.routines[0].ex[0].sets = 5 }, order === 'phone newer' ? 3000 : 5000)
      for (const [a, b] of [[phone, laptop], [laptop, phone]]) {
        const m = mergeStates(a, b)
        expect(m.routines[0].name).toBe('Push day')
        expect(m.routines[0].ex[0].sets).toBe(5)
        expect(m.routines[0].variants).toHaveLength(1)
        expect(m.routines[0].variants[0].ex[0]).toMatchObject({ sets: 3, reps: 12 })
      }
    })
  }

  it('a writer that never knew variants (the api’s keepUnknown) does not drop them', () => {
    const cur = { routines: [withVariants()], workouts: [workout('w1', '2026-12-01', 'push', 'vb', [])] }
    const { variants: _v, ...older } = cur.workouts[0]
    const next = { routines: [{ id: 'push', name: 'Push', ex: [bench] }], workouts: [older] }
    keepUnknown(cur, next)
    expect(next.routines[0].variants).toEqual(cur.routines[0].variants)
    expect(next.workouts[0].variants).toEqual({ push: 'vb' })
  })
})
