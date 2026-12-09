// @vitest-environment happy-dom
// Food targets (R8, D20): the person's own daily numbers for energy, protein, carbohydrate and fat,
// shown beside the diary's totals. Empty until set, nothing suggested or filled in, no verdicts.
// Each target is its own top-level setting like waterGoalMl, so the existing per-setting stamps
// (stampEdits) carry it through a merge with no change to sync-merge.js.
import { describe, expect, it } from 'vitest'
import { TARGETS, targetsOf, parseTarget, setTarget, withTarget } from './targets.js'
import { stampEdits, mergeStates } from '../sync-merge.js'
import { DEF } from '../../store/useStore.js'

describe('targetsOf', () => {
  it('has no target, and no suggested value, for a new profile', () => {
    expect(targetsOf({})).toEqual({ energyKcal: null, proteinG: null, carbohydrateG: null, fatG: null })
    expect(targetsOf(structuredClone(DEF))).toEqual({ energyKcal: null, proteinG: null, carbohydrateG: null, fatG: null })
    for (const { key } of TARGETS) expect(DEF, key).not.toHaveProperty(key)
  })
  it('reads each target on its own', () => {
    expect(targetsOf({ foodTargetKcal: 2200, foodTargetFatG: 70 })).toEqual({ energyKcal: 2200, proteinG: null, carbohydrateG: null, fatG: 70 })
  })
  it('treats a stored value it cannot read as no target, and leaves it as it is', () => {
    const S = { foodTargetKcal: 'lots', foodTargetProteinG: 1.5, foodTargetCarbsG: -3, foodTargetFatG: 999999 }
    expect(targetsOf(S)).toEqual({ energyKcal: null, proteinG: null, carbohydrateG: null, fatG: null })
    expect(S.foodTargetKcal).toBe('lots')
  })
})

describe('parseTarget', () => {
  it('takes a whole number within the bounds', () => {
    expect(parseTarget('energyKcal', '2200')).toEqual({ ok: true, value: 2200 })
    expect(parseTarget('proteinG', ' 140 ')).toEqual({ ok: true, value: 140 })
    expect(parseTarget('energyKcal', '20000')).toEqual({ ok: true, value: 20000 })
    expect(parseTarget('fatG', '2000')).toEqual({ ok: true, value: 2000 })
  })
  it('reads an empty field or 0 as removing the target', () => {
    for (const v of ['', '  ', '0']) expect(parseTarget('carbohydrateG', v), JSON.stringify(v)).toEqual({ ok: true, value: null })
  })
  it('refuses fractions, negatives, text and numbers past the bound', () => {
    for (const v of ['1.5', '-5', 'abc', '1e9', '20001'])
      expect(parseTarget('energyKcal', v), v).toEqual({ ok: false })
    expect(parseTarget('proteinG', '2001')).toEqual({ ok: false })
  })
  it('refuses a nutrient it does not know', () => {
    expect(parseTarget('sugarG', '50')).toEqual({ ok: false })
  })
})

describe('setTarget', () => {
  it('sets one target without touching the others, and clearing removes only that one', () => {
    const S = { foodTargetKcal: 2200 }
    setTarget(S, 'proteinG', 140)
    expect(S).toEqual({ foodTargetKcal: 2200, foodTargetProteinG: 140 })
    setTarget(S, 'energyKcal', null)
    expect(S).toEqual({ foodTargetProteinG: 140 })
    expect('foodTargetKcal' in S).toBe(false)
  })
  it('throws on a value the parser would refuse', () => {
    for (const v of [0, -1, 1.5, 20001, '2200', NaN]) expect(() => setTarget({}, 'energyKcal', v), String(v)).toThrow()
    expect(() => setTarget({}, 'sugarG', 10)).toThrow()
  })
})

describe('withTarget', () => {
  it('puts the target beside the total, and nothing when there is none', () => {
    expect(withTarget('1,640', 2200)).toBe('1,640 / 2,200')
    expect(withTarget('1,640', null)).toBe('1,640')
    expect(withTarget('–', 150)).toBe('– / 150')
  })
})

describe('sync', () => {
  it('stamps each target as its own setting, so two devices setting different targets both hold', () => {
    const base = { _ts: 1, unit: 'kg', workouts: [], routines: [] }
    const phone = stampEdits(base, { ...base, _ts: 10, foodTargetKcal: 2200 }, 100)
    const laptop = stampEdits(base, { ...base, _ts: 20, foodTargetProteinG: 140 }, 50)
    expect(phone.edited).toEqual({ foodTargetKcal: 100 })
    for (const merged of [mergeStates(phone, laptop), mergeStates(laptop, phone)]) {
      expect(targetsOf(merged)).toEqual({ energyKcal: 2200, proteinG: 140, carbohydrateG: null, fatG: null })
    }
  })
  it('keeps a removed target removed', () => {
    const base = { _ts: 1, unit: 'kg', workouts: [], routines: [] }
    const set = stampEdits(base, { ...base, _ts: 10, foodTargetKcal: 2200 }, 100)
    const cleared = { ...set, _ts: 30, edited: { ...set.edited } }
    delete cleared.foodTargetKcal
    stampEdits(set, cleared, 200)
    expect(cleared.edited.foodTargetKcal).toBe(200)
    expect(mergeStates(cleared, set).foodTargetKcal).toBeUndefined()
    expect(mergeStates(set, cleared).foodTargetKcal).toBeUndefined()
  })
})
