// @vitest-environment happy-dom
// N3: an exercise's history sheet shows its goal and how far along it is, and opens an editor to
// set, change or remove it. Weights are typed and shown in the exercise's own unit.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { DEF, useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exerciseHistorySheet } from './sheets.jsx'
import { EXDB } from './lib/exercises-data.js'
import { withExGoal } from './lib/ex-goals.js'
import { withExUnit } from './lib/ex-unit.js'

const lift = EXDB.find(e => e.bp !== 'cardio' && e.eq === 'barbell').id
const clone = v => JSON.parse(JSON.stringify(v))
const mounted = []
function mountTopSheet() {
  const sheet = useUI.getState().sheets.at(-1)
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return host
}
const done = (w, r) => ({ w, r, done: true })
const workout = (id, d, sets) => ({
  id, d, start: new Date(d + 'T17:00:00').getTime(), end: new Date(d + 'T18:00:00').getTime(), name: 'Legs',
  prs: [], routineIds: [], entries: [{ id: lift, target: { mode: 'reps' }, sets }],
})
const setState = extra => useStore.setState(st => ({ S: { ...st.S, ...extra } }))
const button = (host, text) => [...host.querySelectorAll('button')].find(b => b.textContent.includes(text))

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  useUI.setState({ sheets: [], toast: vi.fn() })
  const S = clone(DEF)
  Object.assign(S, { unit: 'kg', routines: [], workouts: [workout('w1', '2026-11-01', [done(90, 5)])], active: null })
  useStore.setState({ S, user: null })
  document.body.innerHTML = ''
})
afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

describe('a goal in the exercise history sheet (N3)', () => {
  it('offers to set one, and saves what the editor shows', () => {
    exerciseHistorySheet(lift)
    const host = mountTopSheet()
    act(() => button(host, 'Set a goal').click())
    const editor = mountTopSheet()
    act(() => button(editor, 'Save goal').click())
    // The best for 5 reps, one step up.
    expect(useStore.getState().S.exGoals[lift]).toMatchObject({ w: 92.5, r: 5 })
  })

  it('shows how far along the goal is, and the date it is for', () => {
    setState({ exGoals: withExGoal({}, lift, { w: 100, r: 5, by: '2099-03-01' }, 1) })
    exerciseHistorySheet(lift)
    const text = mountTopSheet().querySelector('.ex-goal-line').textContent
    expect(text).toContain('Goal 100 kg × 5')
    expect(text).toContain('90% there')
    expect(text).toContain('by ')
  })

  it('says when it is reached, and when its date has passed', () => {
    setState({ exGoals: withExGoal({}, lift, { w: 90, r: 5 }, 1) })
    exerciseHistorySheet(lift)
    expect(mountTopSheet().querySelector('.ex-goal-line').textContent).toContain('reached!')
    setState({ exGoals: withExGoal({}, lift, { w: 100, r: 5, by: '2020-01-01' }, 2) })
    exerciseHistorySheet(lift)
    expect(mountTopSheet().querySelector('.ex-goal-line').textContent).toContain('was due')
  })

  it('shows and keeps a goal in the unit the exercise is pinned to', () => {
    setState({ exUnit: withExUnit({}, lift, 'lb', 1), exGoals: withExGoal({}, lift, { w: 100, r: 5 }, 1) })
    exerciseHistorySheet(lift)
    const host = mountTopSheet()
    expect(host.querySelector('.ex-goal-line').textContent).toContain('Goal 220.5 lb × 5')
    act(() => host.querySelector('.ex-goal-line').click())
    const editor = mountTopSheet()
    act(() => button(editor, 'Save goal').click())
    expect(useStore.getState().S.exGoals[lift]).toMatchObject({ w: 100, r: 5 })
  })

  it('keeps the dumbbell meaning an existing goal was set in when it is edited', () => {
    // Set as 30 each; the exercise has since switched to logging the total. Saving must not turn
    // the goal into 30 total (half the target).
    setState({ dbLoad: { [lift]: 'total' }, exGoals: withExGoal({}, lift, { w: 30, r: 5, as: 'each' }, 1) })
    exerciseHistorySheet(lift)
    const host = mountTopSheet()
    act(() => host.querySelector('.ex-goal-line').click())
    const editor = mountTopSheet()
    act(() => button(editor, 'Save goal').click())
    expect(useStore.getState().S.exGoals[lift]).toMatchObject({ w: 30, r: 5, as: 'each' })
  })

  it('removes it', () => {
    setState({ exGoals: withExGoal({}, lift, { w: 100, r: 5 }, 1) })
    exerciseHistorySheet(lift)
    const host = mountTopSheet()
    act(() => host.querySelector('.ex-goal-line').click())
    const editor = mountTopSheet()
    act(() => button(editor, 'Remove goal').click())
    expect(useStore.getState().S.exGoals[lift]).toMatchObject({ w: null })
  })
})
