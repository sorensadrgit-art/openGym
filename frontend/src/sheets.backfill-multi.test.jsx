// @vitest-environment happy-dom
// One submission saving every reviewed session from one pasted text (A05 continuation): the
// Log all path of LogPastWorkout, wired to lib/log-text-sessions.js saveLogTextSessions.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { logPastWorkoutSheet, finishWorkoutNow } from './sheets.jsx'
import { todayISO } from './lib/format.js'
import { pickDate } from './components/DateField.test-util.js'
import { _setLangState } from './lib/i18n-core.js'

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
const button = (host, text) => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const typeText = (el, value) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
function type(el, value) {
  Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
// Open LogPastWorkout on `iso`, open Log from text over it, paste `text`. Returns both sheets.
const openLogAll = (iso, text) => {
  logPastWorkoutSheet()
  const host = mountTopSheet()
  pickDate(host.querySelector('[data-datefield]'), iso)
  act(() => { button(host, 'Log from text').click() })
  const sheet = mountTopSheet()
  expect(sheet.querySelector('h3').textContent).toBe('Log from text')
  typeText(sheet.querySelector('textarea'), text)
  return { host, sheet }
}
const logAll = sheet => {
  const btn = button(sheet, 'Log all workouts')
  expect(btn).toBeTruthy()
  act(() => { btn.click() })
}

describe('log every session at once', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 7, 26, 21, 0))
    useUI.setState({ sheets: [], toasts: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg', active: null, routines: [], workouts: [], customEx: [], exAliases: {}, exWeights: {} } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }); vi.useRealTimers() })

  it('one submission saves several sessions, each its own workout', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nBench 80x8')
    logAll(sheet)
    const summary = mountTopSheet()
    expect(summary.textContent).toContain('Workouts logged')
    expect(summary.textContent).toContain('Saved 2 of 2')
    expect(useStore.getState().S.active).toBeNull()
    const saved = useStore.getState().S.workouts
    expect(saved).toHaveLength(2)
    expect(saved.map(w => w.d)).toEqual(['2020-01-02', '2020-01-03'])
    expect(saved[0].entries.map(e => e.id)).toEqual(['0043'])
    expect(saved[1].entries.map(e => e.id)).toEqual(['0025'])
    expect(saved[0].id).not.toBe(saved[1].id)
    expect(summary.textContent).not.toContain('Try again')
  })

  it('asks per session when its day already has a workout', () => {
    useStore.setState(s => ({ S: { ...s.S, workouts: [{ id: 'old', d: '2020-01-03', start: 1, end: 2, name: 'Old', entries: [], prs: [] }] } }))
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nBench 80x8')
    logAll(sheet)
    const prompt = mountTopSheet()
    expect(prompt.textContent).toContain('There is already a workout on that day.')
    expect(prompt.textContent).toContain('Workout 2 of 2')
    act(() => { button(prompt, 'Add as second workout').click() })
    const summary = mountTopSheet()
    expect(summary.textContent).toContain('Saved 2 of 2')
    const saved = useStore.getState().S.workouts
    expect(saved.filter(w => w.d === '2020-01-03')).toHaveLength(2)
    expect(saved.filter(w => w.d === '2020-01-02')).toHaveLength(1)
  })

  it('a replaced workout is replaced only for its own session, a skipped one stays out', () => {
    useStore.setState(s => ({ S: { ...s.S, workouts: [
      { id: 'keep', d: '2020-01-02', start: 1, end: 2, name: 'Old legs', entries: [], prs: [] },
      { id: 'drop', d: '2020-01-03', start: 3, end: 4, name: 'Old push', entries: [], prs: [] },
    ] } }))
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nBench 80x8')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Workout 1 of 2')
    act(() => { button(first, 'Replace').click() })
    const second = mountTopSheet()
    expect(second.textContent).toContain('Workout 2 of 2')
    act(() => { button(second, 'Cancel').click() })
    const summary = mountTopSheet()
    expect(summary.textContent).toContain('Saved 1 of 2')
    expect(summary.textContent).toContain('Skipped')
    const saved = useStore.getState().S.workouts
    expect(saved.find(w => w.id === 'keep')).toBeFalsy()
    expect(saved.find(w => w.id === 'drop')).toBeTruthy()
    expect(saved.filter(w => w.d === '2020-01-02')).toHaveLength(1)
    expect(saved.filter(w => w.d === '2020-01-03')).toHaveLength(1)
  })

  it('a failed session leaves the others saved, is reported, and keeps the pasted text', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 3x')
    logAll(sheet)
    const summary = mountTopSheet()
    expect(summary.textContent).toContain('Saved 1 of 2')
    expect(summary.textContent).toContain('Workout 2 of 2')
    expect(summary.textContent).toContain('Try again')
    const saved = useStore.getState().S.workouts
    expect(saved).toHaveLength(1)
    expect(saved[0].d).toBe('2020-01-02')
    expect(sheet.querySelector('textarea').value).toContain('blah blah 3x')
  })

  it('a retry writes nothing twice', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 3x')
    logAll(sheet)
    const first = mountTopSheet()
    expect(useStore.getState().S.workouts).toHaveLength(1)
    const firstId = useStore.getState().S.workouts[0].id
    act(() => { button(first, 'Try again').click() })
    const second = mountTopSheet()
    expect(second.textContent).toContain('Saved 1 of 2')
    expect(useStore.getState().S.workouts).toHaveLength(1)
    expect(useStore.getState().S.workouts[0].id).toBe(firstId)
    act(() => { button(second, 'Done').click() })
    logAll(sheet)
    const third = mountTopSheet()
    expect(third.textContent).toContain('Saved 1 of 2')
    const saved = useStore.getState().S.workouts
    expect(saved).toHaveLength(1)
    expect(saved[0].id).toBe(firstId)
  })

  it('a second submission while one is running does nothing', () => {
    useStore.setState(s => ({ S: { ...s.S, workouts: [{ id: 'old', d: '2020-01-02', start: 1, end: 2, name: 'Old', entries: [], prs: [] }] } }))
    const { sheet } = openLogAll('2020-01-09', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nBench 80x8')
    logAll(sheet)
    expect(useUI.getState().sheets).toHaveLength(3)
    const prompt = mountTopSheet()
    expect(prompt.textContent).toContain('There is already a workout on that day.')
    logAll(sheet)
    expect(useUI.getState().sheets).toHaveLength(3)
    act(() => { button(prompt, 'Add as second workout').click() })
    const summary = mountTopSheet()
    expect(summary.textContent).toContain('Saved 2 of 2')
    expect(useStore.getState().S.workouts.filter(w => w.d === '2020-01-02')).toHaveLength(2)
  })

  it('single-session importing behaves exactly as before', () => {
    const { sheet } = openLogAll('2020-01-02', 'Leg day\n\nSquat 140x5x3')
    expect(sheet.querySelector('[data-log-text-sessions]')).toBeNull()
    expect(button(sheet, 'Log all workouts')).toBeFalsy()
    act(() => { button(sheet, 'Continue').click() })
    expect(useUI.getState().sheets).toHaveLength(0)
    const A = useStore.getState().S.active
    expect(A).toMatchObject({ d: '2020-01-02', name: 'Leg day', routineIds: [] })
    expect(useStore.getState().S.workouts).toEqual([])
    act(() => finishWorkoutNow())
    expect(useStore.getState().S.workouts).toHaveLength(1)
    expect(useStore.getState().S.active).toBeNull()
  })

  it('writes nothing until every session’s day passes', () => {
    useUI.setState({ toast: vi.fn() })
    logPastWorkoutSheet()
    const host = mountTopSheet()
    pickDate(host.querySelector('[data-datefield]'), '2020-01-02')
    act(() => { type(host.querySelector('input[type=time]'), '23:30') })
    act(() => { button(host, 'Log from text').click() })
    const sheet = mountTopSheet()
    typeText(sheet.querySelector('textarea'), '2020-01-02\n\nSquat 100x5\n\n2026-08-26\n\nBench 80x8')
    logAll(sheet)
    expect(useStore.getState().S.workouts).toEqual([])
    expect(useStore.getState().S.active).toBeNull()
    expect(sheet.querySelector('textarea').value).toContain('Bench 80x8')
    expect(useUI.getState().toast).toHaveBeenCalled()
  })

  it('removing a failed session after a partial save writes nothing twice', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 100x5\n\n2020-01-04\n\nBench 80x8')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Saved 2 of 3')
    expect(useStore.getState().S.workouts).toHaveLength(2)
    act(() => { button(first, 'Done').click() })
    typeText(sheet.querySelector('textarea'), '2020-01-02\n\nSquat 100x5\n\n2020-01-04\n\nBench 80x8')
    logAll(sheet)
    let top = mountTopSheet()
    while (top.textContent.includes('There is already a workout on that day.')) {
      act(() => { button(top, 'Add as second workout').click() })
      top = mountTopSheet()
    }
    expect(top.textContent).toContain('Workouts logged')
    expect(useStore.getState().S.workouts).toHaveLength(2)
  })

  it('shows a failed session reason in the language on screen, not raw English', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 3x')
    _setLangState('de', { 'Nothing understood yet.': 'Noch nichts verstanden.' }, null, null)
    try {
      logAll(sheet)
      const summary = mountTopSheet()
      expect(summary.textContent).toContain('Noch nichts verstanden.')
      expect(summary.textContent).not.toContain('Cannot log a session with no understood exercises')
    } finally {
      _setLangState('en', {}, null, null)
    }
  })

  // Review finding: after a partial save, removing a saved session and repairing a failed
  // one used to mark the repaired session as skipped, so it was never imported.
  it('removing a saved session does not skip a repaired failure', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 100x5\n\n2020-01-04\n\nBench 80x8')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Saved 2 of 3')
    expect(useStore.getState().S.workouts).toHaveLength(2)
    act(() => { button(first, 'Done').click() })
    typeText(sheet.querySelector('textarea'), '2020-01-03\n\nBench 60x8\n\n2020-01-04\n\nBench 80x8')
    logAll(sheet)
    const warn = mountTopSheet()
    expect(warn.textContent).toContain('stay as they are')
    expect(useStore.getState().S.workouts).toHaveLength(2)
    act(() => { button(warn, 'New workout').click() })
    const second = mountTopSheet()
    expect(second.textContent).toContain('Workouts logged')
    expect(second.textContent).toContain('Saved 2 of 2')
    const saved = useStore.getState().S.workouts
    expect(saved).toHaveLength(3)
    expect(saved.map(w => w.d).sort()).toEqual(['2020-01-02', '2020-01-03', '2020-01-04'])
  })

  it('allows an explicitly new workout that repeats an exercise from a removed saved session', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 100x5')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Saved 1 of 2')
    act(() => button(first, 'Done').click())
    typeText(sheet.querySelector('textarea'), '2020-01-05\n\nSquat 120x5\n\n2020-01-03\n\nblah blah 100x5')
    logAll(sheet)
    const decision = mountTopSheet()
    expect(useStore.getState().S.workouts.map(w => w.d)).toEqual(['2020-01-02'])
    expect(button(decision, 'New workout')).toBeTruthy()
    act(() => button(decision, 'New workout').click())
    const summary = mountTopSheet()
    expect(summary.textContent).toContain('Saved 1 of 2')
    expect(useStore.getState().S.workouts.map(w => w.d).sort()).toEqual(['2020-01-02', '2020-01-05'])
  })

  it('allows explicit replacement of a saved workout after editing its date', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 100x5')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Saved 1 of 2')
    act(() => button(first, 'Done').click())
    typeText(sheet.querySelector('textarea'), '2020-01-05\n\nSquat 120x5\n\n2020-01-03\n\nblah blah 100x5')
    logAll(sheet)
    const decision = mountTopSheet()
    const replace = [...decision.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Replace'))
    expect(replace).toBeTruthy()
    act(() => replace.click())
    expect(mountTopSheet().textContent).toContain('Saved 1 of 2')
    expect(useStore.getState().S.workouts.map(w => w.d)).toEqual(['2020-01-05'])
  })

  it('editing a saved session to an empty day warns before writing and saves no duplicate', () => {
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nblah blah 100x5\n\n2020-01-04\n\nBench 80x8')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Saved 2 of 3')
    expect(useStore.getState().S.workouts).toHaveLength(2)
    act(() => { button(first, 'Done').click() })
    // The saved squat day is edited and moved to an empty day; the failed session stays failed.
    typeText(sheet.querySelector('textarea'), '2020-01-05\n\nSquat 120x5\n\n2020-01-03\n\nblah blah 100x5\n\n2020-01-04\n\nBench 80x8')
    logAll(sheet)
    // Before anything is written, the person is told the saved workouts stay as they are.
    const warn = mountTopSheet()
    expect(warn.textContent).toContain('stay as they are')
    expect(useStore.getState().S.workouts).toHaveLength(2)
    act(() => { button(warn, 'Skip').click() })
    const second = mountTopSheet()
    expect(second.textContent).toContain('Workouts logged')
    // No duplicate: the old squat day stays, the edited text is not saved again.
    const saved = useStore.getState().S.workouts
    expect(saved).toHaveLength(2)
    expect(saved.map(w => w.d).sort()).toEqual(['2020-01-02', '2020-01-04'])
    act(() => button(second, 'Done').click())
    logAll(sheet)
    expect(mountTopSheet().textContent).toContain('Workouts logged')
    expect(useStore.getState().S.workouts.map(w => w.d).sort()).toEqual(['2020-01-02', '2020-01-04'])
  })
})
