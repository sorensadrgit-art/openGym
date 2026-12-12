// @vitest-environment happy-dom
// Routine variants end to end (#1022, lib/routine-variants.js), through the real store: Start asks
// which variant with the one up next picked, the session trains it and saves which one it was,
// and the turn after goes to the other. Each variant's lift keeps its own progress. A routine
// without variants starts exactly as before, with no question.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startFlow, finishWorkout } from './sheets.jsx'
import { DEF, useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { isWarmupRow } from './lib/workout-model.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const BENCH = '0025'
const ROW = '0027'
const clone = v => JSON.parse(JSON.stringify(v))
const S = () => useStore.getState().S
const upd = fn => act(() => useStore.getState().update(fn))
const work = e => e.sets.filter(s => !isWarmupRow(s)).map(s => `${s.w}x${s.r}`)
let root, host

function install(routines) {
  const st = clone(DEF)
  Object.assign(st, { routines, week: {}, active: null, workouts: [], weighIn: false })
  useStore.setState({ S: st, user: null })
}
const push = () => ({ id: 'P', name: 'Push', emoji: 'dumbbell', prog: 'linear',
  ex: [{ id: BENCH, sets: 2, reps: 5, weight: 100, mode: 'reps' }],
  variants: [{ id: 'vb', name: 'B', ex: [{ id: BENCH, sets: 2, reps: 8, weight: 80, mode: 'reps' }, { id: ROW, sets: 2, reps: 10, weight: 50, mode: 'reps' }] }] })

const buttons = () => [...host.querySelectorAll('button')]
const click = b => act(() => { b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) })
// Start on `day`: the variant sheet opens; it says which variant is picked, `pick` taps another.
function start(day, pick) {
  vi.setSystemTime(new Date(day + 'T17:00:00'))
  act(() => startFlow(['P']))
  const sheets = useUI.getState().sheets
  expect(sheets).toHaveLength(1)
  const close = () => useUI.getState().closeSheet(sheets[0].id)
  act(() => root.render(sheets[0].render(close)))
  expect(host.textContent).toContain('Which variant?')
  const picked = buttons().find(b => b.getAttribute('aria-pressed') === 'true').textContent
  if (pick) click(buttons().find(b => b.textContent === pick))
  click(buttons().find(b => b.textContent === 'Start'))
  act(() => root.render(null))
  return picked
}
function trainActive(day) {
  vi.setSystemTime(new Date(day + 'T18:00:00'))
  upd(s => s.active.entries.forEach(e => e.sets.forEach(x => { x.done = true })))
  act(() => finishWorkout())
  useUI.setState({ sheets: [] })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  localStorage.clear()
  useUI.setState({ sheets: [] })
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers() })

describe('routine variants, start to finish', () => {
  it('alternates A and B, records which ran, and each plan of the lift progresses on its own', () => {
    install([push()])
    expect(start('2026-09-07')).toBe('A')
    expect('variants' in S().active).toBe(false)
    expect(S().active.entries.map(e => e.id)).toEqual([BENCH])
    trainActive('2026-09-07')
    expect('variants' in S().workouts[0]).toBe(false)

    expect(start('2026-09-09')).toBe('B')
    expect(S().active.variants).toEqual({ P: 'vb' })
    expect(S().active.entries.map(e => [e.id, e.rid])).toEqual([[BENCH, 'P'], [ROW, 'P']])
    expect(work(S().active.entries[0])).toEqual(['80x8', '80x8'])
    trainActive('2026-09-09')
    expect(S().workouts.at(-1).variants).toEqual({ P: 'vb' })

    // A again, its bench going on from A's 100 x 5, not from B's 80 x 8.
    expect(start('2026-09-11')).toBe('A')
    expect(work(S().active.entries[0])).toEqual(['102.5x5', '102.5x5'])
    trainActive('2026-09-11')

    // B is up next; picking A instead trains A, and B stays up next after it.
    expect(start('2026-09-13', 'A')).toBe('B')
    expect('variants' in S().active).toBe(false)
    trainActive('2026-09-13')
    expect(start('2026-09-15')).toBe('B')
    expect(work(S().active.entries[0])).toEqual(['82.5x8', '82.5x8'])
  })

  it('a routine without variants starts at once, as before', () => {
    install([{ id: 'L', name: 'Legs', emoji: 'dumbbell', ex: [{ id: BENCH, sets: 2, reps: 5, weight: 60, mode: 'reps' }] }])
    vi.setSystemTime(new Date('2026-09-07T17:00:00'))
    act(() => startFlow(['L']))
    expect(useUI.getState().sheets).toHaveLength(0)
    expect(S().active?.routineIds).toEqual(['L'])
    expect('variants' in S().active).toBe(false)
  })
})
