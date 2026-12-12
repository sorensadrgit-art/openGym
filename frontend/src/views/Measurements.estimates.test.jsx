// @vitest-environment happy-dom
/* N16 on the Body measurements screen: the estimates show only what the profile's inputs allow,
 * labelled as estimates, and daily energy waits for an activity level the user chooses. */
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/api.js', async importOriginal => ({ ...(await importOriginal()), api: vi.fn(() => Promise.reject(new Error('offline'))), beacon: vi.fn() }))

import { DEF, useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { bindUI } from '../components/ui.jsx'
import Measurements from './Measurements.jsx'

bindUI(useUI)

const clone = v => JSON.parse(JSON.stringify(v))
const mounted = []
function render(el) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(<MemoryRouter>{el}</MemoryRouter>))
  return host
}
const topSheet = () => { const s = useUI.getState().sheets.at(-1); return s ? render(s.render(() => useUI.getState().closeSheet(s.id))) : null }
const year = new Date().getFullYear()

function seed(extra = {}) {
  useStore.setState({ S: Object.assign(clone(DEF), { unit: 'kg', measurementEnabled: ['waist', 'hips'], measurements: [], bodyweight: [] }, extra), user: null })
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  useUI.setState({ sheets: [], toastMsg: '' })
  document.body.innerHTML = ''
})
afterEach(() => { act(() => { mounted.splice(0).forEach(r => r.unmount()) }) })

describe('body estimates on the measurements screen', () => {
  it('stay hidden when the profile holds none of the inputs', () => {
    seed()
    const screen = render(<Measurements />)
    expect(screen.textContent).not.toContain('Body estimates')
    expect(screen.textContent).not.toContain('kcal')
  })

  it('show the BMR as an estimate, and daily energy only once a level is chosen', () => {
    seed({ heightCm: 180, sex: 'male', birthYear: year - 30, bodyweight: [{ d: '2026-12-01', w: 80 }] })
    const screen = render(<Measurements />)
    expect(screen.textContent).toContain('Body estimates')
    expect(screen.textContent).toContain('1,780 kcal a day')
    expect(screen.textContent).toContain('Mifflin-St Jeor')
    expect(screen.textContent).toContain('Estimates from a formula, not measurements.')
    expect(screen.textContent).not.toContain('Daily energy')
    // No waist logged: no ratios, rather than a guess.
    expect(screen.textContent).not.toContain('Waist-to-')

    act(() => { [...screen.querySelectorAll('.measure-estimates button, .measure-estimates [role="button"]')].find(b => b.textContent.includes('Activity level')).click() })
    const sheet = topSheet()
    act(() => { [...sheet.querySelectorAll('button, [role="option"], [role="radio"]')].find(b => b.textContent.includes('Moderate: exercise 3 to 5 days a week')).click() })
    expect(useStore.getState().S.activityLevel).toBe('moderate')
    expect(screen.textContent).toContain('Daily energy')
    expect(screen.textContent).toContain('2,759 kcal a day')
  })

  it('show the waist ratios from the measurements and the profile height, in any length unit', () => {
    seed({ heightCm: 180, measureUnit: 'in', measurements: [{ d: '2026-12-01', waist: 90, hips: 100 }] })
    const screen = render(<Measurements />)
    expect(screen.textContent).toContain('Waist-to-hip ratio0.90')
    expect(screen.textContent).toContain('Waist-to-height ratio0.50')
    // No weight, so no energy and no activity level to choose.
    expect(screen.textContent).not.toContain('kcal')
    expect(screen.textContent).not.toContain('Activity level')
  })
})
