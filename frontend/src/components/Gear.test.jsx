// @vitest-environment happy-dom
// Shoes and kit (R13): the list with each piece's totals, the editor, and the chips that link an
// activity to one.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ S: null, sheets: [] }))
vi.mock('../store/useStore.js', () => {
  const snap = () => ({ S: mocks.S, update: fn => { const next = JSON.parse(JSON.stringify(mocks.S)); fn(next); mocks.S = next } })
  const useStore = selector => selector(snap())
  useStore.getState = snap
  return { useStore }
})
vi.mock('../store/useUI.js', () => {
  const snap = () => ({ toast: () => {}, openSheet: render => { mocks.sheets.push(render); return { close: () => {} } } })
  const useUI = selector => selector(snap())
  useUI.getState = snap
  return { useUI }
})

import { GearSheet, GearChips, gearLine } from './Gear.jsx'
import { activitySheet } from './ActivitySheet.jsx'
import { gearOf, withGear } from '../lib/gear.js'
import { activitiesOf } from '../lib/activities.js'
import { todayISO } from '../lib/format.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host
afterEach(() => { act(() => root.unmount()); host.remove(); mocks.sheets = [] })
function render(el) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(el))
}
const click = el => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const setValue = (input, v) => act(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })) })
const stepper = label => [...host.querySelectorAll('.stp-w')].find(w => w.querySelector('.stp-l').textContent === label).querySelector('input')

const today = todayISO()
const road = { name: 'Road shoes', kind: 'shoes', startKm: 100, lifeKm: 700, _ts: 1 }
const S1 = () => ({
  unit: 'kg',
  gear: { road, old: { name: 'Old trail shoes', kind: 'shoes', retired: true, _ts: 1 } },
  activities: {
    a: { d: today, sport: 'run', min: 50, km: 12, gear: 'road', src: 'import', _ts: 1 },
    b: { d: today, sport: 'run', min: 70, km: 20, gear: 'old', src: 'import', _ts: 1 },
  },
  workouts: [],
})

describe('the list', () => {
  it('shows each piece with its distance against its own expected life and its time, no verdict', () => {
    mocks.S = S1()
    render(<GearSheet />)
    const rows = [...host.querySelectorAll('.lrow')]
    expect(rows.map(r => r.querySelector('.lrow-t').textContent)).toEqual(['Road shoes', 'Old trail shoes'])
    expect(rows.map(r => r.querySelector('.lrow-s').textContent)).toEqual(['112 of 700 km · 50 min', 'Retired · 20 km · 1 h 10 min'])
    expect(host.querySelector('.red, .green, .met, .over')).toBeNull()
  })
  it('in miles on a profile that reads miles', () => {
    expect(gearLine({ unit: 'lb' }, { km: 160.9344, lifeKm: 804.672, min: 120 })).toBe('100 of 500 mi · 2 h')
  })
  it('offers to add the first piece when there is none', () => {
    mocks.S = { unit: 'kg' }
    render(<GearSheet />)
    expect(host.querySelector('.lrow')).toBeNull()
    expect(button('Add gear')).toBeDefined()
  })
})

describe('the editor', () => {
  it('adds a pair of shoes: name, the distance already on them, an expected life, a default sport; nothing filled in for you', () => {
    mocks.S = { unit: 'lb' }
    render(<GearSheet />)
    click(button('Add gear'))
    expect(button('Add').disabled).toBe(true)
    expect(stepper('Expected life (optional)').value).toBe('0')
    setValue(host.querySelector('input[aria-label="Name"]'), 'Pegasus 41')
    setValue(stepper('Distance already on it'), '10')
    setValue(stepper('Expected life (optional)'), '500')
    expect(host.querySelector('.stp .val i').textContent).toBe('mi')
    click(host.querySelector('[data-sport="run"]'))
    click(button('Add'))
    const [g] = gearOf(mocks.S)
    expect(g).toMatchObject({ name: 'Pegasus 41', kind: 'shoes', startKm: 16.093, lifeKm: 804.672, from: today, sport: 'run' })
    expect(g.retired).toBeUndefined()
  })
  it('a piece without an expected life stores none', () => {
    mocks.S = { unit: 'kg' }
    render(<GearSheet />)
    click(button('Add gear'))
    setValue(host.querySelector('input[aria-label="Name"]'), 'Road bike')
    click(host.querySelector('[data-kind="bike"]'))
    click(button('Add'))
    expect(gearOf(mocks.S)[0]).toEqual({ id: expect.any(String), name: 'Road bike', kind: 'bike', from: today })
  })
  it('retires a piece, which keeps its numbers, and removes one with a stamped empty entry', () => {
    mocks.S = S1()
    render(<GearSheet />)
    click(host.querySelector('.lrow'))
    expect(stepper('Distance already on it').value).toBe('100')
    click(host.querySelector('[role="switch"]'))
    click(button('Save'))
    expect(mocks.S.gear.road).toMatchObject({ name: 'Road shoes', startKm: 100, lifeKm: 700, retired: true })
    click([...host.querySelectorAll('.lrow')].find(r => r.textContent.includes('Old trail shoes')))
    click(button('Remove gear'))
    expect(mocks.S.gear.old).toEqual({ _ts: expect.any(Number) })
    expect(gearOf(mocks.S).map(g => g.id)).toEqual(['road'])
  })
  it('a sync while a piece is being changed keeps what was typed, and Save writes it', () => {
    mocks.S = S1()
    render(<GearSheet />)
    click(host.querySelector('.lrow'))
    setValue(host.querySelector('input[aria-label="Name"]'), 'Road shoes v2')
    setValue(stepper('Expected life (optional)'), '800')
    // Another device renames this pair and adds a bike; the store hands the sheet the new profile.
    mocks.S = { ...mocks.S, gear: { ...mocks.S.gear, road: { ...road, name: 'Road shoes (old)', lifeKm: 600, _ts: 2 }, bike: { name: 'Road bike', kind: 'bike', _ts: 2 } } }
    act(() => root.render(<GearSheet />))
    expect(host.querySelector('[data-gear-edit]')).not.toBeNull()
    expect(host.querySelector('input[aria-label="Name"]').value).toBe('Road shoes v2')
    expect(stepper('Expected life (optional)').value).toBe('800')
    click(button('Save'))
    expect(mocks.S.gear.road).toMatchObject({ name: 'Road shoes v2', startKm: 100, lifeKm: 800 })
    expect(mocks.S.gear.bike).toMatchObject({ name: 'Road bike', kind: 'bike' })
  })
})

describe('linking a session', () => {
  it('no chips at all while there is no gear', () => {
    mocks.S = { unit: 'kg' }
    render(<GearChips value={null} onChange={() => {}} />)
    expect(host.querySelector('[data-gear-chips]')).toBeNull()
  })
  it('offers what is in use, and keeps a retired piece that is already linked', () => {
    mocks.S = S1()
    render(<GearChips value={null} onChange={() => {}} />)
    expect([...host.querySelectorAll('[data-gear]')].map(b => b.dataset.gear)).toEqual(['road'])
    act(() => root.render(<GearChips value="old" onChange={() => {}} />))
    expect([...host.querySelectorAll('[data-gear]')].map(b => b.dataset.gear)).toEqual(['road', 'old'])
    expect(host.querySelector('[data-gear="old"]').getAttribute('aria-checked')).toBe('true')
  })
  it('a new run starts on the default shoes; another choice, or none, is saved as picked', () => {
    mocks.S = { unit: 'kg', workouts: [], activities: {}, gear: withGear(withGear({}, 'road', { name: 'Road shoes', kind: 'shoes', sport: 'run' }, 1), 'spare', { name: 'Spare', kind: 'shoes' }, 1) }
    activitySheet({ day: today })
    render(mocks.sheets.pop()(() => {}))
    expect(host.querySelector('[data-gear="road"]').getAttribute('aria-checked')).toBe('true')
    click(button('Save'))
    expect(activitiesOf(mocks.S)[0].gear).toBe('road')
    act(() => root.unmount())
    activitySheet({ day: today })
    render(mocks.sheets.pop()(() => {}))
    click(button('No gear'))
    click(button('Save'))
    expect(activitiesOf(mocks.S).filter(a => !a.gear)).toHaveLength(1)
  })
  it('an existing activity keeps its own link, and can be moved to other gear', () => {
    mocks.S = S1()
    activitySheet({ id: 'a' })
    render(mocks.sheets.pop()(() => {}))
    expect(host.querySelector('[data-gear="road"]').getAttribute('aria-checked')).toBe('true')
    expect(host.querySelector('[data-gear="old"]')).toBeNull()
    click(button('No gear'))
    click(button('Save'))
    expect(mocks.S.activities.a.gear).toBeUndefined()
    expect(mocks.S.activities.a.km).toBe(12)
  })
})
