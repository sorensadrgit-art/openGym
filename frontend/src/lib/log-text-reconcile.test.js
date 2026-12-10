// The import workflow's memory of the sessions it has seen, without the UI.
//
// Log from text reads several sessions from one pasted text, and the person may edit the
// text and submit again. Identity is state the workflow holds, not something to infer: a
// parsed session keeps a seen session's id only when the whole content is identical to
// exactly one seen session, unclaimed by any other parsed row. Anything else is a question
// for the person, with the session itself and the saved workouts they may replace.
import { describe, expect, it } from 'vitest'
import {
  createRegistry,
  reconcileSessions,
  sameSessionContent,
  recordDecision,
  markSaved,
  markFailed,
  wouldWriteTwice,
} from './log-text-reconcile.js'

// One parsed session the way readLogText holds one: the day a dated heading names, the
// heading as the name, the closing lines as the note, and the items read from it.
const item = (over = {}) => ({ kind: 'exercise', name: 'Squat', id: '0043', mode: 'reps', sets: [{ w: 80, r: 5 }], ...over })
const session = (over = {}) => ({ date: '2026-09-03', name: 'Legs', note: '', items: [item()], ...over })
const benchDay = () => session({ date: '2026-09-05', name: 'Push', items: [item({ name: 'Bench Press', id: '0025', sets: [{ w: 60, r: 8 }] })] })
// A saved workout the person may choose to replace. The module lists these, never picks.
const workout = (over = {}) => ({ id: 'w0', d: '2026-09-03', name: 'Legs', ...over })

// The ids one reconcile gave, in row order.
const idsOf = results => results.map(r => r.id)

describe('reconcileSessions matching', () => {
  it('a first submission registers every session with its own id', () => {
    const A = session()
    const B = benchDay()
    const { results, registry } = reconcileSessions(createRegistry(), [A, B])
    expect(results.map(r => r.status)).toEqual(['unmatched', 'unmatched'])
    expect(typeof results[0].id).toBe('string')
    expect(idsOf(results)[0]).not.toBe(idsOf(results)[1])
    expect(registry.entries).toHaveLength(2)
    // Each row carries its session, and why it matched nothing.
    expect(results[0].session).toBe(A)
    expect(typeof results[0].reason).toBe('string')
    expect(results[0].reason.length).toBeGreaterThan(0)
  })

  it('an unchanged session keeps its id across an edit that removes another session', () => {
    const A = session()
    const first = reconcileSessions(createRegistry(), [A, benchDay()])
    const idA = first.results[0].id
    const again = reconcileSessions(first.registry, [session()])
    expect(again.results).toHaveLength(1)
    expect(again.results[0].status).toBe('matched')
    expect(again.results[0].id).toBe(idA)
    expect(again.results[0].reason).toBeNull()
  })

  it('an unchanged session keeps its id when sessions are reordered', () => {
    const first = reconcileSessions(createRegistry(), [session(), benchDay()])
    const [idA, idB] = idsOf(first.results)
    // The same two sessions, the other way round: the ids follow the content, not the row.
    const again = reconcileSessions(first.registry, [benchDay(), session()])
    expect(again.results.map(r => r.status)).toEqual(['matched', 'matched'])
    expect(idsOf(again.results)).toEqual([idB, idA])
  })

  it('two identical sessions are never automatically matched to the same entry', () => {
    // Twins seen for the first time: neither may take the other's entry.
    const first = reconcileSessions(createRegistry(), [session(), session()])
    expect(first.results.map(r => r.status)).toEqual(['unmatched', 'unmatched'])
    expect(idsOf(first.results)[0]).not.toBe(idsOf(first.results)[1])
    // Twins against one seen session: both claim the same entry, so both ask the person.
    const single = reconcileSessions(createRegistry(), [session()])
    const twins = reconcileSessions(single.registry, [session(), session()])
    expect(twins.results.map(r => r.status)).toEqual(['ambiguous', 'ambiguous'])
    expect(twins.results[0].id).toBeNull()
    expect(twins.results[1].id).toBeNull()
    expect(typeof twins.results[0].reason).toBe('string')
    // One row against two identical seen entries is ambiguous too: no exactly-one entry.
    const one = reconcileSessions(first.registry, [session()])
    expect(one.results[0].status).toBe('ambiguous')
    expect(one.results[0].id).toBeNull()
  })

  it('a session whose sets changed is unmatched, sharing its day and an exercise', () => {
    const first = reconcileSessions(createRegistry(), [session()])
    const idA = first.results[0].id
    const edited = session({ items: [item({ sets: [{ w: 85, r: 5 }] })] })
    const again = reconcileSessions(first.registry, [edited])
    expect(again.results[0].status).toBe('unmatched')
    expect(again.results[0].id).not.toBe(idA)
    expect(typeof again.results[0].reason).toBe('string')
  })

  it('a session whose day changed is unmatched', () => {
    const first = reconcileSessions(createRegistry(), [session()])
    const moved = session({ date: '2026-09-04' })
    const again = reconcileSessions(first.registry, [moved])
    expect(again.results[0].status).toBe('unmatched')
    expect(again.results[0].id).not.toBe(first.results[0].id)
  })

  it('nothing else counts as identical: name, note, order, count or exercise', () => {
    const first = reconcileSessions(createRegistry(), [session()])
    const variants = [
      session({ name: 'Legs plus' }),
      session({ note: 'felt good' }),
      // The same two items the other way round: order is part of the content.
      { ...session(), items: [item({ name: 'Bench Press', id: '0025' }), item()] },
      session({ items: [item(), item({ name: 'Bench Press', id: '0025' })] }),
      // The same item count, a different exercise: counts alone never match.
      session({ items: [item({ name: 'Bench Press', id: '0025' })] }),
      // Almost the same sets: nearness is not identity.
      session({ items: [item({ sets: [{ w: 80, r: 5 }, { w: 80, r: 4 }] })] }),
    ]
    for (const v of variants) {
      const again = reconcileSessions(first.registry, [v])
      expect(again.results[0].status).toBe('unmatched')
    }
    // And the untouched session still matches beside them.
    const again = reconcileSessions(first.registry, [session()])
    expect(again.results[0].status).toBe('matched')
  })

  it('a deleted session leaves the others ids intact', () => {
    const C = session({ date: '2026-09-07', name: 'Pull' })
    const first = reconcileSessions(createRegistry(), [session(), benchDay(), C])
    const [idA, , idC] = idsOf(first.results)
    const again = reconcileSessions(first.registry, [session(), session({ date: '2026-09-07', name: 'Pull' })])
    expect(again.results.map(r => r.status)).toEqual(['matched', 'matched'])
    expect(idsOf(again.results)).toEqual([idA, idC])
  })

  it('ids are never reused for a different session', () => {
    const seen = new Set()
    let registry = createRegistry()
    const submit = rows => {
      const out = reconcileSessions(registry, rows)
      registry = out.registry
      for (const r of out.results) {
        // A kept id was seen before; a new one must never have been.
        if (r.status === 'matched') expect(seen.has(r.id)).toBe(true)
        else if (r.id != null) {
          expect(seen.has(r.id)).toBe(false)
          seen.add(r.id)
        }
      }
      return out
    }
    const first = submit([session(), benchDay()])
    const droppedId = first.results[1].id
    submit([session()])
    // A new session after a deletion gets a fresh id, never the dropped one's.
    const third = submit([session(), session({ date: '2026-09-07', name: 'Pull' })])
    expect(third.results[1].id).not.toBe(droppedId)
    expect(seen.size).toBe(3)
    // The register only grows; nothing seen is forgotten or renumbered.
    expect(registry.entries.map(e => e.id)).toEqual([...seen])
  })

  it('ids from separate registries never collide', () => {
    // A registry is one import's memory (LogPastWorkout mounts one per Log from text), and its
    // ids are used as workout ids. Two registries handing out the same id made a later import
    // of the same text look already saved, and could collide across devices on sync.
    const first = reconcileSessions(createRegistry(), [session(), benchDay()])
    const second = reconcileSessions(createRegistry(), [session(), benchDay()])
    const ids = [...idsOf(first.results), ...idsOf(second.results)]
    expect(new Set(ids).size).toBe(4)
    // A hand-made registry without a scope gets one of its own too.
    const plain = reconcileSessions({ entries: [], next: 1 }, [session()])
    expect(ids).not.toContain(plain.results[0].id)
    expect(plain.results[0].id).not.toBe(reconcileSessions({ entries: [], next: 1 }, [session()]).results[0].id)
  })

  it('repeated submissions of unchanged sessions write nothing twice', () => {
    const first = reconcileSessions(createRegistry(), [session(), benchDay()])
    const again = reconcileSessions(first.registry, [session(), benchDay()])
    expect(again.results.map(r => r.status)).toEqual(['matched', 'matched'])
    expect(wouldWriteTwice(again.results, null)).toBe(false)
    // Marking them saved changes nothing about the next identical submission.
    let outcomes = {}
    outcomes = markSaved(outcomes, again.results[0].key, 'workout-a')
    outcomes = markSaved(outcomes, again.results[1].key, 'workout-b')
    const third = reconcileSessions(again.registry, [session(), benchDay()])
    expect(idsOf(third.results)).toEqual(idsOf(again.results))
    expect(wouldWriteTwice(third.results, null)).toBe(false)
    expect(outcomes).toEqual({
      [again.results[0].key]: { status: 'saved', id: 'workout-a' },
      [again.results[1].key]: { status: 'saved', id: 'workout-b' },
    })
  })

  it('every row carries its session and the candidate workouts, choosing nothing', () => {
    const saved = [workout(), workout({ id: 'w1', d: '2026-08-01', name: 'Old pull' })]
    const first = reconcileSessions(createRegistry(), [session()], { workouts: saved })
    const row = first.results[0]
    // The person decides: the row holds the session and every saved workout, in order,
    // even one from another day. No filter, no rank, no pick.
    expect(row.session).toBeDefined()
    expect(row.candidates).toEqual(saved)
    expect(row.candidates).not.toBe(saved)
    expect(row.candidates.map(w => w.id)).toEqual(['w0', 'w1'])
    const again = reconcileSessions(first.registry, [session()], { workouts: saved })
    expect(again.results[0].status).toBe('matched')
    expect(again.results[0].candidates.map(w => w.id)).toEqual(['w0', 'w1'])
    // No saved workouts is no candidates, not an error.
    const bare = reconcileSessions(createRegistry(), [session()])
    expect(bare.results[0].candidates).toEqual([])
  })

  it('a missing row is unmatched with no id, and is never registered', () => {
    const out = reconcileSessions(createRegistry(), [session(), null])
    expect(out.results.map(r => r.status)).toEqual(['unmatched', 'unmatched'])
    expect(out.results[1].id).toBeNull()
    expect(out.results[1].reason).toBe('session is missing')
    expect(out.results[1].key).toBe('row-1')
    expect(out.registry.entries).toHaveLength(1)
  })

  it('an ambiguous repeat asks again without growing the register', () => {
    const single = reconcileSessions(createRegistry(), [session()])
    const twins = reconcileSessions(single.registry, [session(), session()])
    expect(twins.registry.entries).toHaveLength(1)
    const repeat = reconcileSessions(twins.registry, [session(), session()])
    expect(repeat.results.map(r => r.status)).toEqual(['ambiguous', 'ambiguous'])
    expect(repeat.registry.entries).toHaveLength(1)
  })

  it('a reviewed session matches a parsed one on the same day', () => {
    // Freshly parsed rows carry `date`; a reviewed one carries its resolved `iso`.
    const first = reconcileSessions(createRegistry(), [session()])
    const reviewed = { iso: '2026-09-03', name: 'Legs', note: '', items: [item()] }
    const again = reconcileSessions(first.registry, [reviewed])
    expect(again.results[0].status).toBe('matched')
    expect(again.results[0].id).toBe(first.results[0].id)
  })

  it('leaves the registry, the sessions and the workouts it is given alone', () => {
    const registry = reconcileSessions(createRegistry(), [session()]).registry
    const rows = [session(), benchDay()]
    const saved = [workout()]
    const before = JSON.stringify({ registry, rows, saved })
    const out = reconcileSessions(registry, rows, { workouts: saved })
    expect(JSON.stringify({ registry, rows, saved })).toBe(before)
    // New containers throughout: the next register, its entries, and the candidate lists.
    expect(out.registry).not.toBe(registry)
    expect(out.registry.entries).not.toBe(registry.entries)
    expect(out.results[0].candidates).not.toBe(saved)
    // Editing the parsed rows afterwards moves no id.
    rows[0].items[0].sets[0].w = 999
    const again = reconcileSessions(out.registry, [session()])
    expect(again.results[0].status).toBe('matched')
  })

  it('needs a list of sessions, and reads an absent register as an empty one', () => {
    expect(() => reconcileSessions(createRegistry(), null)).toThrow()
    expect(() => reconcileSessions(createRegistry(), {})).toThrow()
    const out = reconcileSessions(null, [session()])
    expect(out.results[0].status).toBe('unmatched')
    expect(out.registry.entries).toHaveLength(1)
  })
})

describe('sameSessionContent', () => {
  it('is true for identical content whatever the shape or key order', () => {
    expect(sameSessionContent(session(), session())).toBe(true)
    const shuffled = { items: [item()], note: '', name: 'Legs', date: '2026-09-03' }
    expect(sameSessionContent(session(), shuffled)).toBe(true)
    const viaIso = { iso: '2026-09-03', name: 'Legs', note: '', items: [item()] }
    expect(sameSessionContent(session(), viaIso)).toBe(true)
  })

  it('is false when any of day, name, note or items differ', () => {
    expect(sameSessionContent(session(), session({ date: '2026-09-04' }))).toBe(false)
    expect(sameSessionContent(session(), session({ name: 'Other' }))).toBe(false)
    expect(sameSessionContent(session(), session({ note: 'x' }))).toBe(false)
    expect(sameSessionContent(session(), session({ items: [] }))).toBe(false)
    expect(sameSessionContent(session(), session({ items: [item({ sets: [{ w: 81, r: 5 }] })] }))).toBe(false)
  })

  it('is false for missing or shapeless sessions', () => {
    expect(sameSessionContent(null, session())).toBe(false)
    expect(sameSessionContent(session(), null)).toBe(false)
    expect(sameSessionContent(null, null)).toBe(false)
    expect(sameSessionContent('Legs', session())).toBe(false)
  })
})

describe('recordDecision', () => {
  it('records new, replace and skip per session without touching what it is given', () => {
    const before = {}
    let decisions = recordDecision(before, 'log-1', { action: 'new' })
    decisions = recordDecision(decisions, 'log-2', { action: 'replace', replaceId: 'w0' })
    decisions = recordDecision(decisions, 'row-2', { action: 'skip' })
    expect(decisions).toEqual({
      'log-1': { action: 'new' },
      'log-2': { action: 'replace', replaceId: 'w0' },
      'row-2': { action: 'skip' },
    })
    expect(before).toEqual({})
    // A later decision for the same session wins.
    decisions = recordDecision(decisions, 'log-2', { action: 'skip' })
    expect(decisions['log-2']).toEqual({ action: 'skip' })
    expect(decisions['log-1']).toEqual({ action: 'new' })
  })

  it('refuses a missing key, an unknown action and a replace without a workout', () => {
    expect(() => recordDecision({}, '', { action: 'new' })).toThrow()
    expect(() => recordDecision({}, 'log-1', { action: 'merge' })).toThrow()
    expect(() => recordDecision({}, 'log-1', { action: 'replace' })).toThrow()
    expect(() => recordDecision({}, 'log-1', { action: 'replace', replaceId: '' })).toThrow()
    expect(() => recordDecision({}, 'log-1', null)).toThrow()
  })
})

describe('markSaved and markFailed', () => {
  it('marks a session saved with its workout id, or failed with its reason', () => {
    const before = {}
    let outcomes = markSaved(before, 'log-1', 'workout-a')
    outcomes = markFailed(outcomes, 'log-2', 'no understood exercises')
    expect(outcomes).toEqual({
      'log-1': { status: 'saved', id: 'workout-a' },
      'log-2': { status: 'failed', reason: 'no understood exercises' },
    })
    expect(before).toEqual({})
  })

  it('refuses a missing key, id or reason', () => {
    expect(() => markSaved({}, '', 'workout-a')).toThrow()
    expect(() => markSaved({}, 'log-1', '')).toThrow()
    expect(() => markFailed({}, 'log-1', '')).toThrow()
    expect(() => markFailed({}, '', 'x')).toThrow()
  })
})

describe('wouldWriteTwice', () => {
  const rows = (...ids) => ids.map((id, index) => ({ index, key: id, id, status: 'matched' }))

  it('is false for distinct sessions, and for nothing at all', () => {
    expect(wouldWriteTwice(rows('log-1', 'log-2'), null)).toBe(false)
    expect(wouldWriteTwice([], {})).toBe(false)
  })

  it('is true when two rows would write to the same workout', () => {
    // The same id twice.
    expect(wouldWriteTwice(rows('log-1', 'log-1'), null)).toBe(true)
    // Two replaces of the same saved workout.
    const decisions = {
      'log-1': { action: 'replace', replaceId: 'w0' },
      'log-2': { action: 'replace', replaceId: 'w0' },
    }
    expect(wouldWriteTwice(rows('log-1', 'log-2'), decisions)).toBe(true)
    // A replace landing on another row's new id.
    expect(wouldWriteTwice(rows('log-1', 'log-2'), { 'log-1': { action: 'replace', replaceId: 'log-2' } })).toBe(true)
  })

  it('a skipped row writes nothing, so it never collides', () => {
    const decisions = { 'log-1': { action: 'skip' } }
    expect(wouldWriteTwice(rows('log-1', 'log-1'), decisions)).toBe(false)
    expect(wouldWriteTwice(rows('log-1', 'log-2'), {
      'log-1': { action: 'replace', replaceId: 'w0' },
      'log-2': { action: 'skip' },
    })).toBe(false)
  })

  it('needs a list of rows', () => {
    expect(() => wouldWriteTwice(null, null)).toThrow()
  })
})
