// @vitest-environment happy-dom

/* The choice the person makes about a session two devices logged differently.
 *
 * The choice is ONE change (resolveReplacementConflict), and the merge reads the record it
 * leaves behind: the version the person chose is the only active one, on this device and on
 * every device that still holds another version. The claims of the versions that were not
 * chosen stay in the map: a claim says what was filed, the record says which version won, and
 * a claim that is deleted here comes back from the copy that still holds it.
 *
 * The times here are in the past on purpose: the store stamps a change with the wall clock, and
 * a resolution is only later than the claims it settles when the clock agrees.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/api.js', () => ({ api: vi.fn(), setRemoteAuth: vi.fn() }))
const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('./useUI.js', () => ({ useUI: { getState: () => ({ toast }) } }))

import { DEF, useStore } from './useStore.js'
import { mergeStates } from '../lib/sync-merge.js'

const T = 1_700_000_000_000
const clone = v => JSON.parse(JSON.stringify(v))
const ids = list => list.map(w => w.id).sort()
const set = (w, r, done = true) => ({ w, r, done })
const bench = (weight, reps) => [{ id: '0028', sets: [set(weight, reps)] }]
const session = (id, over = {}) => ({
  id, d: '2026-03-03', start: T, end: T + 3600000, name: 'Bench',
  entries: bench(100, 5), _ts: T, ...over,
})
const device = (workouts, lineage = {}, deleted = {}, ts = T) => ({
  _ts: ts, unit: 'kg', workouts, replaceLineage: lineage, deleted: { workouts: deleted },
})
const claim = (by, replaces, at) => ({ [by]: { replaces, at } })

// A device that met the two replacements of one original: both versions are there and the
// record says they disagree.
const conflictState = () => ({
  ...clone(DEF),
  ...mergeStates(
    device([session('B', { entries: bench(100, 5), _ts: T + 1000 })], claim('B', 'A', T + 1000), { A: T + 1000 }, T + 1000),
    device([session('C', { entries: bench(80, 3), _ts: T + 2000 })], claim('C', 'A', T + 2000), { A: T + 2000 }, T + 2000)),
})

beforeEach(() => {
  localStorage.clear()
  useStore.setState({ S: clone(DEF), user: null, ready: false })
})

describe('the version the person chose is the one that stays', () => {
  it('choosing the older rival leaves it as the only active version', () => {
    useStore.setState({ S: conflictState() })
    expect(useStore.getState().resolveReplacementConflict('A', 'B')).toBe(true)
    const after = useStore.getState().S
    expect(ids(after.workouts)).toEqual(['B'])
    expect(after.replaceConflicts.A.kept).toBe('B')
    // The claim of the version that was not chosen is still there: it says what was filed.
    expect(after.replaceLineage.C).toEqual({ replaces: 'A', at: T + 2000 })
    // A device that still holds the other version cannot bring it back.
    const stale = device([session('C', { entries: bench(80, 3), _ts: T + 2000 })], claim('C', 'A', T + 2000), { A: T + 2000 }, T + 2000)
    for (const merged of [mergeStates(stale, after), mergeStates(after, stale)]) {
      expect(ids(merged.workouts)).toEqual(['B'])
      expect(merged.replaceConflicts.A.kept).toBe('B')
    }
  })

  it('choosing the original leaves the original as the only active version', () => {
    // The original is in the record: a device that had it edited it, and the replacement came
    // after, so the record holds both and the person can take the original back.
    const withOriginal = {
      ...clone(DEF),
      ...mergeStates(
        // A device that had been away edited the original after the replacement was filed: the
        // edit is later than the removal, so the original is in the history and in the record.
        device([session('A', { entries: bench(100, 5), _ts: T + 9000 })], {}, {}, T + 9000),
        device([session('B', { entries: bench(80, 3), _ts: T + 2000 })], claim('B', 'A', T + 2000), { A: T + 1000 }, T + 2000)),
    }
    useStore.setState({ S: withOriginal })
    expect(withOriginal.replaceConflicts.A.versions.map(v => v.key).sort()).toEqual(['A', 'B'])
    expect(useStore.getState().resolveReplacementConflict('A', 'A')).toBe(true)
    const after = useStore.getState().S
    expect(ids(after.workouts)).toEqual(['A'])
    expect(after.replaceConflicts.A.kept).toBe('A')
    // A device that still holds the replacement cannot bring it back.
    const stale = device([session('B', { entries: bench(80, 3), _ts: T + 2000 })], claim('B', 'A', T + 2000), { A: T + 2000 }, T + 2000)
    for (const merged of [mergeStates(stale, after), mergeStates(after, stale)]) {
      expect(ids(merged.workouts)).toEqual(['A'])
      expect(merged.replaceConflicts.A.kept).toBe('A')
    }
  })

  it('two devices that chose differently settle on the same answer', () => {
    useStore.setState({ S: conflictState() })
    useStore.getState().resolveReplacementConflict('A', 'B')
    const mine = useStore.getState().S
    useStore.setState({ S: conflictState() })
    useStore.getState().resolveReplacementConflict('A', 'C')
    const theirs = useStore.getState().S
    expect(mine.replaceConflicts.A.kept).toBe('B')
    expect(theirs.replaceConflicts.A.kept).toBe('C')
    // The later resolution wins, and a tie goes to the greater key: C either way. The answer is
    // the same whichever of the two the copies meet first.
    for (const merged of [mergeStates(mine, theirs), mergeStates(theirs, mine)]) {
      expect(merged.replaceConflicts.A.kept).toBe('C')
      expect(ids(merged.workouts)).toEqual(['C'])
    }
  })

  it('a replacement filed after the choice is the one that stays', () => {
    useStore.setState({ S: conflictState() })
    useStore.getState().resolveReplacementConflict('A', 'B')
    const after = useStore.getState().S
    // The person logs a new session that replaces the one they kept: a genuinely new
    // replacement, filed after the choice, and it is the one that stays.
    const at = Date.now() + 60000
    const newer = {
      ...clone(after),
      workouts: [...after.workouts, session('D', { entries: bench(60, 2), _ts: at })],
      replaceLineage: { ...after.replaceLineage, D: { replaces: 'B', at } },
    }
    const merged = mergeStates(newer, after)
    expect(ids(merged.workouts)).toEqual(['D'])
    // The version the person chose is still there, recoverable.
    expect(merged.replaceConflicts.A.versions.map(v => v.key)).toContain('B')
  })

  it('choosing the same version again changes nothing', () => {
    useStore.setState({ S: conflictState() })
    useStore.getState().resolveReplacementConflict('A', 'B')
    const after = useStore.getState().S
    useStore.setState({ S: clone(after) })
    expect(useStore.getState().resolveReplacementConflict('A', 'B')).toBe(true)
    const again = useStore.getState().S
    expect(ids(again.workouts)).toEqual(ids(after.workouts))
    expect(again.replaceConflicts.A.kept).toBe(after.replaceConflicts.A.kept)
  })
})
