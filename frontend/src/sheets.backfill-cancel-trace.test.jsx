// @vitest-environment happy-dom
// What a cancelled submission leaves behind. Cancelling before the commit writes nothing at
// that moment (sheets.backfill-multi.test.jsx); these three pin the other half of the
// invariant: a cancelled submission must leave no state that changes a later one. A same-day
// "Replace" answer and the day it anchors belong to the submission that asked, and a corrected
// day must still be there when the same saved workout is replaced after an edit to its sets.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { logPastWorkoutSheet } from './sheets.jsx'
import { pickDate } from './components/DateField.test-util.js'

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
const logAll = sheet => act(() => { button(sheet, 'Log all workouts').click() })
const decisionsOf = host => [...host.querySelectorAll('[data-log-decision]')]
const decide = (row, action) => act(() => { row.querySelector(`input[type="radio"][value="${action}"]`).click() })
const replacePick = (row, id) => act(() => {
  const sel = row.querySelector('[data-log-replace-pick]')
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, id)
  sel.dispatchEvent(new Event('change', { bubbles: true }))
})
const saved = () => useStore.getState().S.workouts
const old = (id, d, name) => ({ id, d, start: 1, end: 2, name, entries: [], prs: [] })

describe('what a cancelled submission leaves behind', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 7, 26, 21, 0))
    useUI.setState({ sheets: [], toasts: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg', active: null, routines: [], workouts: [], customEx: [], exAliases: {}, exWeights: {} } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }); vi.useRealTimers() })

  it('a cancelled same-day question is asked again, and the workout it pointed at survives', () => {
    useStore.setState(s => ({ S: { ...s.S, workouts: [old('oldA', '2020-01-02', 'Old legs'), old('oldB', '2020-01-03', 'Old push')] } }))
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-03\n\nBench 80x8')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Workout 1 of 2')
    act(() => { button(first, 'Replace').click() })
    const second = mountTopSheet()
    expect(second.textContent).toContain('Workout 2 of 2')
    act(() => { button(second, 'Cancel').click() })
    expect(saved()).toHaveLength(2)

    // The same text again. The cancelled answer was never given for this submission, so the
    // question is asked again instead of being applied in silence.
    logAll(sheet)
    const again = mountTopSheet()
    expect(again.textContent).toContain('Workout 1 of 2')
    expect(again.textContent).toContain('There is already a workout on that day.')
    act(() => { button(again, 'Cancel').click() })
    expect(saved().find(w => w.id === 'oldA'), 'the workout the cancelled answer pointed at is untouched').toBeTruthy()
    expect(saved()).toHaveLength(2)
  })

  it('a cancelled same-day question leaves no day anchor for a later replacement', () => {
    useStore.setState(s => ({ S: { ...s.S, workouts: [old('oldX', '2020-01-06', 'Old legs'), old('oldY', '2020-01-07', 'Old push')] } }))
    const { sheet } = openLogAll('2020-01-06', '2020-01-06\n\nSquat 100x5\n\n2020-01-07\n\nBench 80x8')
    logAll(sheet)
    const first = mountTopSheet()
    expect(first.textContent).toContain('Workout 1 of 2')
    act(() => { button(first, 'Replace').click() })
    const second = mountTopSheet()
    act(() => { button(second, 'Cancel').click() })
    expect(saved()).toHaveLength(2)

    // A later submission replaces oldX on a day of its own. The cancelled submission must not
    // have anchored oldX to January 6.
    typeText(sheet.querySelector('textarea'), '2020-01-08\n\nSquat 100x5\n\n2020-01-08\n\nSquat 100x5')
    logAll(sheet)
    const review = mountTopSheet()
    const rows = decisionsOf(review)
    expect(rows).toHaveLength(2)
    decide(rows[0], 'replace')
    replacePick(rows[0], 'oldX')
    decide(rows[1], 'skip')
    act(() => { button(review, 'Import').click() })

    const squat = saved().filter(w => w.entries.some(e => e.id === '0043'))
    expect(squat).toHaveLength(1)
    expect(squat[0].d, 'the replacement is filed on its own day, not the cancelled one').toBe('2020-01-08')
    expect(saved().find(w => w.id === 'oldY')).toBeTruthy()
  })

  it('a corrected day survives an edit to the sets when the same saved workout is replaced', () => {
    useStore.setState(s => ({ S: { ...s.S, workouts: [old('oldA', '2020-01-05', 'Old legs')] } }))
    const { sheet } = openLogAll('2020-01-02', '2020-01-02\n\nSquat 100x5\n\n2020-01-04\n\nBench 80x8')
    // Session 1's day is corrected to the day oldA already holds a workout on.
    expect(pickDate(sheet.querySelector('[data-log-text-date] [data-datefield]'), '2020-01-05')).toBe(true)
    logAll(sheet)
    const prompt = mountTopSheet()
    expect(prompt.textContent).toContain('Workout 1 of 2')
    act(() => { button(prompt, 'Replace').click() })
    const summary = mountTopSheet()
    expect(summary.textContent).toContain('Saved 2 of 2')
    expect(saved().find(w => w.entries.some(e => e.id === '0043')).d).toBe('2020-01-05')
    act(() => { button(summary, 'Done').click() })

    // Only the sets change; the person says the session replaces the workout it was saved as.
    const squatId = saved().find(w => w.entries.some(e => e.id === '0043')).id
    typeText(sheet.querySelector('textarea'), '2020-01-02\n\nSquat 120x5\n\n2020-01-04\n\nBench 80x8')
    logAll(sheet)
    const review = mountTopSheet()
    const rows = decisionsOf(review)
    expect(rows[0].querySelectorAll('input[type="radio"]')).not.toHaveLength(0)
    decide(rows[0], 'replace')
    replacePick(rows[0], squatId)
    act(() => { button(review, 'Import').click() })

    const squat = saved().filter(w => w.entries.some(e => e.id === '0043'))
    expect(squat).toHaveLength(1)
    expect(squat[0].d, 'the corrected day is kept, not replaced by the text’s own day').toBe('2020-01-05')
    expect(squat[0].entries[0].sets.some(s => s.w === 120 && s.r === 5), 'the edited sets are the ones saved').toBe(true)
  })
})
