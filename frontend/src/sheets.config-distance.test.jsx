// @vitest-environment happy-dom
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from './lib/exercises.js'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exConfigSheet } from './sheets.jsx'
import { bindUI } from './components/ui.jsx'

// N18 on the exercise's settings: a carry picks "Add distance" like any rule, with its step next
// to it, and metres or yards for the distance. Yards are typed and shown, metres are saved.
const ex = EXDB.find(e => e.id === '2917') // dumbbell farmers carry
const mounted = []

function render(sheet) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push([root, host])
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return host
}
const open = (cfg, onSave = vi.fn()) => {
  exConfigSheet(ex, { sets: 2, m: 40, weight: 32, mode: 'distance', ...cfg }, onSave)
  return render(useUI.getState().sheets.at(-1))
}
const rowNamed = (host, title) => [...host.querySelectorAll('.lrow')].find(r => r.querySelector('.lrow-t')?.textContent === title)
const labels = host => [...host.querySelectorAll('.stp-l')].map(l => l.textContent)
const stepperValue = (host, label) => [...host.querySelectorAll('.stp-w')].find(w => w.querySelector('.stp-l')?.textContent === label)?.querySelector('input')?.value
const click = (host, text) => act(() => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text).click())
const save = host => click(host, 'Save')
const pickRule = (host, name) => {
  act(() => rowNamed(host, 'Rule').click())
  const picker = render(useUI.getState().sheets.at(-1))
  const options = [...picker.querySelectorAll('button.lrow')].map(el => el.querySelector('.lrow-t')?.textContent)
  const el = [...picker.querySelectorAll('button.lrow')].find(b => b.querySelector('.lrow-t')?.textContent === name)
  if (el) act(() => el.click())
  return options
}

describe('exercise settings: a carry', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    bindUI(useUI)
    useUI.setState({ sheets: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg', workouts: [] } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() }) }) })

  it('offers "Add distance", with a step of 5 m and what it does next', () => {
    const onSave = vi.fn()
    const host = open({}, onSave)
    expect(pickRule(host, 'Add distance')).toEqual(['Follow the routine (No automatic progression)', 'No automatic progression', 'Add distance'])
    expect(stepperValue(host, 'Step (m)')).toBe('5')
    expect(host.textContent).toContain('If every set covers the distance: 2 × 40 m → 2 × 45 m')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ mode: 'distance', m: 40, prog: 'distance' })
    expect('mUnit' in onSave.mock.calls[0][0]).toBe(false)
    expect('inc' in onSave.mock.calls[0][0]).toBe(false)
  })

  it('switches to yards on a whole number and saves the metres', () => {
    const onSave = vi.fn()
    const host = open({ prog: 'distance' }, onSave)
    expect(labels(host)).toContain('Metres')
    click(host, 'Yards')
    expect(stepperValue(host, 'Yards')).toBe('44')
    expect(stepperValue(host, 'Step (yd)')).toBe('5')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ m: 40.2336, mUnit: 'yd', prog: 'distance' })
  })

  it('reopens a plan in yards as it was typed and keeps it', () => {
    const onSave = vi.fn()
    const host = open({ m: 18.288, mUnit: 'yd', prog: 'distance', inc: 9.144 }, onSave)
    expect(stepperValue(host, 'Yards')).toBe('20')
    expect(stepperValue(host, 'Step (yd)')).toBe('10')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ m: 18.288, mUnit: 'yd', inc: 9.144 })
  })

  it('back to metres drops the choice', () => {
    const onSave = vi.fn()
    const host = open({ m: 18.288, mUnit: 'yd' }, onSave)
    click(host, 'Metres')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ m: 18 })
    expect('mUnit' in onSave.mock.calls[0][0]).toBe(false)
  })
})
