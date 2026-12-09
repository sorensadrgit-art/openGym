import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_LEVELS, activityLevelOf, bmrMifflin, bmrKatch, tdee, waistToHip, waistToHeight, bodyDerived,
} from './body-derived.js'
import { stampChange, mergeStates } from './sync-merge.js'

// Every expected value below is worked out by hand from the published formula, not taken from
// any app:
//   Mifflin-St Jeor (1990): 10 × kg + 6.25 × cm − 5 × age + 5 (men) or − 161 (women)
//   Katch-McArdle: 370 + 21.6 × lean mass in kg, lean mass = kg × (1 − body fat % / 100)
//   Daily energy: BMR × 1.2, 1.375, 1.55, 1.725 or 1.9

describe('BMR, Mifflin-St Jeor', () => {
  it('man, 80 kg, 180 cm, 30: 800 + 1125 − 150 + 5 = 1780 kcal', () => {
    expect(bmrMifflin({ kg: 80, cm: 180, age: 30, sex: 'male' })).toBeCloseTo(1780, 6)
  })
  it('woman, 60 kg, 165 cm, 25: 600 + 1031.25 − 125 − 161 = 1345.25 kcal', () => {
    expect(bmrMifflin({ kg: 60, cm: 165, age: 25, sex: 'female' })).toBeCloseTo(1345.25, 6)
  })
  it('needs every input: no sex, age, height or weight, no number', () => {
    expect(bmrMifflin({ kg: 80, cm: 180, age: 30 })).toBeNull()
    expect(bmrMifflin({ kg: 80, cm: 180, sex: 'male' })).toBeNull()
    expect(bmrMifflin({ kg: 80, age: 30, sex: 'male' })).toBeNull()
    expect(bmrMifflin({ cm: 180, age: 30, sex: 'male' })).toBeNull()
    expect(bmrMifflin({ kg: 0, cm: 180, age: 30, sex: 'male' })).toBeNull()
    expect(bmrMifflin({ kg: 80, cm: 180, age: 30, sex: 'other' })).toBeNull()
  })
})

describe('BMR, Katch-McArdle', () => {
  it('80 kg at 20 % body fat: lean 64 kg, 370 + 1382.4 = 1752.4 kcal', () => {
    expect(bmrKatch({ kg: 80, bodyFatPct: 20 })).toBeCloseTo(1752.4, 6)
  })
  it('60 kg at 28 %: lean 43.2 kg, 370 + 933.12 = 1303.12 kcal', () => {
    expect(bmrKatch({ kg: 60, bodyFatPct: 28 })).toBeCloseTo(1303.12, 6)
  })
  it('no body fat, 0 % or 100 % or more: no number', () => {
    expect(bmrKatch({ kg: 80 })).toBeNull()
    expect(bmrKatch({ kg: 80, bodyFatPct: 0 })).toBeNull()
    expect(bmrKatch({ kg: 80, bodyFatPct: 100 })).toBeNull()
    expect(bmrKatch({ bodyFatPct: 20 })).toBeNull()
  })
})

describe('daily energy', () => {
  it('has the five standard multipliers', () => {
    expect(ACTIVITY_LEVELS.map(l => l.factor)).toEqual([1.2, 1.375, 1.55, 1.725, 1.9])
  })
  it('is BMR times the level, in whole kcal', () => {
    expect(tdee(1780, 'moderate')).toBe(2759)        // 1780 × 1.55 = 2759
    expect(tdee(1345.25, 'sedentary')).toBe(1614)    // 1345.25 × 1.2 = 1614.3
    expect(tdee(1752.4, 'veryActive')).toBe(3023)    // 1752.4 × 1.725 = 3022.89
    expect(tdee(1780, 'light')).toBe(2448)           // 1780 × 1.375 = 2447.5
    expect(tdee(1780, 'extraActive')).toBe(3382)     // 1780 × 1.9 = 3382
  })
  it('without a chosen level, or without a BMR, there is none', () => {
    expect(tdee(1780, null)).toBeNull()
    expect(tdee(1780, 'couch')).toBeNull()
    expect(tdee(null, 'moderate')).toBeNull()
  })
  it('reads the stored level, anything else as not chosen', () => {
    expect(activityLevelOf({ activityLevel: 'light' })).toBe('light')
    expect(activityLevelOf({ activityLevel: 'x' })).toBeNull()
    expect(activityLevelOf({})).toBeNull()
  })
})

describe('waist ratios', () => {
  it('waist-to-hip: 80 / 100 = 0.80, 85 / 95 = 0.89', () => {
    expect(waistToHip(80, 100)).toBe(0.8)
    expect(waistToHip(85, 95)).toBe(0.89)
  })
  it('waist-to-height: 90 / 180 = 0.50, 81 / 175 = 0.46', () => {
    expect(waistToHeight(90, 180)).toBe(0.5)
    expect(waistToHeight(81, 175)).toBe(0.46)
  })
  it('needs both numbers', () => {
    expect(waistToHip(80, null)).toBeNull()
    expect(waistToHip(0, 100)).toBeNull()
    expect(waistToHeight(90, undefined)).toBeNull()
  })
})

describe('bodyDerived: from what the profile holds', () => {
  const YEAR = 2026
  const base = () => ({
    unit: 'kg', heightCm: 180, birthYear: 1996, sex: 'male',
    bodyweight: [{ d: '2026-11-01', w: 82 }, { d: '2026-12-01', w: 80 }],
    measurements: [],
  })

  it('Mifflin-St Jeor from the latest weigh-in, height, year of birth and sex', () => {
    const r = bodyDerived(base(), YEAR)
    expect(r.bmr).toBe(1780)
    expect(r.bmrFormula).toBe('mifflin')
    expect(r.tdee).toBeNull()          // no activity level chosen: BMR only
    expect(r.whr).toBeNull()
    expect(r.whtr).toBeNull()
  })

  it('a weight logged in lb is read in kg', () => {
    const S = { ...base(), unit: 'lb', bodyweight: [{ d: '2026-12-01', w: 80 * 2.2046226218 }] }
    expect(bodyDerived(S, YEAR).bmr).toBe(1780)
  })

  it('Katch-McArdle once a body-fat reading exists, even without sex or age', () => {
    const S = { ...base(), sex: undefined, birthYear: undefined, measurements: [{ d: '2026-12-01', bodyFat: 20 }] }
    const r = bodyDerived(S, YEAR)
    expect(r.bmr).toBe(1752)
    expect(r.bmrFormula).toBe('katch')
  })

  it('daily energy once a level is chosen, from the unrounded BMR', () => {
    const S = { ...base(), activityLevel: 'veryActive', measurements: [{ d: '2026-12-01', bodyFat: 20 }] }
    expect(bodyDerived(S, YEAR).tdee).toBe(3023)
  })

  it('waist-to-hip from one check-in that holds both, waist-to-height from the latest waist', () => {
    const S = {
      ...base(),
      measurements: [
        { d: '2026-10-01', waist: 85, hips: 95 },
        { d: '2026-11-01', waist: 90 },
      ],
    }
    const r = bodyDerived(S, YEAR)
    expect(r.whr).toBe(0.89)
    expect(r.whtr).toBe(0.5)
  })

  it('missing inputs show nothing rather than a guess', () => {
    const r = bodyDerived({ unit: 'kg', bodyweight: [], measurements: [{ d: '2026-12-01', waist: 90 }] }, YEAR)
    expect(r).toEqual({ bmr: null, bmrFormula: null, tdee: null, whr: null, whtr: null })
    // A level without a BMR is still no daily energy.
    expect(bodyDerived({ unit: 'kg', activityLevel: 'light', bodyweight: [], measurements: [] }, YEAR).tdee).toBeNull()
    // Old profiles without the lists at all read as before.
    expect(bodyDerived({}, YEAR).bmr).toBeNull()
  })
})

describe('activityLevel syncs as a plain stamped setting', () => {
  const clone = o => JSON.parse(JSON.stringify(o))
  const edit = (S, fn, wall) => { const next = clone(S); fn(next); next._ts = stampChange(S, next, wall); return next }
  it('a level chosen on one device survives a newer change on the other', () => {
    const S = { _ts: 1000, unit: 'kg', routines: [], workouts: [], bodyweight: [], measurements: [], customEx: [] }
    const phone = edit(S, s => { s.activityLevel = 'moderate' }, 3000)
    const laptop = edit(S, s => { s.heightCm = 181 }, 5000)
    for (const [a, b] of [[phone, laptop], [laptop, phone]]) {
      const m = mergeStates(a, b)
      expect(m.activityLevel).toBe('moderate')
      expect(m.heightCm).toBe(181)
    }
  })
})
