import { describe, expect, it } from 'vitest'
import { projectReconciliation, reconciliationSteps } from './reconciliation.js'

describe('the scripted A1/A2 example', () => {
  it('shows exact seeds, concurrent first writes, conflict, local merge, retry and distinct readback', () => {
    const [seed, pending, conflict, merged, retried, readback] = reconciliationSteps
    expect(reconciliationSteps.map(step => step.title)).toEqual([
      'Seed', 'Pending local edit', '409 received', 'Merged', 'Retried', 'Readback',
    ])
    const base = { unit: 'kg', _ts: 100, workouts: [], routines: [] }
    const workout = {
      id: 'workout-a', d: '2026-09-01', entries: [{ id: '0001', sets: [{ w: 20, r: 8, done: true }] }],
    }
    const routine = { id: 'routine-a', name: 'Synthetic routine', ex: [] }
    expect(seed.serverView).toEqual({ rev: 1, wid: 'W1', state: base })
    expect(seed.a1).toEqual(base)
    expect(seed.a2).toMatchObject(base)
    expect(pending.serverView).toBe(seed.serverView)
    expect(pending.a1).toMatchObject({ _ts: 200, workouts: [workout], routines: [] })
    expect(pending.a2).toMatchObject({ _ts: 300, workouts: [], routines: [routine] })
    expect(pending.first).toEqual({
      a1: { stamped: true, baseRev: 1, baseWid: 'W1' },
      a2: { stamped: true, baseRev: 1, baseWid: 'W1' },
    })
    expect(conflict.serverView).toMatchObject({ rev: 2, wid: 'W2' })
    expect(conflict.conflict).toEqual({
      status: 409,
      body: { error: 'conflict', rev: 2, state: { ...base, _ts: 200, _wid: 'W2', workouts: [workout] } },
    })
    expect(conflict.serverView.state).toBe(conflict.conflict.body.state)
    expect(conflict.a2).toBe(pending.a2)
    expect(merged.serverView).toBe(conflict.serverView)
    expect(merged.pending).toBe(true)
    expect(merged.a2).toMatchObject({ workouts: [workout], routines: [routine], active: { id: 'active-local-a2' } })
    expect(merged.a2.active).toBe(seed.a2.active)
    expect(retried.retry).toEqual({ stamped: true, baseRev: 2, baseWid: 'W2' })
    expect(retried.accepted).toEqual({ rev: 3 })
    expect(retried.readback).toBeNull()
    expect(readback.readback).toEqual({
      rev: 3, state: { unit: 'kg', _ts: 300, workouts: [workout], routines: [routine] },
    })
    expect(readback.readback).not.toBe(retried.accepted)
    for (const step of reconciliationSteps) {
      expect(step.accountB).toBe(seed.accountB)
      expect(step.serverView.state).not.toHaveProperty('active')
      expect(step.a1).not.toHaveProperty('active')
      expect(step.a2.active.id).toBe('active-local-a2')
      expect(JSON.stringify(step.a2)).not.toContain('routine-b')
    }
    expect(JSON.stringify(readback.accountB)).not.toMatch(/routine-a|workout-a|active-local-a2/)
    expect(readback.accountB.routines.map(row => row.id)).toEqual(['routine-b'])
  })

  it('projects only the A2 example rows without duplicates or ledger writes', () => {
    const [seed, pending, conflict, merged, retried, readback] = reconciliationSteps
    expect(projectReconciliation(seed)).toEqual({ routines: [], history: [] })
    expect(projectReconciliation(pending)).toMatchObject({ routines: [{ id: 'routine-a', ex: [] }], history: [] })
    expect(projectReconciliation(conflict)).toEqual(projectReconciliation(pending))
    const snapshot = projectReconciliation(merged)
    expect(snapshot).toEqual({
      routines: [{ id: 'routine-a', name: 'Synthetic routine', ex: [] }],
      history: [{ id: 'workout-a', date: '2026-09-01', name: 'Synthetic workout', w: 20, r: 8 }],
    })
    expect(projectReconciliation(retried)).toEqual(snapshot)
    expect(projectReconciliation(readback)).toEqual(snapshot)
    expect(projectReconciliation(readback)).toEqual(projectReconciliation(readback))
  })
})
