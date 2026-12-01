// @vitest-environment happy-dom
// HydrationCard (pack Task 3.1): quick-add and custom mL, daily total, optional goal, delete/undo.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, test, vi } from 'vitest'
vi.mock('../../lib/api.js', () => ({ api: vi.fn(), remoteAuth: vi.fn(() => null) }))
vi.mock('../../lib/mobile.js', async original => ({ ...await original(), MOBILE: false }))
import HydrationCard from './HydrationCard.jsx'
import { DEF, useStore } from '../../store/useStore.js'
import { dailyWater } from '../../lib/nutrition/hydration.js'
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const DAY = '2026-11-14'
let host, root
const render = async () => act(async () => root.render(<HydrationCard day={DAY} />))
const click = async text => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === text).click())
const input = async (name, value) => act(async () => {
  const el = host.querySelector(`[name="${name}"]`)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const events = () => useStore.getState().S.hydrationEntries || []
beforeEach(() => {
  localStorage.clear()
  useStore.setState({ S: { ...structuredClone(DEF), modules: { nutrition: true } }, user: null, config: null, ready: true })
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); useStore.setState({ user: null, ready: false }) })

test('quick-add 250 then 500 totals 750 mL and stores two events', async () => {
  await render()
  expect(host.textContent).toContain('No water logged for this day.')
  await click('250 mL')
  await click('500 mL')
  expect(events()).toHaveLength(2)
  expect(dailyWater(useStore.getState().S, DAY).ml).toBe(750)
  expect(host.textContent).toContain('750 mL')
})

test('a custom amount adds once and clears the field', async () => {
  await render()
  await input('waterAmount', '330')
  await click('Add water')
  expect(events()).toHaveLength(1)
  expect(events()[0].ml).toBe(330)
  expect(host.querySelector('[name="waterAmount"]').value).toBe('')
})

test('a nonpositive or fractional custom amount is ignored', async () => {
  await render()
  for (const v of ['0', '-5', '1.5', 'abc', '100001']) {
    await input('waterAmount', v)
    await click('Add water')
  }
  expect(events()).toHaveLength(0)
})

test('delete hides the event and undo brings it back', async () => {
  await render()
  await click('250 mL')
  await click('Delete')
  expect(dailyWater(useStore.getState().S, DAY).ml).toBe(0)
  expect(host.textContent).toContain('Water deleted')
  await click('Undo')
  expect(dailyWater(useStore.getState().S, DAY).ml).toBe(250)
})

test('the person can set and clear their own goal', async () => {
  await render()
  await input('waterGoal', '2000')
  await click('Save')
  expect(useStore.getState().S.waterGoalMl).toBe(2000)
  expect(host.textContent).toContain('2,000 mL')
  await input('waterGoal', '0')
  await click('Save')
  expect(useStore.getState().S.waterGoalMl).toBeUndefined()
})