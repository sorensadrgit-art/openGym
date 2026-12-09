// @vitest-environment happy-dom
// Your own goals for a month or a year (R3): the Stats card with each goal's progress, and the sheet
// that adds, changes and removes them.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ S: null }))
vi.mock('../store/useStore.js', () => ({
  useStore: selector => selector({ S: mocks.S, update: fn => { const next = JSON.parse(JSON.stringify(mocks.S)); fn(next); mocks.S = next } }),
}))
vi.mock('../store/useUI.js', () => ({ useUI: { getState: () => ({ openSheet: () => {} }) } }))

import PeriodGoalsCard, { PeriodGoalSheet } from './PeriodGoals.jsx'
import { periodGoalsOf, withPeriodGoal } from '../lib/period-goals.js'
import { todayISO } from '../lib/format.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host
afterEach(() => { act(() => root.unmount()); host.remove() })
function render(el) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(el))
}
const today = todayISO()
const lift = (id, w, r) => ({ id, d: today, start: Date.now() - 3600e3, end: Date.now(), entries: [{ id: '0025', sets: [{ w, r, done: true }] }] })
const run = (id, min, km) => ({ id, d: today, start: Date.now() - 3600e3, end: Date.now(), entries: [{ id: '0685', sets: [{ min, km, done: true }] }] })
const click = el => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const type = (input, v) => act(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })) })

describe('the card', () => {
  it('offers to add a goal when there is none', () => {
    mocks.S = { unit: 'kg', workouts: [lift('a', 100, 5)] }
    render(<PeriodGoalsCard S={mocks.S} />)
    expect(host.querySelector('[data-period-goals]')).not.toBeNull()
    expect(button('Add a goal')).toBeDefined()
    expect(host.querySelector('.cardio-goal-row')).toBeNull()
  })
  it('shows each goal\'s progress in the profile units, month goals then year goals, past the target too', () => {
    let m = withPeriodGoal({}, 'g1', { period: 'year', metric: 'volume', target: 500000 }, 1)
    m = withPeriodGoal(m, 'g2', { period: 'month', metric: 'workouts', target: 2 }, 1)
    m = withPeriodGoal(m, 'g3', { period: 'year', metric: 'distance', kind: 'run', target: 16.093 }, 1)
    mocks.S = { unit: 'lb', periodGoals: m, workouts: [lift('a', 100, 5), lift('b', 100, 5), lift('c', 100, 5), run('r', 30, 8.047)] }
    render(<PeriodGoalsCard S={mocks.S} />)
    const rows = [...host.querySelectorAll('.cardio-goal-row')]
    expect(rows.map(r => r.querySelector('.cg-name').textContent)).toEqual(['Workouts', 'Volume', 'Run · Distance'])
    expect(rows.map(r => r.querySelector('.cg-num').textContent)).toEqual(['4 of 2', '1,500 of 1,102,311 lb', '5 of 10 mi'])
    expect(rows[0].querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('2')
    expect(host.textContent).toContain('This month')
    expect(host.textContent).toContain('This year')
    // No verdict: a goal past its target looks like any other.
    expect(rows.some(r => r.classList.contains('met'))).toBe(false)
  })
})

describe('the sheet', () => {
  it('adds a month goal and a year goal, nothing filled in until a number is typed', () => {
    mocks.S = { unit: 'kg', workouts: [] }
    render(<PeriodGoalSheet />)
    click(button('Add a goal'))
    expect(host.querySelector('.stp input').value).toBe('0')
    expect(button('Add').disabled).toBe(true)
    type(host.querySelector('.stp input'), '16')
    click(button('Add'))
    expect(periodGoalsOf(mocks.S).map(({ id, ...g }) => g)).toEqual([{ period: 'month', metric: 'workouts', target: 16 }])
    click(button('Add a goal'))
    click(button('Every year'))
    click(button('Time'))
    type(host.querySelector('.stp input'), '100')
    expect(host.querySelector('.stp .val i').textContent).toBe('h')
    click(button('Add'))
    expect(periodGoalsOf(mocks.S).map(({ id, ...g }) => g)).toEqual([
      { period: 'month', metric: 'workouts', target: 16 },
      { period: 'year', metric: 'duration', target: 6000 },
    ])
  })
  it('asks for an activity for a distance, and none for volume', () => {
    mocks.S = { unit: 'kg', workouts: [] }
    render(<PeriodGoalSheet />)
    click(button('Add a goal'))
    expect(host.querySelector('[data-kind="any"]')).not.toBeNull()
    click(button('Distance'))
    expect(host.querySelector('[data-kind="any"]')).toBeNull()
    expect(host.querySelector('[data-kind="run"]').getAttribute('aria-checked')).toBe('true')
    click(button('Volume'))
    expect(host.querySelector('[data-kind]')).toBeNull()
    expect(host.querySelector('.stp .val i').textContent).toBe('kg')
  })
  it('changes and removes a goal', () => {
    mocks.S = { unit: 'kg', workouts: [], periodGoals: withPeriodGoal({}, 'g1', { period: 'month', metric: 'workouts', target: 12 }, 1) }
    render(<PeriodGoalSheet />)
    click(host.querySelector('.lrow'))
    expect(host.querySelector('.stp input').value).toBe('12')
    type(host.querySelector('.stp input'), '14')
    click(button('Save'))
    expect(periodGoalsOf(mocks.S)).toEqual([{ id: 'g1', period: 'month', metric: 'workouts', target: 14 }])
    click(host.querySelector('.lrow'))
    click(button('Remove goal'))
    expect(periodGoalsOf(mocks.S)).toEqual([])
    expect(mocks.S.periodGoals.g1).toEqual({ _ts: expect.any(Number) })
  })
  it('a sync while a goal is being changed keeps the typed number, and Save writes it', () => {
    mocks.S = { unit: 'kg', workouts: [], periodGoals: withPeriodGoal({}, 'g1', { period: 'month', metric: 'workouts', target: 12 }, 1) }
    render(<PeriodGoalSheet />)
    click(host.querySelector('.lrow'))
    type(host.querySelector('.stp input'), '14')
    // Another device changes this goal and adds one; the store hands the sheet the new profile.
    let m = withPeriodGoal(mocks.S.periodGoals, 'g1', { period: 'month', metric: 'workouts', target: 20 }, 2)
    mocks.S = { ...mocks.S, periodGoals: withPeriodGoal(m, 'g2', { period: 'year', metric: 'workouts', target: 150 }, 2) }
    act(() => root.render(<PeriodGoalSheet />))
    expect(host.querySelector('[data-period-goal-edit]')).not.toBeNull()
    expect(host.querySelector('.stp input').value).toBe('14')
    click(button('Save'))
    expect(periodGoalsOf(mocks.S)).toEqual([
      { id: 'g1', period: 'month', metric: 'workouts', target: 14 },
      { id: 'g2', period: 'year', metric: 'workouts', target: 150 },
    ])
  })
})
