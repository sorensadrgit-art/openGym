// @vitest-environment happy-dom
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from './lib/exercises.js'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exConfigSheet } from './sheets.jsx'
import { bindUI } from './components/ui.jsx'

/* N19 (upstream #57): the routine editor's exercise sheet puts a slot in the main work, a mobility
   block or a cool-down block; every sheet that saves the slot keeps the block it has. */
const ex = EXDB.find(e => e.id === '0025')
const mounted = []
function render(sheet) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push([root, host])
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return host
}
const row = (host, title) => [...host.querySelectorAll('.lrow')].find(r => r.querySelector('.lrow-t')?.textContent === title)
const save = host => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === 'Save').click()

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  bindUI(useUI)
  useUI.setState({ sheets: [] })
  useStore.setState(s => ({ S: { ...s.S, unit: 'kg', restSec: 120 } }))
  document.body.innerHTML = ''
})
afterEach(() => { act(() => { mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() }) }) })

describe('the part of the session an exercise belongs to', () => {
  it('is picked in the routine editor’s sheet and saved on the slot', () => {
    const onSave = vi.fn()
    exConfigSheet(ex, { sets: 3, reps: 8, weight: 60, mode: 'reps' }, onSave, null, null, null, null, undefined, { backups: true })
    const host = render(useUI.getState().sheets.at(-1))
    expect(row(host, 'Part of the session').querySelector('.lrow-v').textContent).toBe('Main work')
    expect(host.textContent).toContain('Mobility and cool-down don’t count toward volume, records or progression.')
    act(() => row(host, 'Part of the session').click())
    const picker = render(useUI.getState().sheets.at(-1))
    act(() => [...picker.querySelectorAll('.lrow')].find(r => r.textContent.includes('Cool-down')).click())
    expect(row(host, 'Part of the session').querySelector('.lrow-v').textContent).toBe('Cool-down')
    act(() => save(host))
    expect(onSave.mock.calls[0][0].block).toBe('cooldown')
  })

  it('is kept by a sheet that does not show it', () => {
    const kept = vi.fn()
    exConfigSheet(ex, { sets: 2, reps: 10, mode: 'reps', block: 'mobility' }, kept, null, null, null, null, undefined, {})
    const host = render(useUI.getState().sheets.at(-1))
    expect(row(host, 'Part of the session')).toBeUndefined()
    act(() => save(host))
    expect(kept.mock.calls[0][0].block).toBe('mobility')
  })

  it('is absent on the main work', () => {
    const main = vi.fn()
    exConfigSheet(ex, { sets: 3, reps: 8, mode: 'reps' }, main, null, null, null, null, undefined, { backups: true })
    const host = render(useUI.getState().sheets.at(-1))
    act(() => save(host))
    expect('block' in main.mock.calls[0][0]).toBe(false)
  })
})
