// @vitest-environment happy-dom
// N4: a saved workout's detail says where each lift's best estimate stands among every session of
// it ("#2 e1RM ever, best in 12 months"), with the trophies, and goes when the trophies are off.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { DEF, useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { workoutDetailSheet } from './sheets.jsx'
import { EXDB } from './lib/exercises-data.js'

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
  id, d, start: new Date(d + 'T17:00:00').getTime(), end: new Date(d + 'T18:00:00').getTime(), name: 'Push',
  prs: [], routineIds: [], entries: [{ id: lift, target: { mode: 'reps' }, sets }],
})
const older = workout('w0', '2026-09-10', [done(70, 8)])
const today = workout('w1', '2026-09-15', [done(80, 8)])
const later = workout('w2', '2026-09-20', [done(100, 8)])

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  useUI.setState({ sheets: [], toast: vi.fn() })
  const S = clone(DEF)
  Object.assign(S, { unit: 'kg', routines: [], workouts: [older, today, later], active: null })
  useStore.setState({ S, user: null })
  document.body.innerHTML = ''
})
afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

describe('session rank in a saved workout (N4)', () => {
  it('ranks the lift among every session of it', () => {
    workoutDetailSheet(today)
    // Second of three is not in the top half, but nothing in the year before it was better.
    expect(mountTopSheet().querySelector('.wd-ex .wd-rank').textContent).toBe('Best e1RM in 12 months')
    workoutDetailSheet(later)
    expect(mountTopSheet().querySelector('.wd-ex .wd-rank').textContent).toBe('Best e1RM ever')
  })
  it('says nothing for a rank that says nothing', () => {
    workoutDetailSheet(older)
    expect(mountTopSheet().querySelector('.wd-rank')).toBeNull()
  })
  it('goes with the trophies when they are switched off', () => {
    useStore.setState(s => ({ S: { ...s.S, liveRecords: false } }))
    workoutDetailSheet(today)
    expect(mountTopSheet().querySelector('.wd-rank')).toBeNull()
  })
})
