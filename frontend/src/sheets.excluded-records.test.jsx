// @vitest-environment happy-dom
// B11 (KEEP-LOCAL) on screen: an exercise left out of statistics keeps its records inside its own
// history and says, where the records are, that they are left out; and no workout page hands it a
// trophy it did not earn for the statistics. The log itself is untouched either way.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exerciseHistorySheet, workoutDetailSheet } from './sheets.jsx'
import { withStatsOff } from './lib/stats-exclude.js'

const BENCH = '0025', SQUAT = '0043'
const DAY = 86400000
const T0 = Date.UTC(2026, 2, 2, 9)
const iso = i => new Date(T0 + i * DAY).toISOString().slice(0, 10)
const done = (w, r) => ({ w, r, done: true })
const session = (i, rows, extra = {}) => ({
  id: 'w' + i, d: iso(i), start: T0 + i * DAY, end: T0 + i * DAY + 3600000, name: 'Push', vol: 0,
  entries: rows, ...extra,
})
const lift = (id, w, r = 5, n = 3) => ({ id, target: { mode: 'reps', bodyweight: false }, sets: Array.from({ length: n }, () => done(w, r)) })

const mounted = []
function renderTop() {
  const sheet = useUI.getState().sheets.at(-1)
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return host
}
const heading = (host, text) => [...host.querySelectorAll('h4')].find(h => h.textContent.trim() === text)

const log = [
  session(0, [lift(BENCH, 100), lift(SQUAT, 120)]),
  session(2, [lift(BENCH, 110), lift(SQUAT, 130)], { prs: [BENCH, SQUAT] }),
]

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  useUI.setState({ sheets: [], toastMsg: '' })
  // Every test starts from the same profile: the switch itself is part of what each one sets.
  useStore.setState(s => ({ S: { ...s.S, unit: 'kg', workouts: log, active: null, routines: [], customEx: [], exStatsOff: {} } }))
  document.body.innerHTML = ''
})
afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

describe('the exercise’s own history, left out of statistics', () => {
  it('keeps its rep records and says so where they are', () => {
    useStore.setState(s => ({ S: { ...s.S, exStatsOff: withStatsOff({}, BENCH, true, 1) } }))
    exerciseHistorySheet(BENCH)
    const host = renderTop()
    expect(host.querySelector('.reptable'), 'the rep records are still there').not.toBeNull()
    expect(heading(host, 'Rep records'), 'the records block is shown').toBeTruthy()
    expect(heading(host, 'Rep records').nextElementSibling.textContent).toContain('Left out of statistics')
  })

  it('says nothing of the sort for an exercise that is counted', () => {
    exerciseHistorySheet(BENCH)
    const host = renderTop()
    expect(host.querySelector('.reptable')).not.toBeNull()
    expect(host.querySelector('[data-records-excluded]')).toBeNull()
  })

  it('labels the hold, carry and cardio records the same way', () => {
    const plank = { id: '0451', target: { mode: 'time' }, sets: [{ sec: 60, done: true }] }
    useStore.setState(s => ({ S: { ...s.S, workouts: [session(0, [plank])], exStatsOff: withStatsOff({}, '0451', true, 1) } }))
    exerciseHistorySheet('0451')
    const host = renderTop()
    expect(heading(host, 'Records'), 'the motion records block is shown').toBeTruthy()
    expect(heading(host, 'Records').nextElementSibling.textContent).toContain('Left out of statistics')
  })
})

describe('a workout’s page', () => {
  it('gives no trophy to the exercise left out, and still shows its sets', () => {
    useStore.setState(s => ({ S: { ...s.S, exStatsOff: withStatsOff({}, BENCH, true, 1) } }))
    workoutDetailSheet(log[1])
    const host = renderTop()
    expect(host.querySelectorAll('.pr'), 'only the counted exercise keeps its PR badge').toHaveLength(1)
    expect(host.textContent).toContain('Left out of statistics')
    expect(host.textContent).toContain('110')
  })

  it('gives both trophies when nothing is left out', () => {
    workoutDetailSheet(log[1])
    const host = renderTop()
    expect(host.querySelectorAll('.pr')).toHaveLength(2)
    expect(host.textContent).not.toContain('Left out of statistics')
  })
})
