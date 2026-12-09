// @vitest-environment happy-dom
// N19 (upstream #57): a routine's mobility and cool-down blocks. The editor heads each part once
// the routine has a block (and shows nothing new on one without), and an exercise moved into a
// block by its settings sheet goes to that part of the list.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})) }))
vi.mock('../sheets.jsx', () => ({ exConfigSheet: vi.fn(), exercisePicker: vi.fn(), glyphPicker: vi.fn(), confirmSheet: vi.fn() }))
vi.mock('../components/Media.jsx', () => ({ Thumb: () => null }))
vi.mock('../components/BodyMap.jsx', () => ({ default: () => null }))

import RoutineEdit from './RoutineEdit.jsx'
import { DEF, useStore } from '../store/useStore.js'
import { exConfigSheet } from '../sheets.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host

function mount(ex) {
  const S = JSON.parse(JSON.stringify(DEF))
  S.routines = [{ id: 'r1', name: 'Push day', emoji: 'dumbbell', ex }]
  useStore.setState({ S, user: null })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(<MemoryRouter initialEntries={['/plan/r/r1']}><Routes><Route path="/plan/r/:id" element={<RoutineEdit />} /></Routes></MemoryRouter>))
}
const headings = () => [...host.querySelectorAll('.block-h')].map(h => h.textContent)
const stored = () => useStore.getState().S.routines[0].ex
const rowOpen = i => host.querySelectorAll('[data-routine-row] [data-row-open]')[i]

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('RoutineEdit: mobility and cool-down blocks', () => {
  it('shows no part headings on a routine without a block', () => {
    mount([{ id: '0025', sets: 3, reps: 5 }, { id: '0043', sets: 3, reps: 5 }])
    expect(headings()).toEqual([])
  })

  it('heads each part once there is a block', () => {
    mount([{ id: '0025', sets: 1, reps: 10, block: 'mobility' }, { id: '0043', sets: 3, reps: 5 }, { id: '0294', sets: 1, reps: 10, block: 'cooldown' }])
    expect(headings()).toEqual(['Mobility', 'Main work', 'Cool-down'])
  })

  it('moves an exercise to its part of the list when its sheet puts it in a block', () => {
    mount([{ id: '0025', sets: 3, reps: 5 }, { id: '0043', sets: 3, reps: 5 }])
    act(() => rowOpen(1).click())
    const onSave = exConfigSheet.mock.calls[0][2]
    act(() => onSave({ sets: 2, reps: 10, block: 'mobility' }))
    expect(stored().map(e => [e.id, e.block || null])).toEqual([['0043', 'mobility'], ['0025', null]])
    expect(headings()).toEqual(['Mobility', 'Main work'])
    // Back to the main work: the field goes, and the order stays.
    act(() => rowOpen(0).click())
    act(() => exConfigSheet.mock.calls[1][2]({ sets: 2, reps: 10 }))
    expect(stored().map(e => [e.id, 'block' in e])).toEqual([['0043', false], ['0025', false]])
    expect(headings()).toEqual([])
  })
})
