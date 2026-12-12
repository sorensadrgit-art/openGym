// @vitest-environment happy-dom
// N23: the Daily form card reads the vitals imported from a watch or health app (S.vitals, or this
// device's own copy with "Keep vitals on this device only"), not a phone health store any more.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
vi.mock('../lib/api.js', () => ({ api: vi.fn(), remoteAuth: vi.fn(() => null) }))
import { DEF, useStore } from '../store/useStore.js'
import DailyFormCard from './DailyFormCard.jsx'
import { todayISO } from '../lib/format.js'
import { saveLocalVitals } from '../lib/health-import.js'

const clone = v => JSON.parse(JSON.stringify(v))
const back = n => { const d = new Date(todayISO() + 'T12:00:00'); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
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

  it('R9: no target until the person sets one, and none suggested', () => {
    render({ ...clone(DEF), vitals: { [todayISO()]: { steps: 8200, sleepMin: 400, _ts: 1 } } })
    expect(host.textContent).toContain('8,200')
    expect(host.textContent).not.toContain(' / ')
    expect(host.textContent).toContain('Your targets')
    for (const name of ['stepsGoal', 'sleepGoalH', 'sleepGoalM']) {
      const el = host.querySelector(`[name="${name}"]`)
      expect(el.value, name).toBe('')
      expect(el.getAttribute('placeholder') || '', name).toBe('')
    }
  })

  it('R9: each target beside its vital, the usual line as it was', () => {
    const vitals = { [todayISO()]: { steps: 8200, sleepMin: 400, _ts: 1 } }
    for (let i = 1; i <= 7; i++) vitals[back(i)] = { steps: 9000, _ts: 1 }
    render({ ...clone(DEF), vitals, stepsGoal: 10000, sleepGoalMin: 450 })
    expect(host.textContent).toContain('8,200 / 10,000')
    expect(host.textContent).toContain('6 h 40 min / 7 h 30 min')
    expect(host.textContent).toContain('Usually 9,000')
    expect(host.textContent).not.toMatch(/good night|not enough|reached/i)
  })

  it('R9: one target without the other', () => {
    render({ ...clone(DEF), vitals: { [todayISO()]: { steps: 8200, sleepMin: 400, _ts: 1 } }, sleepGoalMin: 450 })
    expect(host.textContent).toContain('6 h 40 min / 7 h 30 min')
    expect(host.textContent).not.toContain('8,200 /')
  })
})

describe('Daily form card: setting your own targets (R9)', () => {
  const start = extra => {
    const S = { ...clone(DEF), vitals: { [todayISO()]: { steps: 8200, sleepMin: 400, _ts: 1 } }, ...extra }
    useStore.setState({ S, user: null, config: null, ready: true })
    act(() => root.render(<Live />))
  }
  const Live = () => <DailyFormCard S={useStore(s => s.S)} />
  const input = (name, value) => act(() => {
    const el = host.querySelector(`[name="${name}"]`)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const save = () => act(() => host.querySelector('[data-vital-targets] button').click())
  const S = () => useStore.getState().S

  it('steps as a whole number, sleep as hours and minutes stored in minutes', () => {
    start()
    input('stepsGoal', '10000'); input('sleepGoalH', '7'); input('sleepGoalM', '30')
    save()
    expect(S().stepsGoal).toBe(10000)
    expect(S().sleepGoalMin).toBe(450)
    expect(host.textContent).toContain('8,200 / 10,000')
  })

  it('the fields hold the saved targets, and emptying one clears only that one', () => {
    start({ stepsGoal: 10000, sleepGoalMin: 450 })
    expect(host.querySelector('[name="stepsGoal"]').value).toBe('10000')
    expect(host.querySelector('[name="sleepGoalH"]').value).toBe('7')
    expect(host.querySelector('[name="sleepGoalM"]').value).toBe('30')
    input('stepsGoal', '')
    save()
    expect('stepsGoal' in S()).toBe(false)
    expect(S().sleepGoalMin).toBe(450)
    expect(host.textContent).not.toContain('8,200 /')
  })

  it('a value that is not a target saves nothing', () => {
    start({ stepsGoal: 10000 })
    input('stepsGoal', '1.5')
    save()
    expect(S().stepsGoal).toBe(10000)
    input('stepsGoal', '9000'); input('sleepGoalM', '75')
    save()
    expect(S().stepsGoal).toBe(10000)
    expect('sleepGoalMin' in S()).toBe(false)
  })

  it('a half-typed number ("-", "1e") clears nothing: the browser reads it as empty', () => {
    start({ stepsGoal: 10000, sleepGoalMin: 450 })
    const bad = name => {
      input(name, '')
      Object.defineProperty(host.querySelector(`[name="${name}"]`), 'validity', { configurable: true, value: { badInput: true } })
    }
    bad('stepsGoal')
    save()
    expect(S().stepsGoal).toBe(10000)
    expect(S().sleepGoalMin).toBe(450)
    input('stepsGoal', '10000'); bad('sleepGoalM')
    save()
    expect(S().sleepGoalMin).toBe(450)
  })

  // A sync from another device can land while a target is being typed: the typed target keeps what
  // the person typed (hours and minutes are one target), the other follows the store, the section
  // stays open, and Save writes what they see.
  it('a sync mid-edit keeps what is being typed, and Save writes it', () => {
    start({ stepsGoal: 10000, sleepGoalMin: 450 })
    host.querySelector('[data-vital-targets]').open = true
    input('sleepGoalH', '8')
    act(() => useStore.setState(s => ({ S: { ...s.S, stepsGoal: 12000, sleepGoalMin: 420 } })))
    expect(host.querySelector('[data-vital-targets]').open).toBe(true)
    expect(host.querySelector('[name="sleepGoalH"]').value).toBe('8')
    expect(host.querySelector('[name="sleepGoalM"]').value).toBe('30')
    expect(host.querySelector('[name="stepsGoal"]').value).toBe('12000')
    save()
    expect(S().sleepGoalMin).toBe(510)
    expect(S().stepsGoal).toBe(12000)
    act(() => useStore.setState(s => ({ S: { ...s.S, sleepGoalMin: 400 } })))
    expect(host.querySelector('[name="sleepGoalH"]').value).toBe('6')
    expect(host.querySelector('[name="sleepGoalM"]').value).toBe('40')
  })
})

describe('Daily form card: device-only vitals', () => {
  it('another account’s device-only vitals are not shown', () => {
    localStorage.setItem('gym_owner', 'alice')
    saveLocalVitals({ [todayISO()]: { rhr: 49, _ts: 1 } })
    localStorage.setItem('gym_owner', 'bob')
    render({ ...clone(DEF), vitalsLocal: true, dailyForm: false })
    expect(host.textContent).not.toContain('49')
  })
})
