// @vitest-environment happy-dom
// R12: an imported run's laps on its activity sheet (components/ActivitySheet.jsx, lib/activity-laps.js).
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const mocks = vi.hoisted(() => ({ S: null, sheet: null }))
vi.mock('../store/useStore.js', async () => {
  const React = await import('react')
  const listeners = new Set()
  const update = mut => { const S = structuredClone(mocks.S); mut(S); mocks.S = S; listeners.forEach(f => f()) }
  const useStore = selector => {
    const [, tick] = React.useReducer(x => x + 1, 0)
    React.useEffect(() => { listeners.add(tick); return () => listeners.delete(tick) }, [])
    return selector({ S: mocks.S, update })
  }
  useStore.getState = () => ({ S: mocks.S, update })
  return { useStore }
})
vi.mock('../store/useUI.js', () => {
  const snap = () => ({ toast: () => {}, openSheet: render => { mocks.sheet = render } })
  const useUI = selector => (selector ? selector(snap()) : snap())
  useUI.getState = snap
  return { useUI }
})
import { activitySheet, ActivityRow } from './ActivitySheet.jsx'
import { gearTotals } from '../lib/gear-totals.js'

const LAPS = [{ o: 0, s: 300, m: 1000, hr: 150 }, { o: 300, s: 290, m: 1000, hr: 156 }, { o: 590, s: 120, m: 400 }]
const imported = (extra = {}) => ({ d: '2026-11-10', sport: 'run', min: 12, km: 2.4, at: Date.parse('2026-11-10T07:00:00Z'), title: 'Morning run', via: 'fit', src: 'import', _ts: 5, ...extra })

let host, root
beforeEach(() => {
  mocks.S = { unit: 'kg', workouts: [], activities: { i1: imported({ laps: LAPS }), i2: imported({ title: 'Old run' }), i3: imported({ laps: [LAPS[0]] }) } }
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })
const open = async id => {
  activitySheet({ id })
  await act(async () => root.render(mocks.sheet(() => {})))
}
const cells = tr => [...tr.querySelectorAll('th, td')].map(c => c.textContent)

describe('the laps of an imported run (R12)', () => {
  it('shows a table of its laps: time, distance, pace and heart rate', async () => {
    await open('i1')
    const table = host.querySelector('table.act-laps')
    expect(table).toBeTruthy()
    expect(table.getAttribute('aria-label')).toBe('Laps')
    const rows = [...table.querySelectorAll('tr')]
    expect(cells(rows[0])).toEqual(['Lap', 'Time', 'Distance', 'Pace', 'Heart rate'])
    expect(cells(rows[1])).toEqual(['1', '5:00', '1 km', '5:00 /km', '150 bpm'])
    expect(cells(rows[3])).toEqual(['3', '2:00', '0.4 km', '5:00 /km', '–'])
  })

  it('in miles for a profile in pounds', async () => {
    mocks.S.unit = 'lb'
    await open('i1')
    expect(cells(host.querySelectorAll('table.act-laps tr')[1])).toEqual(['1', '5:00', '0.62 mi', '8:03 /mi', '150 bpm'])
  })

  it('no table for an activity without laps, or with one', async () => {
    await open('i2')
    expect(host.querySelector('table.act-laps')).toBe(null)
    await open('i3')
    expect(host.querySelector('table.act-laps')).toBe(null)
  })

  it('saving an edit keeps the laps', async () => {
    await open('i1')
    const note = host.querySelector('textarea')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(note, 'windy')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent.includes('Save')).click())
    expect(mocks.S.activities.i1).toMatchObject({ note: 'windy', laps: LAPS })
  })
})

describe('one rule for every activity distance', () => {
  it('a profile in pounds that chose km/h sees km in the History row, as in the laps table', async () => {
    mocks.S = { ...mocks.S, unit: 'lb', speedUnit: 'kmh' }
    await act(async () => root.render(<ActivityRow a={{ id: 'i1', ...imported({ km: 10 }) }} />))
    expect(host.querySelector('.act-row .ss').textContent).toContain('10 km')
    await open('i1')
    expect(cells(host.querySelectorAll('table.act-laps tr')[1])).toContain('1 km')
  })
  it('miles in both with mph', async () => {
    mocks.S = { ...mocks.S, unit: 'kg', speedUnit: 'mph' }
    await act(async () => root.render(<ActivityRow a={{ id: 'i1', ...imported({ km: 10 }) }} />))
    expect(host.querySelector('.act-row .ss').textContent).toContain('6.2 mi')
  })
})

describe('a distance typed by hand (R13 gap)', () => {
  const distField = () => [...host.querySelectorAll('.stp-w')].find(w => w.querySelector('.stp-l').textContent === 'Distance (optional)')?.querySelector('input') || null
  const setValue = (input, v) => act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })) })
  const tap = async text => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text).click())
  const saved = () => Object.entries(mocks.S.activities).find(([id]) => id.startsWith('m'))?.[1]

  it('a run logged by hand keeps its distance in km, and its gear counts it', async () => {
    mocks.S.gear = { g1: { name: 'Pegasus', kind: 'shoes', sport: 'run', _ts: 1 } }
    await open(null)
    expect(distField()).toBeTruthy()
    await setValue(distField(), '5')
    await tap('Save')
    expect(saved()).toMatchObject({ sport: 'run', km: 5, gear: 'g1', src: 'manual' })
    expect(gearTotals(mocks.S).g1.km).toBe(5)
  })

  it('in the profile\'s distance unit: miles typed, km stored', async () => {
    mocks.S.speedUnit = 'mph'
    await open(null)
    expect(distField().closest('.stp').textContent).toContain('mi')
    await setValue(distField(), '3.1')
    await tap('Save')
    expect(saved().km).toBeCloseTo(4.99, 2)
  })

  it('no distance field for a sport that does not cover ground, and none saved', async () => {
    await open(null)
    await setValue(distField(), '5')
    await tap('Yoga & pilates')
    expect(distField()).toBe(null)
    await tap('Save')
    expect(saved()).toMatchObject({ sport: 'yoga' })
    expect('km' in saved()).toBe(false)
  })

  it('left empty, a run has no distance', async () => {
    await open(null)
    await tap('Save')
    expect('km' in saved()).toBe(false)
  })

  it('editing an imported run keeps its own distance and laps to the metre, in miles too', async () => {
    mocks.S.unit = 'lb'
    mocks.S.activities.i1 = imported({ laps: LAPS, km: 2.437 })
    await open('i1')
    expect(distField().value).toBe('1.52')
    await tap('Save')
    expect(mocks.S.activities.i1).toMatchObject({ km: 2.44, laps: LAPS })
  })

  it('an imported run\'s distance can still be corrected', async () => {
    await open('i1')
    await setValue(distField(), '2.6')
    await tap('Save')
    expect(mocks.S.activities.i1).toMatchObject({ km: 2.6, laps: LAPS })
  })
})
