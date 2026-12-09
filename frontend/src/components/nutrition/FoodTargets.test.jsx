// @vitest-environment happy-dom
// FoodTargets (R8, D20): the person's own optional daily targets. Empty until set, nothing
// suggested, each one set and cleared on its own, invalid input saves nothing.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, test, vi } from 'vitest'
vi.mock('../../lib/api.js', () => ({ api: vi.fn(), remoteAuth: vi.fn(() => null) }))
import FoodTargets from './FoodTargets.jsx'
import { DEF, useStore } from '../../store/useStore.js'
import { targetsOf } from '../../lib/nutrition/targets.js'
globalThis.IS_REACT_ACT_ENVIRONMENT = true
let host, root
const render = async () => act(async () => root.render(<FoodTargets />))
const click = async text => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === text).click())
const field = nutrient => host.querySelector(`[name="foodTarget-${nutrient}"]`)
const input = async (nutrient, value) => act(async () => {
  const el = field(nutrient)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const saved = () => targetsOf(useStore.getState().S)
beforeEach(() => {
  localStorage.clear()
  useStore.setState({ S: { ...structuredClone(DEF), modules: { nutrition: true } }, user: null, config: null, ready: true })
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); useStore.setState({ user: null, ready: false }) })

test('starts empty: no value and no suggested number in any field', async () => {
  await render()
  for (const n of ['energyKcal', 'proteinG', 'carbohydrateG', 'fatG']) {
    expect(field(n).value, n).toBe('')
    expect(field(n).getAttribute('placeholder') || '', n).toBe('')
  }
  expect(host.textContent).toContain('Daily targets')
})

test('the person sets energy and protein; the others stay unset', async () => {
  await render()
  await input('energyKcal', '2200')
  await input('proteinG', '140')
  await click('Save targets')
  expect(saved()).toEqual({ energyKcal: 2200, proteinG: 140, carbohydrateG: null, fatG: null })
  expect(field('energyKcal').value).toBe('2200')
})

test('emptying one field removes only that target', async () => {
  useStore.setState(s => ({ S: { ...s.S, foodTargetKcal: 2200, foodTargetFatG: 70 } }))
  await render()
  expect(field('energyKcal').value).toBe('2200')
  await input('energyKcal', '')
  await click('Save targets')
  expect(saved()).toEqual({ energyKcal: null, proteinG: null, carbohydrateG: null, fatG: 70 })
  expect('foodTargetKcal' in useStore.getState().S).toBe(false)
})

test('an invalid field saves nothing, throws nothing and asks that field to explain', async () => {
  useStore.setState(s => ({ S: { ...s.S, foodTargetKcal: 2200 } }))
  await render()
  expect(field('energyKcal').getAttribute('max')).toBe('20000')
  expect(field('fatG').getAttribute('max')).toBe('2000')
  for (const v of ['1.5', '-5', '20001']) {
    const report = vi.fn()
    field('energyKcal').reportValidity = report
    await input('proteinG', '140')
    await input('energyKcal', v)
    await click('Save targets')
    expect(report, v).toHaveBeenCalledTimes(1)
    expect(saved(), v).toEqual({ energyKcal: 2200, proteinG: null, carbohydrateG: null, fatG: null })
  }
})
