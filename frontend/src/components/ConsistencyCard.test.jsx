// @vitest-environment happy-dom
// N12: the consistency grades on Stats (lib/consistency-grade.js), one letter per window.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
vi.mock('../lib/format.js', async orig => ({ ...(await orig()), todayISO: () => '2026-03-04' }))
const { default: ConsistencyCard } = await import('./ConsistencyCard.jsx')

let host, root
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })
const mount = S => act(() => root.render(<ConsistencyCard S={S} />))
const mondayBack = n => new Date(Date.parse('2026-03-02T12:00:00Z') - n * 7 * 86400000).toISOString().slice(0, 10)
const weeks = (n, perWeek) => Array.from({ length: n }, (_, i) => Array.from({ length: perWeek }, () => ({ d: mondayBack(i + 1), entries: [] }))).flat()
const routines = [{ id: 'a' }, { id: 'b' }]

describe('ConsistencyCard', () => {
  it('says nothing until four finished weeks are logged', () => {
    mount({ routines, week: {}, workouts: weeks(3, 1) })
    expect(host.innerHTML).toBe('')
  })
  it('grades each window the history covers, against the week plan, and says so', () => {
    mount({ routines, week: { 1: ['a'], 4: ['b'] }, workouts: weeks(13, 1) })
    expect(host.textContent).toContain('Target: 2 workouts a week, from your week plan')
    const tiles = [...host.querySelectorAll('[data-grade]')]
    expect(tiles.map(el => el.dataset.grade)).toEqual(['D', 'D'])
    expect(tiles[0].textContent).toContain('Last 4 weeks')
    expect(tiles[0].textContent).toContain('50%')
  })
  it('without a plan the target is a workout every week', () => {
    mount({ routines, week: {}, workouts: weeks(4, 1) })
    expect(host.textContent).toContain('Target: a workout every week')
    expect(host.querySelector('[data-grade]').dataset.grade).toBe('A')
  })
})
