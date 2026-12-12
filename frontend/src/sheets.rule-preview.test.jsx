// @vitest-environment happy-dom
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from './lib/exercises.js'
import { withExUnit } from './lib/ex-unit.js'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exConfigSheet } from './sheets.jsx'
import { bindUI } from './components/ui.jsx'

// N10: under the rule, what it does over the next sessions if every rep is done.
const ex = EXDB.find(e => e.eq === 'barbell' && e.bp === 'chest')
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
  exConfigSheet(ex, { sets: 3, reps: 12, weight: 40, mode: 'reps', ...cfg }, onSave)
  return render(useUI.getState().sheets.at(-1))
}
const rowNamed = (host, title) => [...host.querySelectorAll('.lrow')].find(r => r.querySelector('.lrow-t')?.textContent === title)
const labels = host => [...host.querySelectorAll('.stp-l')].map(l => l.textContent)
const stepperValue = (host, label) => [...host.querySelectorAll('.stp-w')].find(w => w.querySelector('.stp-l')?.textContent === label)?.querySelector('input')?.value
const save = host => act(() => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === 'Save').click())
const pickRule = (host, name) => {
  act(() => rowNamed(host, 'Rule').click())
  const picker = render(useUI.getState().sheets.at(-1))
  const options = [...picker.querySelectorAll('button.lrow')].map(el => el.querySelector('.lrow-t')?.textContent)
  const el = [...picker.querySelectorAll('button.lrow')].find(b => b.querySelector('.lrow-t')?.textContent === name)
  if (el) act(() => el.click())
  return options
}

describe('exercise settings: the next sessions under the rule', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    bindUI(useUI)
    useUI.setState({ sheets: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg', workouts: [], exUnit: {} } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() }) }) })

  it('shows four sessions of linear progression from the plan', () => {
    const host = open({ prog: 'linear', inc: 2.5 })
    expect(host.textContent).toContain('If every rep is done: 3 × 12 @ 40 → 3 × 12 @ 42.5 → 3 × 12 @ 45 → 3 × 12 @ 47.5 kg')
  })

  it('follows a rule picked in the sheet before it is saved', () => {
    const host = open({ prog: 'linear', inc: 2.5, reps: 10 })
    pickRule(host, 'Double progression')
    expect(host.textContent).toMatch(/If every rep is done: 3 × 10 @ 40 → 3 × 8 @ 42\.5/)
  })

  it('shows a lift pinned to pounds in pounds, read from the history in kg', () => {
    useStore.setState(s => ({ S: { ...s.S, exUnit: withExUnit({}, ex.id, 'lb', 1) } }))
    // Stored in the kg profile: 225 lb and a 5 lb step.
    const host = open({ prog: 'linear', weight: 102.0582, inc: 2.26796 })
    expect(host.textContent).toContain('If every rep is done: 3 × 12 @ 225 → 3 × 12 @ 230 → 3 × 12 @ 235 → 3 × 12 @ 240 lb')
  })

  it('shows nothing with no automatic progression', () => {
    const host = open({ prog: 'off' })
    expect(host.textContent).not.toContain('If every rep is done')
  })
})

describe('exercise settings: a mode with no rule to pick', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    bindUI(useUI)
    useUI.setState({ sheets: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg', workouts: [], exUnit: {} } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() }) }) })

  it('switches from reps to distance and back without losing the sheet', () => {
    const host = open({ prog: 'linear', inc: 2.5 })
    const tab = name => act(() => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === name).click())
    tab('Distance')
    expect(host.textContent).not.toContain('If every rep is done')
    tab('Reps')
    expect(host.textContent).toContain('If every rep is done')
  })
})
