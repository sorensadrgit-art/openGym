// @vitest-environment happy-dom
// Log a past workout from text (R5): the sheet where the text is pasted or typed, and the review of
// what each line was read as, before anything is logged.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../store/useStore.js'
import LogFromText from './LogFromText.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host
beforeEach(() => {
  useStore.setState(s => ({ S: { ...s.S, unit: 'kg', active: null, routines: [], workouts: [], customEx: [], exAliases: {} } }))
})
afterEach(() => { act(() => root.unmount()); host.remove() })
function render(el) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(el))
}
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const type = (el, v) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const rows = () => [...host.querySelectorAll('[data-log-text-review] [data-kind]')]

describe('log from text', () => {
  it('shows what each line was read as, and what was left out', () => {
    render(<LogFromText onPick={() => {}} onContinue={() => {}} />)
    expect(button('Continue').disabled).toBe(true)
    type(host.querySelector('textarea'), 'Squat 140x5x3\nBench 80x8, 80x7\nPull-up 10, 8\nhello 3x\nSquat 10')
    const [squat, bench, pull, bad, bare] = rows()
    expect(rows().map(r => r.dataset.kind)).toEqual(['exercise', 'exercise', 'exercise', 'unknown', 'badsets'])
    expect(squat.textContent).toContain('Barbell Full Squat')
    expect(squat.textContent).toContain('140×5, 140×5, 140×5 kg')
    expect(bench.textContent).toContain('80×8, 80×7 kg')
    // bodyweight reads as the reps, with no unit
    expect(pull.textContent).toContain('10, 8')
    expect(pull.textContent).not.toContain('kg')
    expect(bad.textContent).toContain('Not understood. Left out.')
    expect(bare.textContent).toContain('Not understood. Try 100x5 or 100x5x3.')
    expect(button('Continue').disabled).toBe(false)
  })

  it('shows cardio, a date heading and a second workout for what they are', () => {
    render(<LogFromText onPick={() => {}} onContinue={() => {}} />)
    type(host.querySelector('textarea'), '2026-09-03\n\nRun 5 km 25:00\nRun 5 km\n\n2026-09-05\nSquat 100x5')
    const [date, run, noTime, later] = rows()
    expect(rows().map(r => r.dataset.kind)).toEqual(['date', 'exercise', 'badsets', 'later'])
    expect(date.textContent).toContain('A date. The workout is logged on the day you picked.')
    expect(run.textContent).toContain('25 min · 5 km · 5:00 /km')
    expect(run.textContent).not.toContain('kg')
    expect(noTime.textContent).toContain('Not understood. Try 30 min, or 5 km 25:00.')
    expect(later.textContent).toContain('Another workout starts here. Log it on its own.')
    expect(later.textContent).toContain('Squat 100x5')
  })

  it('says when nothing was understood', () => {
    render(<LogFromText onPick={() => {}} onContinue={() => {}} />)
    type(host.querySelector('textarea'), '80x8')
    expect(host.textContent).toContain('Nothing understood yet.')
    expect(button('Continue').disabled).toBe(true)
  })

  it('lets the person choose the exercise for a name that matched none', () => {
    const onPick = vi.fn()
    render(<LogFromText onPick={onPick} onContinue={() => {}} />)
    type(host.querySelector('textarea'), 'Zzyzx frobnicate 80x8')
    expect(rows()[0].textContent).toContain('No exercise matched “Zzyzx frobnicate”. Choose one or it’s left out.')
    expect(button('Continue').disabled).toBe(true)
    act(() => button('Choose exercise').click())
    expect(onPick).toHaveBeenCalledTimes(1)
    act(() => onPick.mock.calls[0][0]({ id: '0025' }))
    expect(rows()[0].dataset.kind).toBe('exercise')
    expect(rows()[0].textContent).toContain('Barbell Bench Press')
    expect(button('Continue').disabled).toBe(false)
  })

  it('hands on what was read, and logs nothing itself', () => {
    const onContinue = vi.fn()
    render(<LogFromText onPick={() => {}} onContinue={onContinue} />)
    type(host.querySelector('textarea'), 'Push day\n\nSquat 100x5\nfelt good')
    act(() => button('Continue').click())
    const read = onContinue.mock.calls[0][0]
    expect(read.name).toBe('Push day')
    expect(read.items.find(i => i.kind === 'exercise')).toMatchObject({ id: '0043', note: 'felt good' })
    expect(useStore.getState().S.workouts).toEqual([])
    expect(useStore.getState().S.active).toBeNull()
  })
})
