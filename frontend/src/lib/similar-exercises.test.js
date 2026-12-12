import { describe, expect, it } from 'vitest'
import { muscleOverlap, byOverlap, sameMuscleFirst } from './similar-exercises.js'
import { relatedSubstitutes } from './exercise-substitutes.js'
import { backupSuggestions } from './backup-suggestions.js'
import { EXDB, EXIDX } from './exercises.js'

// Custom exercises carry their own weights, so each score is known exactly.
const ex = (id, muscleWeights, extra = {}) => ({ id, n: id, custom: true, tg: 'chest', cat: 'strength', eq: 'barbell', muscleWeights, ...extra })
const press = ex('press', { chest: 1, 'front-delts': 0.5, triceps: 0.5 })
const fly = ex('fly', { chest: 1, 'front-delts': 0.25 })
const dip = ex('dip', { chest: 0.5, triceps: 1 })
const curl = ex('curl', { biceps: 1 }, { tg: 'biceps' })

describe('muscleOverlap (O4)', () => {
  it('is 1 for the same muscles and 0 for none shared', () => {
    expect(muscleOverlap(press, press)).toBe(1)
    expect(muscleOverlap(press, curl)).toBe(0)
  })
  it('is symmetric', () => {
    expect(muscleOverlap(press, fly)).toBe(muscleOverlap(fly, press))
    expect(muscleOverlap(dip, press)).toBe(muscleOverlap(press, dip))
  })
  it('is the shared weight over the combined weight', () => {
    // min: chest 1 + delts 0.25 = 1.25; max: chest 1 + delts 0.5 + triceps 0.5 = 2
    expect(muscleOverlap(press, fly)).toBeCloseTo(0.625)
    // min: chest 0.5 + triceps 0.5 = 1; max: chest 1 + delts 0.5 + triceps 1 = 2.5
    expect(muscleOverlap(press, dip)).toBeCloseTo(0.4)
  })
  it('is 0 for an exercise with no muscle data, or none at all', () => {
    expect(muscleOverlap(press, { id: 'x', custom: true })).toBe(0)
    expect(muscleOverlap(press, null)).toBe(0)
  })
  it('scores catalogue exercises from their own weights', () => {
    // A barbell bench press is closer to a dumbbell bench press than to a barbell curl.
    expect(muscleOverlap(EXIDX['0025'], EXIDX['0289'])).toBeGreaterThan(muscleOverlap(EXIDX['0025'], EXIDX['0031']))
  })
})

describe('byOverlap', () => {
  it('puts the closest first and keeps the given order on a tie', () => {
    const twin = ex('twin', { chest: 1, 'front-delts': 0.25 })
    expect(byOverlap([dip, fly, twin, curl], press).map(e => e.id)).toEqual(['fly', 'twin', 'dip', 'curl'])
  })
  it('returns a new array and leaves the list alone', () => {
    const list = [dip, fly]
    expect(byOverlap(list, press)).not.toBe(list)
    expect(list.map(e => e.id)).toEqual(['dip', 'fly'])
  })
})

describe('suggestions rank by overlap after the reviewed families', () => {
  it('related substitutes lead with the closest muscles', () => {
    expect(relatedSubstitutes([dip, fly], press).map(e => e.id)).toEqual(['fly', 'dip'])
  })
  it('a reviewed family still comes before a closer stranger', () => {
    // 0289 is in the bench press's family; a custom twin of the bench press is not.
    const twin = { ...EXIDX['0025'], id: 'twin', custom: true, muscleWeights: { ...Object.fromEntries(Object.entries(EXIDX['0025'].muscleWeights || {})) } }
    const out = backupSuggestions([twin, EXIDX['0289']], EXIDX['0025'], { n: 2 })
    expect(out[0].id).toBe('0289')
  })
})

// N20 (#199): the swap picker's same-muscle list reads a custom exercise's muscle (the map's
// words) and the catalogue's (its own words) as the same muscle.
describe('sameMuscleFirst with your own exercises (N20)', () => {
  const mine = { id: 'cMine', n: 'My press', bp: 'chest', eq: 'cable', tg: 'chest', primaries: ['chest'], custom: true, mv: 2 }
  it('lists the catalogue chest exercises for a custom chest one, and the custom one for a catalogue chest one', () => {
    const forMine = sameMuscleFirst(EXDB, mine)
    expect(forMine.length).toBeGreaterThan(10)
    expect(forMine.every(e => e.tg === 'pectorals')).toBe(true)
    expect(sameMuscleFirst([mine, EXIDX['0031']], EXIDX['0025']).map(e => e.id)).toEqual(['cMine'])
  })
  it('a generic shoulder of your own matches every head', () => {
    const sh = { ...mine, tg: 'deltoids', primaries: ['deltoids'] }
    const heads = ['front delts', 'side delts', 'rear delts'].map(tg => EXDB.find(e => e.tg === tg))
    expect(sameMuscleFirst([...heads, EXIDX['0031']], sh).map(e => e.tg)).toEqual(['front delts', 'side delts', 'rear delts'])
  })
  it('keeps the catalogue to its own words: an abductor exercise does not pull in the glutes', () => {
    const abd = EXDB.find(e => e.tg === 'abductors')
    expect(sameMuscleFirst(EXDB, abd).every(e => e.tg === 'abductors')).toBe(true)
  })
})
