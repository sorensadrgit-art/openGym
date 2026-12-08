// @vitest-environment happy-dom
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from './lib/exercises.js'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exConfigSheet } from './sheets.jsx'
import { bindUI } from './components/ui.jsx'

// Sum of reps (round 2, N9) on the exercise's settings: picked like any rule, with the total it
// aims at next to the step.
const ex = EXDB.find(e => e.id === '0009')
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

describe('exercise settings: sum of reps', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    bindUI(useUI)
    useUI.setState({ sheets: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg' } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() }) }) })

  it('picked as the rule, it explains itself and shows sets × reps as the total', () => {
    const onSave = vi.fn()
    const host = open({}, onSave)
    expect(pickRule(host, 'Sum of reps')).toContain('Sum of reps')
    expect(host.textContent).toContain('one total')
    expect(stepperValue(host, 'Total reps')).toBe('36')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ prog: 'sum', sets: 3, reps: 12 })
    // The default is sets × reps, so it is not written.
    expect('sumReps' in onSave.mock.calls[0][0]).toBe(false)
  })

  it('reopens a saved total and keeps it', () => {
    const onSave = vi.fn()
    const host = open({ prog: 'sum', sumReps: 40 }, onSave)
    expect(stepperValue(host, 'Total reps')).toBe('40')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ prog: 'sum', sumReps: 40 })
  })

  it('a plan with another rule saves no total', () => {
    const onSave = vi.fn()
    const host = open({ prog: 'linear', sumReps: 40 }, onSave)
    expect(labels(host)).not.toContain('Total reps')
    save(host)
    expect('sumReps' in onSave.mock.calls[0][0]).toBe(false)
  })
})
