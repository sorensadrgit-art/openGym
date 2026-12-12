import { describe, expect, it } from 'vitest'
import { withGear } from './gear.js'
import { mergeStates, stampChange } from './sync-merge.js'

// B08: the hours life is a field of the gear entry, and a gear entry is merged as a whole
// (the stamped map in sync-merge.js): the entry set last wins, fields and all.

const clone = o => JSON.parse(JSON.stringify(o))
// The reader as it was before this item: it keeps the fields it knows and drops the ones it does
// not, which is how an app from before reads an entry that carries the new fields.
const readGearBefore = e => {
  const { name, kind, startKm, lifeKm, from, sport, retired } = e
  return {
    name, kind,
    ...(startKm ? { startKm } : {}),
    ...(lifeKm ? { lifeKm } : {}),
    ...(from ? { from } : {}),
    ...(sport ? { sport } : {}),
    ...(retired ? { retired } : {}),
  }
}
const edit = (S, fn, wall) => { const next = clone(S); fn(next); next._ts = stampChange(S, next, wall); return next }
const base = { _ts: 1000, unit: 'kg', workouts: [], routines: [] }

describe('a gear entry with an hours life', () => {
  it('merges entry by entry: the entry set last keeps its hours life', () => {
    const prev = { ...clone(base), gear: withGear({}, 'p', { name: 'Pegasus', kind: 'shoes', lifeKm: 700 }, 2000) }
    const later = edit(prev, s => { s.gear = withGear(s.gear, 'p', { ...s.gear.p, lifeMin: 6000 }, 4000) }, 4000)
    for (const [a, b] of [[prev, later], [later, prev]]) {
      const merged = mergeStates(a, b)
      expect(merged.gear.p.lifeMin).toBe(6000)
      expect(merged.gear.p.lifeKm).toBe(700)
      expect(merged.gear.p.name).toBe('Pegasus')
    }
  })
  it('a device that never touched the piece does not lose the hours life', () => {
    const prev = { ...clone(base), gear: withGear({}, 'p', { name: 'Pegasus', kind: 'shoes', startMin: 600, lifeMin: 6000 }, 2000) }
    const other = edit(prev, s => { s.workouts = [{ id: 'w1', d: '2026-11-02', start: 1, end: 2, entries: [] }] }, 5000)
    for (const [a, b] of [[prev, other], [other, prev]]) {
      const merged = mergeStates(a, b)
      expect(merged.gear.p.lifeMin).toBe(6000)
      expect(merged.gear.p.startMin).toBe(600)
    }
  })
  it('an old app that rewrites the entry writes it without the minutes: the fields it does not know', () => {
    // The old reader drops the unknown fields, and a stamped map merges an entry whole, so an
    // old app that saves that piece writes the entry without them. Pinned so it stays deliberate.
    const prev = { ...clone(base), gear: withGear({}, 'p', { name: 'Pegasus', kind: 'shoes', lifeMin: 6000 }, 2000) }
    const old = edit(prev, s => { s.gear = withGear(s.gear, 'p', readGearBefore({ ...s.gear.p, name: 'Pegasus 2' }), 4000) }, 4000)
    expect(old.gear.p.lifeMin).toBeUndefined()
    expect(mergeStates(prev, old).gear.p.lifeMin).toBeUndefined()
  })
})
