import { describe, it, expect } from 'vitest'
import { backupSuggestions } from './backup-suggestions.js'

const ex = (id, over = {}) => ({ id, tg: 'pectorals', cat: 'strength', eq: 'leverage machine', ...over })

describe('backupSuggestions (#1003, no AI needed)', () => {
  const chest = ex('m1')
  const list = [
    chest,
    ex('m2'),
    ex('d1', { eq: 'dumbbell' }),
    ex('c1', { eq: 'cable' }),
    ex('b1', { tg: 'biceps', eq: 'dumbbell' }),
    ex('u1', { eq: 'dumbbell', custom: true }),
  ]

  it('offers the same muscle on other kit first, never the exercise itself', () => {
    const got = backupSuggestions(list, chest).map(e => e.id)
    expect(got).toEqual(['d1', 'c1', 'u1'])
  })

  // N20 (#199): your own exercises are offered like any other, and get backups of their own.
  it('offers your own exercise with the same muscle and kit, and backups for one of your own', () => {
    const mine = { id: 'cMine', n: 'My press', bp: 'chest', eq: 'cable', tg: 'chest', primaries: ['chest'], custom: true, mv: 2 }
    expect(backupSuggestions([chest, mine], chest).map(e => e.id)).toEqual(['cMine'])
    expect(backupSuggestions([mine, ex('m2'), ex('d1', { eq: 'dumbbell' })], mine).map(e => e.id)).toEqual(['m2', 'd1'])
  })

  it('leaves out what is already a backup and what the gym does not have', () => {
    const got = backupSuggestions(list, chest, { taken: ['d1', 'u1'], available: e => e.eq !== 'cable' }).map(e => e.id)
    expect(got).toEqual(['m2'])
  })

  it('stops at n and copes with nothing to go on', () => {
    expect(backupSuggestions(list, chest, { n: 1 }).map(e => e.id)).toEqual(['d1'])
    expect(backupSuggestions(list, null)).toEqual([])
    expect(backupSuggestions(list, ex('x', { tg: '' }))).toEqual([])
  })
})
