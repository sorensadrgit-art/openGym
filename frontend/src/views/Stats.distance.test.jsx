// @vitest-environment happy-dom
// Carries and sleds in Stats (N18): charted by their distance, in the unit the exercise is shown
// in everywhere else (lib/distance.js mUnitOf, yards when its target says so), from the metres
// the sets are stored in. A loaded carry was charted by its load before, labelled in metres.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Stats from './Stats.jsx'

const mocks = vi.hoisted(() => ({ charts: [], S: null }))
vi.mock('../store/useStore.js', () => ({ useStore: selector => selector({ S: mocks.S }) }))
vi.mock('react-router-dom', () => ({ useNavigate: () => () => {} }))
vi.mock('../sheets.jsx', () => ({
  bwSheet: () => {}, goalSheet: () => {}, calendarSheet: () => {}, workoutDetailSheet: () => {}, exerciseHistorySheet: () => {},
  WorkoutRow: () => null, bwDeltaColor: () => 'inherit',
}))
vi.mock('../components/LineChart.jsx', () => ({ default: props => { mocks.charts.push(props); return null } }))
vi.mock('../components/Heatmap.jsx', () => ({ default: () => null }))
vi.mock('../components/BodyMap.jsx', () => ({ default: () => null, BodyMapLegend: () => null }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const FARMERS_WALK = '2133'
const YD = 0.9144
const session = (d, metres, mUnit) => ({
  id: d, d, start: Date.parse(d + 'T10:00:00Z'), end: Date.parse(d + 'T10:40:00Z'), name: 'Strongman',
  entries: [{ id: FARMERS_WALK, target: { id: FARMERS_WALK, mode: 'distance', sets: metres.length, m: 20, ...(mUnit ? { mUnit } : {}) },
    sets: metres.map(m => ({ m, w: 32, done: true })) }],
})
let root, host
afterEach(() => { act(() => root.unmount()); host.remove(); mocks.charts = [] })

function mount(workouts) {
  mocks.S = { unit: 'kg', body: 'male', effort: 'none', targetW: null, bodyweight: [], routines: [], exWeights: {}, workouts }
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(<Stats />))
  // the exercise chart: the one not in the profile's weight unit (that is Body weight's)
  return mocks.charts.filter(c => c.unit !== mocks.S.unit).at(-1)
}

describe('Stats: carries and sleds by distance', () => {
  it('charts the longest distance per workout in yards for an exercise shown in yards', () => {
    // the first session was logged in metres; the exercise is in yards now, so all of it reads in yards
    const chart = mount([session('2026-09-01', [20 * YD, 30 * YD]), session('2026-09-08', [40 * YD], 'yd')])
    expect(chart.unit).toBe('yd')
    expect(chart.points.map(p => p.y)).toEqual([30, 40])
    expect(host.textContent).toContain('Longest distance per workout')
    expect(host.textContent).toContain('Best: 40 yd')
    expect(host.textContent).not.toMatch(/\d m\b/)
    // the picker names the exercise with its distance, in yards too
    expect(host.textContent).toContain('40 yd · 32')
  })

  it('stays in metres for an exercise shown in metres', () => {
    const chart = mount([session('2026-09-01', [20, 25]), session('2026-09-08', [40])])
    expect(chart.unit).toBe('m')
    expect(chart.points.map(p => p.y)).toEqual([25, 40])
    expect(host.textContent).toContain('Best: 40 m')
    expect(host.textContent).toContain('40 m · 32')
  })
})
