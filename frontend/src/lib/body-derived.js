// N16: numbers worked out from what the profile already holds, shown on Body measurements.
// Textbook formulas, written from the formulas themselves:
//
//   BMR, Mifflin-St Jeor (Mifflin et al., Am J Clin Nutr 1990):
//     10 × weight kg + 6.25 × height cm − 5 × age + 5 (men) or − 161 (women)
//   BMR, Katch-McArdle (McArdle, Katch & Katch, Exercise Physiology):
//     370 + 21.6 × lean mass kg, lean mass = weight kg × (1 − body fat % / 100)
//     Used instead of Mifflin-St Jeor once a body-fat reading exists; it needs no age or sex.
//   Daily energy (TDEE): BMR × the usual activity multiplier, 1.2 to 1.9.
//   Waist-to-hip and waist-to-height: one length over the other, unit-free.
//
// Estimates only (owner decision D10): the screen labels them so and gives no ranges, targets or
// verdicts. An input the profile does not hold means no number, never a guess. Inputs reuse the
// existing profile facts: `heightCm` (Tools), `birthYear` and `sex` (About you, the strength
// levels), the latest weigh-in, and the measurements' body fat, waist and hips. The one new
// setting is `activityLevel`, a plain synced profile setting; unset, there is no daily energy.

import { lastBW } from './history.js'
import { ageOf, sexOf } from './strength-level.js'
import { measurementValue } from './measurements.js'
import { LB_PER_KG } from './calculators.js'

export const ACTIVITY_LEVELS = [
  { id: 'sedentary', factor: 1.2, label: 'Sedentary: little or no exercise' },
  { id: 'light', factor: 1.375, label: 'Light: exercise 1 to 3 days a week' },
  { id: 'moderate', factor: 1.55, label: 'Moderate: exercise 3 to 5 days a week' },
  { id: 'veryActive', factor: 1.725, label: 'Very active: hard exercise 6 to 7 days a week' },
  { id: 'extraActive', factor: 1.9, label: 'Extra active: hard daily exercise and a physical job' },
]
const FACTOR = new Map(ACTIVITY_LEVELS.map(l => [l.id, l.factor]))

/** The chosen activity level's id, or null when none (or something unknown) is stored. */
export const activityLevelOf = S => (FACTOR.has(S?.activityLevel) ? S.activityLevel : null)

const pos = v => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && n > 0 ? n : null }
const r2 = n => Math.round(n * 100) / 100

/** Mifflin-St Jeor, kcal a day, unrounded; null unless weight, height, age and sex are all known. */
export function bmrMifflin({ kg, cm, age, sex } = {}) {
  const w = pos(kg), h = pos(cm), a = pos(age)
  if (w == null || h == null || a == null || (sex !== 'male' && sex !== 'female')) return null
  return 10 * w + 6.25 * h - 5 * a + (sex === 'male' ? 5 : -161)
}

/** Katch-McArdle, kcal a day, unrounded; null without a weight and a body fat above 0 and below 100 %. */
export function bmrKatch({ kg, bodyFatPct } = {}) {
  const w = pos(kg), f = pos(bodyFatPct)
  if (w == null || f == null || f >= 100) return null
  return 370 + 21.6 * w * (1 - f / 100)
}

/** BMR × the level's multiplier, in whole kcal; null without a BMR or a chosen level. */
export function tdee(bmr, level) {
  const b = pos(bmr), k = FACTOR.get(level)
  return b == null || !k ? null : Math.round(b * k)
}

/** Waist over hips, to two decimals; null without both. */
export function waistToHip(waistCm, hipCm) {
  const w = pos(waistCm), h = pos(hipCm)
  return w == null || h == null ? null : r2(w / h)
}

/** Waist over height, to two decimals; null without both. */
export function waistToHeight(waistCm, heightCm) {
  const w = pos(waistCm), h = pos(heightCm)
  return w == null || h == null ? null : r2(w / h)
}

/**
 * Everything the measurements screen can show from the profile:
 * `{ bmr, bmrFormula: 'katch' | 'mifflin' | null, tdee, whr, whtr }`, kcal whole, ratios to two
 * decimals, each null when an input is missing.
 * - weight: the latest weigh-in, in the profile's unit (lb read as kg)
 * - body fat: the latest reading; waist-to-hip: the latest check-in holding both waist and hips
 *   (two lengths from different days are not one shape); waist-to-height: the latest waist.
 */
export function bodyDerived(S, year = new Date().getFullYear()) {
  const entry = Array.isArray(S?.bodyweight) ? lastBW(S) : null
  const w = pos(entry?.w)
  const kg = w == null ? null : S.unit === 'lb' ? w / LB_PER_KG : w
  const list = Array.isArray(S?.measurements) ? S.measurements : []
  const latest = key => { for (let i = list.length - 1; i >= 0; i--) { const v = measurementValue(list[i], key); if (v != null && v > 0) return v } return null }
  const katch = bmrKatch({ kg, bodyFatPct: latest('bodyFat') })
  const mifflin = katch == null ? bmrMifflin({ kg, cm: S?.heightCm, age: ageOf(S, year), sex: sexOf(S) }) : null
  const raw = katch ?? mifflin
  let whr = null
  for (let i = list.length - 1; i >= 0 && whr == null; i--) {
    whr = waistToHip(measurementValue(list[i], 'waist'), measurementValue(list[i], 'hips'))
  }
  return {
    bmr: raw == null ? null : Math.round(raw),
    bmrFormula: katch != null ? 'katch' : mifflin != null ? 'mifflin' : null,
    tdee: tdee(raw, activityLevelOf(S)),
    whr,
    whtr: waistToHeight(latest('waist'), S?.heightCm),
  }
}
