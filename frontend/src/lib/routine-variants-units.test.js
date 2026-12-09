import { describe, it, expect } from 'vitest'
import { convertStateUnit } from './units.js'

describe('convertStateUnit and routine variants (N21)', () => {
  it('converts the weights of every variant, as it does variant A', () => {
    const slot = { id: 'barbell-bench-press', sets: 3, reps: 5, weight: 100 }
    const S = { unit: 'lb', routines: [{ id: 'r1', name: 'Push', ex: [slot], variants: [{ id: 'b', name: 'B', ex: [{ ...slot }] }] }] }
    const kg = convertStateUnit(S, 'kg')
    const a = kg.routines[0].ex[0].weight
    expect(a).not.toBe(100)
    expect(kg.routines[0].variants[0].ex[0].weight).toBe(a)
    expect(kg.routines[0].variants[0].id).toBe('b')
    expect(kg.routines[0].variants[0].name).toBe('B')
  })
})
