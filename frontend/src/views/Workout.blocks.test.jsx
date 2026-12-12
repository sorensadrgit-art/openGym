// @vitest-environment happy-dom
// N19 (upstream #57): a session built from a routine with mobility and cool-down blocks heads
// those exercises: over each part in the list view, and over the card of an exercise in a block.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Workout from './Workout.jsx'
import { DEF, useStore } from '../store/useStore.js'

vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), vibrate: vi.fn(), alertBuzz: vi.fn(), unlock: vi.fn() }))
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})) }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container

const entry = (id, extra = {}) => ({ id, target: { sets: 1, reps: 10 }, sets: [{ w: 0, r: 10, done: false }], ...extra })
function mount(entries, { view = 'list', cur = 0 } = {}) {
  const S = JSON.parse(JSON.stringify(DEF))
  S.active = { id: 'd', d: '2026-11-03', start: Date.now(), name: 'Push', bw: null, cur, workoutView: view, entries }
  useStore.setState({ S, user: null })
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container)
  act(() => root.render(<MemoryRouter><Workout /></MemoryRouter>))
}
afterEach(() => { act(() => root.unmount()); container.remove() })
const headings = () => [...container.querySelectorAll('.block-h')].map(h => h.textContent)

describe('workout: mobility and cool-down headings', () => {
  it('heads each part in the list view', () => {
    mount([entry('0025', { block: 'mobility' }), entry('0043'), entry('0294', { block: 'cooldown' })])
    expect(headings()).toEqual(['Mobility', 'Main work', 'Cool-down'])
  })
  it('shows nothing new on a session without blocks', () => {
    mount([entry('0025'), entry('0043')])
    expect(headings()).toEqual([])
  })
  it('heads the card of an exercise in a block, and only that', () => {
    mount([entry('0025', { block: 'mobility' }), entry('0043')], { view: 'cards', cur: 0 })
    expect(headings()).toEqual(['Mobility'])
    act(() => root.unmount()); container.remove()
    mount([entry('0025', { block: 'mobility' }), entry('0043')], { view: 'cards', cur: 1 })
    expect(headings()).toEqual([])
  })
})
