// @vitest-environment happy-dom
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from './lib/exercises.js'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exConfigSheet } from './sheets.jsx'
import { bindUI } from './components/ui.jsx'

// Stages on a miss (N14) on the exercise's settings: picked like any rule, with the set schemes it
// runs through, the GZCLP T1 or T2 ones. The sets and reps follow the first scheme.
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

const T2 = [{ sets: 3, reps: 10 }, { sets: 3, reps: 8 }, { sets: 3, reps: 6 }]
const valueOf = (host, title) => rowNamed(host, title)?.querySelector('.lrow-v')?.textContent
const pickIn = (host, title, label) => {
  act(() => rowNamed(host, title).click())
  const picker = render(useUI.getState().sheets.at(-1))
  const el = [...picker.querySelectorAll('button.lrow')].find(b => b.querySelector('.lrow-t')?.textContent === label)
  act(() => el.click())
}

describe('exercise settings: stages on a miss', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    bindUI(useUI)
    useUI.setState({ sheets: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg' } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() }) }) })

  it('picked on a heavy slot, it runs the T1 schemes from 5 × 3 and writes no list', () => {
    const onSave = vi.fn()
    const host = open({ sets: 3, reps: 5 }, onSave)
    expect(pickRule(host, 'Stages (GZCLP)')).toContain('Stages (GZCLP)')
    expect(host.textContent).toContain('next stage')
    expect(valueOf(host, 'Stages')).toBe('T1: 5 × 3, 6 × 2, 10 × 1')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ prog: 'stages', sets: 5, reps: 3 })
    expect('stages' in onSave.mock.calls[0][0]).toBe(false)
  })

  it('picked on a slot of higher reps, it runs the T2 schemes and keeps them', () => {
    const onSave = vi.fn()
    const host = open({ sets: 3, reps: 12 }, onSave)
    pickRule(host, 'Stages (GZCLP)')
    expect(valueOf(host, 'Stages')).toBe('T2: 3 × 10, 3 × 8, 3 × 6')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ prog: 'stages', sets: 3, reps: 10, stages: T2 })
  })

  it('switches between the schemes, the sets and reps with them', () => {
    const onSave = vi.fn()
    const host = open({ prog: 'stages', sets: 3, reps: 10, stages: T2 }, onSave)
    expect(valueOf(host, 'Stages')).toBe('T2: 3 × 10, 3 × 8, 3 × 6')
    pickIn(host, 'Stages', 'T1: 5 × 3, 6 × 2, 10 × 1')
    save(host)
    expect(onSave.mock.calls[0][0]).toMatchObject({ prog: 'stages', sets: 5, reps: 3 })
    expect('stages' in onSave.mock.calls[0][0]).toBe(false)
  })

  it('a plan with another rule saves no schemes and shows none', () => {
    const onSave = vi.fn()
    const host = open({ prog: 'linear', stages: T2 }, onSave)
    expect(rowNamed(host, 'Stages')).toBeUndefined()
    save(host)
    expect('stages' in onSave.mock.calls[0][0]).toBe(false)
  })
})
