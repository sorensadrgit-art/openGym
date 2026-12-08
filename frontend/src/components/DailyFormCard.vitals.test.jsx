// @vitest-environment happy-dom
// N23: the Daily form card reads the vitals imported from a watch or health app (S.vitals, or this
// device's own copy with "Keep vitals on this device only"), not a phone health store any more.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRoot } from 'react-dom/client'
import { DEF } from '../store/useStore.js'
import DailyFormCard from './DailyFormCard.jsx'
import { todayISO } from '../lib/format.js'
import { saveLocalVitals } from '../lib/health-import.js'

const clone = v => JSON.parse(JSON.stringify(v))
let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })
const render = S => act(() => root.render(<DailyFormCard S={S} />))

describe('Daily form card: imported vitals', () => {
  it('shows the synced vitals with where they came from', () => {
    render({ ...clone(DEF), vitals: { [todayISO()]: { rhr: 52, hrv: 61, hrvKind: 'sdnn', steps: 8000, _ts: 1 } } })
    expect(host.textContent).toContain('Resting heart rate')
    expect(host.textContent).toContain('52')
    expect(host.textContent).toContain('HRV (SDNN)')
    expect(host.textContent).toContain('From your watch and health app files.')
    expect(host.textContent).not.toContain('on this phone only')
  })

  it('an HRV of no named kind is just HRV', () => {
    render({ ...clone(DEF), vitals: { [todayISO()]: { hrv: 61, _ts: 1 } } })
    expect(host.textContent).toContain('HRV')
    expect(host.textContent).not.toContain('RMSSD')
  })

  it('kept on this device: read from this account’s own copy, said so', () => {
    localStorage.setItem('gym_owner', 'alice')
    saveLocalVitals({ [todayISO()]: { rhr: 49, _ts: 1 } })
    render({ ...clone(DEF), vitalsLocal: true, vitals: { [todayISO()]: { _ts: 1, local: 1 } } })
    expect(host.textContent).toContain('49')
    expect(host.textContent).toContain('kept on this device only')
  })

  it('another account’s device-only vitals are not shown', () => {
    localStorage.setItem('gym_owner', 'alice')
    saveLocalVitals({ [todayISO()]: { rhr: 49, _ts: 1 } })
    localStorage.setItem('gym_owner', 'bob')
    render({ ...clone(DEF), vitalsLocal: true, dailyForm: false })
    expect(host.textContent).not.toContain('49')
  })
})
