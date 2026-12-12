// One named weight stack for several exercises (N22, upstream #671): a cable tower set up once
// at a gym ("Cable tower", 5 to 100 kg in 5s) and used by the row, the pushdown and the face pull,
// which all round to and step through it. Changing the stack changes them all. Stored beside the
// per-exercise stacks (#688): S.stacks[id] = { name, unit, weights, _ts }, and the exercise's
// entry in S.stackWeights carries `stackId`. lib/dumbbells.js stackOf is the one resolver.
import { describe, expect, it } from 'vitest'
import {
  stackOf, withStack, ownedWeightsFor, ownedKindFor, namedStacksOf, namedStackOf, withNamedStack,
  withoutNamedStack, stackRefOf, withStackRef, exercisesOnStack, STACK_NAME_MAX,
} from './dumbbells.js'
import { nextPrescription } from './progression.js'
import { buildPlannedEntry } from './session-start.js'
import { dropGrid } from './plates.js'
import { nextDropWeight } from './workout-model.js'
import { mergeStates, STAMPED_MAPS } from './sync-merge.js'
import { STAMPED_MAPS as API_STAMPED_MAPS } from '../../../api/sync-stamps.js'
import { syncGymInventory, switchGym, copyInventory, gymHasStack, INV_KEYS } from './gym-inventory.js'
import { EXIDX } from './exercises.js'

const PUSHDOWN = '0201'  // cable pushdown
const ROW = '0163'       // cable front seated row
const FACE = '11060'     // cable face pull with external rotation
const DIP = '0009'       // assisted chest dip: help, not load
const TOWER = [5, 10, 15, 20, 25, 30, 35, 40]

const towerOnly = (extra = {}) => ({
  unit: 'kg', workouts: [], routines: [], exWeights: {},
  stacks: { tower: { name: 'Cable tower', unit: 'kg', weights: TOWER, _ts: 1 } },
  stackWeights: { [PUSHDOWN]: { stackId: 'tower', _ts: 2 }, [ROW]: { stackId: 'tower', _ts: 2 } },
  ...extra,
})
const session = (d, id, w, reps) => ({
  id: 'w' + d + id, d, start: new Date(d + 'T10:00:00').getTime(),
  entries: [{ id, target: { sets: 2, reps: 8, mode: 'reps' }, sets: reps.map(r => ({ w, r, done: true })) }],
})
const cfg = (id, extra = {}) => ({ id, sets: 2, reps: 8, weight: 0, mode: 'reps', inc: 2.5, ...extra })

describe('a named stack', () => {
  it('the exercises used here are what the test assumes', () => {
    expect(EXIDX[PUSHDOWN].eq).toBe('cable')
    expect(EXIDX[ROW].eq).toBe('cable')
    expect(EXIDX[FACE].eq).toBe('cable')
    expect(EXIDX[DIP].n).toMatch(/assisted/)
  })

  it('is kept by id with its name, the unit it was entered in and its weights, sorted and stamped', () => {
    const stacks = withNamedStack({ unit: 'kg' }, 'tower', { name: '  Cable   tower ', weights: [10, 5, 5, -1, 15] }, 7)
    expect(stacks.tower).toEqual({ name: 'Cable tower', unit: 'kg', weights: [5, 10, 15], _ts: 7 })
    // A rename keeps the weights and their unit, and the other way round.
    const renamed = withNamedStack({ unit: 'lb', stacks }, 'tower', { name: 'Left tower' }, 8)
    expect(renamed.tower).toEqual({ name: 'Left tower', unit: 'kg', weights: [5, 10, 15], _ts: 8 })
    const reweighed = withNamedStack({ unit: 'kg', stacks: renamed }, 'tower', { weights: [5, 10] }, 9)
    expect(reweighed.tower).toEqual({ name: 'Left tower', unit: 'kg', weights: [5, 10], _ts: 9 })
    expect(withNamedStack({ unit: 'kg' }, 'x', { name: 'a'.repeat(99) }, 1).x.name).toHaveLength(STACK_NAME_MAX)
  })

  it('is listed by name with its weights in the profile unit; a removed one is a stamped tombstone and is not listed', () => {
    const S = { unit: 'kg', stacks: {
      b: { name: 'Pulldown', unit: 'kg', weights: [7, 14], _ts: 1 },
      a: { name: 'Cable tower', unit: 'kg', weights: TOWER, _ts: 1 },
    } }
    expect(namedStacksOf(S).map(s => s.id)).toEqual(['a', 'b'])
    expect(namedStackOf(S, 'b')).toEqual({ id: 'b', name: 'Pulldown', unit: 'kg', weights: [7, 14] })
    const gone = withoutNamedStack(S, 'b', 5)
    expect(gone.b).toEqual({ gone: true, _ts: 5 })
    expect(namedStacksOf({ ...S, stacks: gone }).map(s => s.id)).toEqual(['a'])
    expect(namedStackOf({ ...S, stacks: gone }, 'b')).toBe(null)
    // Data from a sync or a backup is data: junk entries and prototype keys are not stacks.
    expect(namedStacksOf({ unit: 'kg', stacks: { x: 'junk', constructor: { name: 'no' } } })).toEqual([])
    expect(namedStacksOf({ unit: 'kg' })).toEqual([])
  })

  it('is read in the profile unit, converted, when it was entered in the other one', () => {
    const S = { unit: 'lb', stacks: { t: { name: 'T', unit: 'kg', weights: [5, 10], _ts: 1 } }, stackWeights: { [PUSHDOWN]: { stackId: 't', _ts: 1 } } }
    expect(namedStackOf(S, 't').weights).toEqual([11, 22])
    expect(stackOf(S, PUSHDOWN)).toEqual([11, 22])
  })
})

describe('the exercises that use it', () => {
  it('all resolve to its weights, and a change to the stack changes them all', () => {
    const S = towerOnly()
    expect(stackOf(S, PUSHDOWN)).toEqual(TOWER)
    expect(stackOf(S, ROW)).toEqual(TOWER)
    expect(stackOf(S, FACE)).toEqual([])
    const changed = { ...S, stacks: withNamedStack(S, 'tower', { weights: [4.5, 9, 13.5] }, 3) }
    expect(stackOf(changed, PUSHDOWN)).toEqual([4.5, 9, 13.5])
    expect(stackOf(changed, ROW)).toEqual([4.5, 9, 13.5])
  })

  it('is linked and unlinked per exercise, stamped, and the exercise keeps its own list underneath', () => {
    const own = { unit: 'kg', stackWeights: { [FACE]: { unit: 'kg', weights: [3, 6], _ts: 1 } }, stacks: towerOnly().stacks }
    const linked = withStackRef(own, FACE, 'tower', 10)
    expect(linked[FACE]).toEqual({ unit: 'kg', weights: [3, 6], stackId: 'tower', _ts: 10 })
    const S = { ...own, stackWeights: linked }
    expect(stackRefOf(S, FACE)).toBe('tower')
    // The ruling: while linked, the named stack wins over the exercise's own list.
    expect(stackOf(S, FACE)).toEqual(TOWER)
    const unlinked = withStackRef(S, FACE, null, 11)
    expect(unlinked[FACE]).toEqual({ unit: 'kg', weights: [3, 6], _ts: 11 })
    expect(stackOf({ ...S, stackWeights: unlinked }, FACE)).toEqual([3, 6])
    // Linking an exercise without a list of its own is a stamped reference alone.
    expect(withStackRef({ unit: 'kg' }, ROW, 'tower', 12)[ROW]).toEqual({ stackId: 'tower', _ts: 12 })
    expect(exercisesOnStack(towerOnly(), 'tower').sort()).toEqual([ROW, PUSHDOWN].sort())
  })

  it('a removed or emptied stack falls back to the exercise’s own list, else to no stack', () => {
    const S = towerOnly({ stackWeights: { [PUSHDOWN]: { stackId: 'tower', _ts: 2 }, [FACE]: { unit: 'kg', weights: [3, 6], stackId: 'tower', _ts: 2 } } })
    const gone = { ...S, stacks: withoutNamedStack(S, 'tower', 3) }
    expect(stackOf(gone, PUSHDOWN)).toEqual([])
    expect(stackOf(gone, FACE)).toEqual([3, 6])
    expect(stackRefOf(gone, PUSHDOWN)).toBe(null)
    expect(ownedWeightsFor(gone, cfg(PUSHDOWN))).toBe(null)
    const empty = { ...S, stacks: withNamedStack(S, 'tower', { weights: [] }, 3) }
    expect(stackOf(empty, FACE)).toEqual([3, 6])
    // A reference to a stack this gym never had (a sync from an older app, a copied entry) too.
    expect(stackOf({ unit: 'kg', stackWeights: { [PUSHDOWN]: { stackId: 'nope', _ts: 1 } } }, PUSHDOWN)).toEqual([])
  })

  it('editing the exercise’s own list makes it its own again', () => {
    const S = towerOnly()
    const next = withStack(S, PUSHDOWN, [2, 4], 20)
    expect(next[PUSHDOWN]).toEqual({ unit: 'kg', weights: [2, 4], _ts: 20 })
    expect(stackOf({ ...S, stackWeights: next }, PUSHDOWN)).toEqual([2, 4])
  })

  it('is what ownedWeightsFor answers, as a stack; an assistance machine never uses one', () => {
    const S = towerOnly()
    expect(ownedWeightsFor(S, cfg(PUSHDOWN))).toEqual(TOWER)
    expect(ownedKindFor(S, cfg(ROW))).toBe('stack')
    const dip = towerOnly({ stackWeights: { [DIP]: { stackId: 'tower', _ts: 1 } } })
    expect(ownedWeightsFor(dip, cfg(DIP))).toBe(null)
  })
})

describe('what you lift next, over the shared stack', () => {
  it('progression of two exercises steps through the same stack, and follows a change to it', () => {
    const S = towerOnly({ workouts: [session('2026-10-01', PUSHDOWN, 20, [8, 8]), session('2026-10-02', ROW, 35, [8, 8])] })
    expect(nextPrescription(S, cfg(PUSHDOWN), null).weight).toBe(25)
    expect(nextPrescription(S, cfg(ROW), null).weight).toBe(40)
    const finer = { ...S, stacks: withNamedStack(S, 'tower', { weights: [20, 22.5, 25, 35, 37.5, 40] }, 3) }
    expect(nextPrescription(finer, cfg(PUSHDOWN), null).weight).toBe(22.5)
    expect(nextPrescription(finer, cfg(ROW), null).weight).toBe(37.5)
  })

  it('holds at the top of the shared stack', () => {
    const S = towerOnly({ workouts: [session('2026-10-01', ROW, 40, [8, 8])] })
    const p = nextPrescription(S, cfg(ROW), null)
    expect(p.kind).toBe('hold')
    expect(p.weight).toBe(40)
  })

  it('the deload after three stalls lands on the shared stack', () => {
    const S = towerOnly({ workouts: ['2026-10-01', '2026-10-03', '2026-10-05'].map(d => session(d, PUSHDOWN, 30, [8, 5])) })
    const p = nextPrescription(S, cfg(PUSHDOWN), null)
    expect(p.kind).toBe('deload')
    expect(TOWER).toContain(p.weight)
    expect(p.weight).toBeLessThan(30)
  })

  it('warm-ups and drops land on the shared stack', () => {
    const S = towerOnly({ workouts: [session('2026-10-01', ROW, 33, [8, 6])], stacks: { tower: { name: 'T', unit: 'kg', weights: [7, 13, 19, 26, 33], _ts: 1 } } })
    const built = buildPlannedEntry(S, cfg(ROW, { warmupSets: 1 }), null)
    const warm = built.sets.find(s => s.phase === 'warmup')
    expect([7, 13, 19, 26, 33]).toContain(warm.w)
    const grid = dropGrid(S, cfg(PUSHDOWN))
    expect([7, 13, 19, 26, 33]).toContain(nextDropWeight(33, 20, grid))
  })
})

describe('sync and gyms', () => {
  it('the named stacks are a stamped map on both sides of the sync, merged per stack', () => {
    expect(STAMPED_MAPS).toContain('stacks')
    expect(API_STAMPED_MAPS).toEqual(STAMPED_MAPS)
    const a = { ...towerOnly(), _ts: 10, stacks: { tower: { name: 'Cable tower', unit: 'kg', weights: [5, 10], _ts: 10 }, old: { gone: true, _ts: 9 } } }
    const b = { ...towerOnly(), _ts: 20, stacks: { tower: { name: 'Tower', unit: 'kg', weights: [7], _ts: 5 }, old: { name: 'Old', unit: 'kg', weights: [1], _ts: 4 }, lat: { name: 'Lat', unit: 'kg', weights: [9], _ts: 4 } } }
    const merged = mergeStates(a, b)
    expect(merged.stacks.tower).toEqual({ name: 'Cable tower', unit: 'kg', weights: [5, 10], _ts: 10 })
    expect(merged.stacks.old).toEqual({ gone: true, _ts: 9 })
    expect(merged.stacks.lat.name).toBe('Lat')
  })

  it('a link made on one device and a list edited on the other: the later one wins', () => {
    const a = { ...towerOnly(), _ts: 10, stackWeights: { [FACE]: { stackId: 'tower', _ts: 10 } } }
    const b = { ...towerOnly(), _ts: 20, stackWeights: { [FACE]: { unit: 'kg', weights: [3], _ts: 8 } } }
    expect(stackOf(mergeStates(a, b), FACE)).toEqual(TOWER)
  })

  it('are kept per gym like the other inventories: a switch brings the other gym’s stacks and links', () => {
    expect(INV_KEYS).toContain('stacks')
    const S = syncGymInventory({
      ...towerOnly(), _ts: 1,
      equipProfiles: [{ id: 'home', name: 'Home', equipment: ['cable'], _ts: 1 }, { id: 'big', name: 'Big', equipment: ['cable'], _ts: 1 }],
      activeEquipId: 'home',
    }, null, 100)
    switchGym(S, 'big', 200)
    // The big gym started as a copy; give it a stack of its own.
    const prev = JSON.parse(JSON.stringify(S))
    S.stacks = { ...S.stacks, lat: { name: 'Lat tower', unit: 'kg', weights: [9, 18], _ts: 300 } }
    S.stackWeights = withStackRef(S, PUSHDOWN, 'lat', 300)
    syncGymInventory(S, prev, 301)
    expect(stackOf(S, PUSHDOWN)).toEqual([9, 18])
    switchGym(S, 'home', 400)
    expect(stackOf(S, PUSHDOWN)).toEqual(TOWER)
    expect(namedStacksOf(S).map(s => s.id)).toEqual(['tower'])
    expect(gymHasStack(S, 'big', PUSHDOWN)).toBe(true)
    // Copying one exercise's stack from another gym copies the weights it uses there, as its own
    // list: the named stack it pointed at does not exist here.
    copyInventory(S, 'big', 'stackWeights', { exId: PUSHDOWN, now: 500 })
    expect(S.stackWeights[PUSHDOWN]).toEqual({ unit: 'kg', weights: [9, 18], _ts: 500 })
    expect(stackOf(S, PUSHDOWN)).toEqual([9, 18])
    expect(stackOf(S, ROW)).toEqual(TOWER)
  })
})
