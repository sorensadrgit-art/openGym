// @vitest-environment happy-dom
// The reconciliation surface (views/Replacements.jsx): the two versions of a session two
// devices logged differently, side by side, and the one choice that settles it.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const T = 1_800_000_000_000
const session = (id, over = {}) => ({
  id, d: '2026-03-03', start: T, end: T + 3600000, name: 'Bench',
  entries: [{ id: '0028', sets: [{ w: 100, r: 5, done: true }] }],
  _ts: T, ...over,
})

const mocks = vi.hoisted(() => {
  const state = { S: null, resolved: [] }
  state.snapshot = () => ({
    S: state.S,
    resolveReplacementConflict: (target, key) => { state.resolved.push([target, key]); return true },
  })
  return state
})
vi.mock('../store/useStore.js', () => {
  const useStore = selector => selector ? selector(mocks.snapshot()) : mocks.snapshot()
  useStore.getState = mocks.snapshot
  return { useStore }
})

import Replacements, { differenceFields, versionsOf } from './Replacements.jsx'

let host, root
const render = () => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => { root.render(<MemoryRouter><Replacements /></MemoryRouter>) })
  return host
}

beforeEach(() => {
  mocks.S = { unit: 'kg', workouts: [], replaceLineage: {}, replaceConflicts: {} }
  mocks.resolved = []
})

describe('the reconciliation surface', () => {
  it('says there is nothing to reconcile when there is nothing to reconcile', () => {
    const h = render()
    expect(h.textContent).toContain('There is nothing to reconcile.')
  })

  it('shows the two versions side by side and what differs between them', () => {
    mocks.S = {
      unit: 'kg', workouts: [], replaceLineage: {}, replaceConflicts: {
        A: {
          target: 'A', at: T, winner: 'C', kept: null, resolvedAt: null,
          versions: [
            { key: 'C', at: T + 2000, workout: session('C', { entries: [{ id: '0028', sets: [{ w: 80, r: 3, done: true }] }] }) },
            { key: 'B', at: T + 1000, workout: session('B') },
          ],
        },
      } }
    const h = render()
    const cols = h.querySelectorAll('.repl-col')
    expect(cols).toHaveLength(2)
    expect(h.textContent).toContain('Exercises')
    expect(h.querySelectorAll('.repl-row.differs').length).toBeGreaterThan(0)
  })

  it('keeps the version the person chose, in one atomic call', () => {
    mocks.S = {
      unit: 'kg', workouts: [], replaceLineage: {}, replaceConflicts: {
        A: {
          target: 'A', at: T, winner: 'C', kept: null, resolvedAt: null,
          versions: [
            { key: 'C', at: T + 2000, workout: session('C') },
            { key: 'B', at: T + 1000, workout: session('B') },
          ],
        },
      } }
    const h = render()
    const buttons = [...h.querySelectorAll('button')].filter(b => b.textContent.includes('Keep this version'))
    expect(buttons).toHaveLength(2)
    act(() => { buttons[0].click() })
    expect(mocks.resolved).toEqual([['A', 'C']])
  })

  it('marks the version that was kept and offers no second button for it', () => {
    mocks.S = {
      unit: 'kg', workouts: [], replaceLineage: {}, replaceConflicts: {
        A: {
          target: 'A', at: T, winner: 'C', kept: 'C', resolvedAt: T + 5000,
          versions: [
            { key: 'C', at: T + 2000, workout: session('C') },
            { key: 'B', at: T + 1000, workout: session('B') },
          ],
        },
      } }
    const h = render()
    expect(h.querySelector('.repl-kept').textContent).toBe('Kept')
    const buttons = [...h.querySelectorAll('button')].filter(b => b.textContent.includes('Keep this version'))
    expect(buttons).toHaveLength(1)
  })

  it('says so when the records are over their limit, and deletes nothing', () => {
    const conflicts = {}
    for (let i = 0; i < 400; i++) {
      conflicts['t' + i] = { target: 't' + i, at: T, winner: 'B', kept: null, resolvedAt: null, versions: [{ key: 'B', at: T, workout: session('B') }, { key: 'C', at: T + 1, workout: session('C', { note: 'other' }) }] }
    }
    mocks.S = { unit: 'kg', workouts: [], replaceLineage: {}, replaceConflicts: conflicts }
    const h = render()
    expect(h.textContent).toContain('over their limit')
    expect(h.querySelectorAll('.repl-card').length).toBe(400)
  })
})

describe('the comparison itself', () => {
  it('names what differs between two versions, and nothing else', () => {
    expect(differenceFields(session('A'), session('B', { _ts: T + 1 }))).toEqual([])
    expect(differenceFields(session('A'), session('B', { note: 'knee' }))).toEqual(['note'])
    expect(differenceFields(session('A'), session('B', { d: '2026-03-04' }))).toEqual(['day'])
    expect(differenceFields(session('A'), session('B', { entries: [{ id: '0028', sets: [{ w: 60, r: 3, done: true }] }] }))).toEqual(['exercises'])
  })

  it('reads one version per key, the latest of them', () => {
    const versions = versionsOf({ versions: [
      { key: 'B', at: 10, workout: session('B') },
      { key: 'B', at: 20, workout: session('B', { note: 'newer' }) },
      { key: 'C', at: 15, workout: session('C') },
    ] })
    expect(versions).toHaveLength(2)
    expect(versions.find(v => v.key === 'B').at).toBe(20)
  })
})
