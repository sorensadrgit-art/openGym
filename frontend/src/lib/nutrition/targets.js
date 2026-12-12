// Food targets (R8, D20): the person's own daily numbers for energy, protein, carbohydrate and fat,
// shown beside the diary's totals ("1,640 / 2,200"). Like the hydration goal (waterGoalMl), each is
// one optional top-level setting, so stampEdits stamps it on its own and a merge needs no change.
// Rulings: each target is independent and optional; an empty field or 0 removes that one only.
// Empty until the person types one: no suggested or default values, nothing derived from body
// estimates (BMR), no colours, verdicts, ranges or percent, just "total / target". Whole numbers:
// kcal (the diary's only energy unit, no kJ setting exists) up to 20000, grams up to 2000. The
// bounds limit typing mistakes; they are not guidance.
import { formatNutrition } from './format.js'

export const TARGETS = [
  { nutrient: 'energyKcal', key: 'foodTargetKcal', max: 20000 },
  { nutrient: 'proteinG', key: 'foodTargetProteinG', max: 2000 },
  { nutrient: 'carbohydrateG', key: 'foodTargetCarbsG', max: 2000 },
  { nutrient: 'fatG', key: 'foodTargetFatG', max: 2000 },
]
const of = nutrient => TARGETS.find(x => x.nutrient === nutrient)
const valid = (v, max) => Number.isInteger(v) && v > 0 && v <= max

// A stored value this version cannot read counts as no target and is left as it is.
export function targetsOf(S) {
  return Object.fromEntries(TARGETS.map(({ nutrient, key, max }) => [nutrient, valid(S?.[key], max) ? S[key] : null]))
}

// What the person typed: { ok: true, value } with null for an empty field or 0 (remove the
// target), or { ok: false } for anything else that is not a whole number within the bound.
export function parseTarget(nutrient, text) {
  const t = of(nutrient)
  if (!t) return { ok: false }
  const s = String(text ?? '').trim()
  if (s === '' || s === '0') return { ok: true, value: null }
  if (!/^\d+$/.test(s)) return { ok: false }
  const n = Number(s)
  return valid(n, t.max) ? { ok: true, value: n } : { ok: false }
}

// Sets one target (null removes it); the others are not touched. Mutates S.
export function setTarget(S, nutrient, value) {
  const t = of(nutrient)
  if (!t || (value !== null && !valid(value, t.max))) throw new Error('range')
  if (value === null) delete S[t.key]
  else S[t.key] = value
}

// The day's total with the person's target beside it, or the total alone.
export const withTarget = (text, target) => target ? `${text} / ${formatNutrition(target)}` : text
