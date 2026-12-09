// @vitest-environment happy-dom
// When you train on Stats (R2): workouts by start hour and part of the day (lib/time-of-day.js),
// over the picked range, hidden until a handful of workouts have a start time. Counts only.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../sheets.jsx', () => ({
  bwSheet: vi.fn(), goalSheet: vi.fn(), calendarSheet: vi.fn(), workoutDetailSheet: vi.fn(),
  exerciseHistorySheet: vi.fn(), WorkoutRow: () => React.createElement('div'), bwDeltaColor: () => '', weighInsSheet: vi.fn(),
}))
vi.mock('../components/Heatmap.jsx', () => ({ default: () => React.createElement('div') }))
vi.mock('../components/LineChart.jsx', () => ({ default: () => React.createElement('div') }))
vi.mock('../components/BodyMap.jsx', () => ({ default: () => React.createElement('div'), BodyMapLegend: () => null }))

import { TimeOfDayCard } from './Stats.jsx'

const MIN = 60000
const DAY = 86400000
// A workout `daysAgo` days back, started at `hour` on this device's clock, 50 minutes long.
const at = (daysAgo, hour) => {
  const d = new Date(Date.now() - daysAgo * DAY)
  d.setHours(hour, 15, 0, 0)
  return { id: `w${daysAgo}-${hour}`, d: '2026-10-01', start: d.getTime(), end: d.getTime() + 50 * MIN, entries: [] }
}

let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const parts = () => [...host.querySelectorAll('.sbar-row')].map(el => el.textContent)
const card = () => host.querySelector('[data-time-of-day]')

describe('Stats — when you train', () => {
  it('stays hidden until five workouts have a start time', () => {
    const untimed = { id: 'x', d: '2026-10-01', entries: [] }
    act(() => root.render(<TimeOfDayCard S={{ workouts: [at(1, 7), at(2, 7), at(3, 18), at(4, 18), untimed] }} />))
    expect(card()).toBe(null)
  })

  it('shows each part of the day with its count, the hours as a chart with a text alternative, and the most frequent part', () => {
    const workouts = [at(1, 7), at(2, 18), at(3, 18), at(4, 19), at(5, 22)]
    act(() => root.render(<TimeOfDayCard S={{ workouts }} />))
    expect(card()).not.toBe(null)
    expect(parts()).toEqual(['Morning1', 'Midday0', 'Afternoon0', 'Evening3', 'Night1'])
    const chart = host.querySelector('[data-time-of-day] [role="img"]')
    expect(chart.children).toHaveLength(24)
    const label = chart.getAttribute('aria-label')
    expect(label).toContain('2 workouts')
    expect(label).toContain('1 workout')
    expect(card().textContent).toContain('Most often in the evening')
    expect(card().textContent).not.toMatch(/best|better/i)
  })

  it('keeps to the picked range and names no part when two share the most', () => {
    const workouts = [at(1, 7), at(2, 19), at(40, 19), at(50, 19), at(60, 19)]
    act(() => root.render(<TimeOfDayCard S={{ workouts }} />))
    expect(card().textContent).toContain('Most often in the evening')
    act(() => [...host.querySelectorAll('button')].find(b => b.textContent === '1W').click())
    expect(parts()).toEqual(['Morning1', 'Midday0', 'Afternoon0', 'Evening1', 'Night0'])
    expect(card().textContent).not.toContain('Most often')
  })

  it('says so when the range holds no timed workout', () => {
    const workouts = [at(40, 7), at(50, 7), at(60, 7), at(70, 7), at(80, 7)]
    act(() => root.render(<TimeOfDayCard S={{ workouts }} />))
    act(() => [...host.querySelectorAll('button')].find(b => b.textContent === '1W').click())
    expect(parts()).toEqual([])
    expect(card().textContent).toContain('No workouts with a start time in this period.')
  })
})
