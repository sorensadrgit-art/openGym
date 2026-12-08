// @vitest-environment happy-dom
// N6: one line on the streak card for a moment a year or more ago this week; tapping it opens
// that workout.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from '../lib/exercises-data.js'
import { exerciseNameFor } from '../lib/i18n.js'
import { isoOf } from '../lib/format.js'
import { withExUnit } from '../lib/ex-unit.js'
import Anniversary from './Anniversary.jsx'

const lift = EXDB.find(e => e.bp !== 'cardio' && e.eq === 'barbell')
// Today's calendar day `years` back, from local noon (DST-safe).
const yearsAgo = (years, days = 0) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - days); d.setFullYear(d.getFullYear() - years); return isoOf(d) }
const wo = (id, d, sets, prs = []) => ({ id, d, start: Date.parse(d + 'T10:00:00'), entries: [{ id: lift.id, sets }], prs })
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

describe('anniversary line', () => {
  it('names a record from a year ago and opens that workout', () => {
    const pr = wo('pr', yearsAgo(1), [{ w: 100, r: 3, done: true }], [lift.id])
    const S = { unit: 'kg', workouts: [wo('old', yearsAgo(3, 40), [{ w: 50, r: 5, done: true }]), pr] }
    const onOpen = vi.fn()
    const host = render(<Anniversary S={S} onOpen={onOpen} />)
    const line = host.querySelector('.anniv-line')
    expect(line.textContent).toContain('A year ago: ' + exerciseNameFor(lift) + ' 100 kg, a record then')
    act(() => line.click())
    expect(onOpen).toHaveBeenCalledWith(pr)
  })

  it('shows the record in the unit the exercise is pinned to', () => {
    const pr = wo('pr', yearsAgo(1), [{ w: 100, r: 3, done: true }], [lift.id])
    const S = { unit: 'kg', exUnit: withExUnit({}, lift.id, 'lb', 1), workouts: [wo('old', yearsAgo(3, 40), [{ w: 50, r: 5, done: true }]), pr] }
    const text = render(<Anniversary S={S} onOpen={() => {}} />).querySelector('.anniv-line').textContent
    expect(text).toContain(exerciseNameFor(lift) + ' 220.5 lb, a record then')
  })

  it('counts the years for the first workout', () => {
    const S = { unit: 'kg', workouts: [wo('first', yearsAgo(2, 2), [{ w: 50, r: 5, done: true }])] }
    expect(render(<Anniversary S={S} onOpen={() => {}} />).querySelector('.anniv-line').textContent).toContain('2 years ago: your first workout')
  })

  it('stays away when there is nothing to remember this week', () => {
    const S = { unit: 'kg', workouts: [wo('a', yearsAgo(1, 30), [{ w: 50, r: 5, done: true }])] }
    expect(render(<Anniversary S={S} onOpen={() => {}} />).querySelector('.anniv-line')).toBeNull()
  })
})
