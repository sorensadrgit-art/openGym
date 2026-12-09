// @vitest-environment happy-dom
// The Log all save must not drop state the save changed. Finishing a session can refill a
// completed rotation pass (lib/rotation.js refillAfter), which moves S.queue and S.rotation; a
// save that copied only the workout keys would lose it silently.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./lib/log-text-sessions.js', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    saveLogTextSessions: (...args) => {
      const out = actual.saveLogTextSessions(...args)
      // What a refill would have done: a key the workouts do not carry.
      return { ...out, state: { ...out.state, queue: { ids: ['refilled'], since: 1, startsOn: '2026-01-01', label: '', rotationId: 'r1' } } }
    }
  }
})

const { useStore } = await import('./store/useStore.js')
const { useUI } = await import('./store/useUI.js')
const { logPastWorkoutSheet } = await import('./sheets.jsx')
const { pickDate } = await import('./components/DateField.test-util.js')

const mounted = []
function mountTopSheet() {
  const sheet = useUI.getState().sheets.at(-1)
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return host
}
const button = (host, text) => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const typeText = (el, value) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})

describe('Log all keeps every change the save made', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    useUI.setState({ sheets: [], toasts: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg', active: null, routines: [], workouts: [], customEx: [], exWeights: {}, exAliases: {} } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

  it('carries a queue the save moved into the store', () => {
    logPastWorkoutSheet()
    const host = mountTopSheet()
    pickDate(host.querySelector('[data-datefield]'), '2020-01-02')
    act(() => { button(host, 'Log from text').click() })
    const sheet = mountTopSheet()
    typeText(sheet.querySelector('textarea'), '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nBench 80x8')
    act(() => { button(sheet, 'Log all workouts').click() })
    expect(useStore.getState().S.queue).toEqual({ ids: ['refilled'], since: 1, startsOn: '2026-01-01', label: '', rotationId: 'r1' })
    expect(useStore.getState().S.workouts).toHaveLength(2)
  })
})
