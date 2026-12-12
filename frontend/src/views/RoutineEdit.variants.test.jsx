// @vitest-environment happy-dom
// Routine variants in the editor (#1022, lib/routine-variants.js): "Add a variant" copies the
// exercises shown into B and shows B, the switcher picks which variant the list edits, a removal
// (with Undo) edits only the variant shown, and B can be removed again.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sheets = vi.hoisted(() => ({
  exConfigSheet: vi.fn(), exercisePicker: vi.fn(), glyphPicker: vi.fn(), confirmSheet: vi.fn(),
  supersetSheet: vi.fn(), printPlanSheet: vi.fn(),
}))
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})), beacon: vi.fn(), appBase: () => '/' }))
vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), chime: vi.fn(), vibrate: vi.fn(), alertBuzz: vi.fn(), unlock: vi.fn() }))
vi.mock('../sheets.jsx', () => sheets)
vi.mock('../components/Media.jsx', () => ({ Thumb: ({ ex }) => <span data-thumb={ex.id} /> }))
vi.mock('../components/BodyMap.jsx', () => ({ default: () => null }))

import RoutineEdit, { removeRoutineExercise } from './RoutineEdit.jsx'
import { DEF, useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const clone = value => JSON.parse(JSON.stringify(value))
const cfg = (id, extra = {}) => ({ id, mode: 'reps', sets: 3, reps: 5, weight: 0, ...extra })
let root, host

function mount(routine) {
  const S = clone(DEF)
  S.routines = [routine]
  useStore.setState({ S, user: null })
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  act(() => root.render(<MemoryRouter initialEntries={['/plan/r/r1']}><Routes><Route path="/plan/r/:id" element={<RoutineEdit />} /></Routes></MemoryRouter>))
}
const routine = () => useStore.getState().S.routines[0]
const click = target => act(() => { target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) })
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const rows = () => [...host.querySelectorAll('[data-routine-row] [data-thumb]')].map(n => n.getAttribute('data-thumb'))

beforeEach(() => {
  Object.values(sheets).forEach(mock => mock.mockReset())
  useUI.setState({ sheets: [], toastMsg: '', toastAction: null })
})
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('routine variants in the editor', () => {
  it('a routine without variants shows no switcher, only "Add a variant" among its actions', () => {
    mount({ id: 'r1', name: 'Push', emoji: 'dumbbell', ex: [cfg('0025'), cfg('0027')] })
    expect(host.querySelector('.re-variants')).toBe(null)
    expect(host.querySelector('.re-acts').textContent).toContain('Add a variant')
  })

  it('adds B as a copy, shows it, and edits B only', () => {
    mount({ id: 'r1', name: 'Push', emoji: 'dumbbell', ex: [cfg('0025'), cfg('0027')] })
    click([...host.querySelectorAll('.re-acts button')].find(b => b.textContent.includes('Add a variant')))
    const r = routine()
    expect(r.variants).toHaveLength(1)
    expect(r.variants[0]).toMatchObject({ name: 'B', ex: r.ex })
    const seg = host.querySelector('.re-variants .seg')
    expect([...seg.querySelectorAll('button')].map(b => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['A', 'false'], ['B', 'true']])
    // The list now edits B: taking the first exercise out leaves A as it was.
    act(() => { removeRoutineExercise('r1', 0, r.variants[0].id) })
    expect(routine().variants[0].ex.map(e => e.id)).toEqual(['0027'])
    expect(routine().ex.map(e => e.id)).toEqual(['0025', '0027'])
    expect(rows()).toEqual(['0027'])
    // Undo puts it back in B.
    act(() => useUI.getState().runToastAction())
    expect(routine().variants[0].ex.map(e => e.id)).toEqual(['0025', '0027'])
    // Back to A.
    click(button('A'))
    expect(rows()).toEqual(['0025', '0027'])
  })

  it('removes the variant shown after asking, and goes back to A', () => {
    mount({ id: 'r1', name: 'Push', emoji: 'dumbbell', ex: [cfg('0025')], variants: [{ id: 'vb', name: 'B', ex: [cfg('0027')] }] })
    click(button('B'))
    expect(rows()).toEqual(['0027'])
    click(button('Remove variant'))
    expect(sheets.confirmSheet).toHaveBeenCalledTimes(1)
    act(() => sheets.confirmSheet.mock.calls[0][0].onConfirm())
    expect('variants' in routine()).toBe(false)
    expect(host.querySelector('.re-variants')).toBe(null)
    expect(rows()).toEqual(['0025'])
  })
})
