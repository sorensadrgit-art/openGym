// @vitest-environment happy-dom
// N5: the favourite lifts card on Home: each starred lift with its best estimated 1RM, what it
// gained over 8 weeks and its goal, in the lift's own unit. Tapping a lift opens its history.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from '../lib/exercises-data.js'
import { exerciseNameFor } from '../lib/i18n.js'
import { withExGoal } from '../lib/ex-goals.js'
import { withExUnit } from '../lib/ex-unit.js'
import FavLifts from './FavLifts.jsx'

const lift = EXDB.find(e => e.bp !== 'cardio' && e.eq === 'barbell')
const DAY = 86400000
const done = (w, r) => ({ w, r, done: true })
const wo = (id, daysAgo, sets) => {
  const start = Date.now() - daysAgo * DAY
  return { id, d: new Date(start).toISOString().slice(0, 10), start, entries: [{ id: lift.id, target: { mode: 'reps' }, sets }] }
}
const base = () => ({ unit: 'kg', favEx: [lift.id], workouts: [wo('a', 70, [done(100, 1)]), wo('b', 7, [done(110, 1)])] })
const mounted = []
function render(node) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push([root, host])
  act(() => root.render(node))
  return host
}
beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true })
afterEach(() => { act(() => mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() })) })

describe('favourite lifts card', () => {
  it('shows each lift with its best and gain, and opens its history', () => {
    const onOpen = vi.fn()
    const host = render(<FavLifts S={base()} onOpen={onOpen} />)
    const row = host.querySelector('.fav-lift')
    expect(row.textContent).toContain(exerciseNameFor(lift))
    expect(row.textContent).toContain('110 kg')
    expect(row.textContent).toContain('+10 kg in 8 weeks')
    act(() => row.click())
    expect(onOpen).toHaveBeenCalledWith(lift.id)
  })

  it('shows the goal, and the numbers in the unit the lift is pinned to', () => {
    const S = { ...base(), exUnit: withExUnit({}, lift.id, 'lb', 1), exGoals: withExGoal({}, lift.id, { w: 120, r: 1 }, 1) }
    const text = render(<FavLifts S={S} onOpen={() => {}} />).querySelector('.fav-lift').textContent
    expect(text).toContain('242.5 lb')
    expect(text).toContain('Goal 264.6 lb × 1')
  })

  it('stays away without a favourite to show, or when switched off', () => {
    expect(render(<FavLifts S={{ ...base(), favEx: [] }} onOpen={() => {}} />).querySelector('.fav-lifts')).toBeNull()
    expect(render(<FavLifts S={{ ...base(), homeFavLifts: false }} onOpen={() => {}} />).querySelector('.fav-lifts')).toBeNull()
  })
})
