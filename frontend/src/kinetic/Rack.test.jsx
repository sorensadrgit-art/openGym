// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import Rack from './Rack.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host
afterEach(() => { act(() => root.unmount()); host.remove() })

const workout = (id, d) => ({ id, d, start: 1, end: 2, name: 'Push ' + id, prs: ['0025'], entries: [{ id: '0025', target: { id: '0025' }, sets: [{ w: 60, r: 5, done: true }] }] })
const names = workouts => {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root.render(<Rack S={{ unit: 'kg', workouts }} onOpen={() => {}} />))
  return [...host.querySelectorAll('ul:not(.records) b')].map(b => b.textContent)
}

// A restored backup can hold these. One of them must not take the whole Progress screen down.
it.each([undefined, null, '', 20261201, '2026-1-5', '12/01/2026', '2026-13-01', '2026'])('leaves out a workout dated %s and hangs the others', d => {
  expect(names([workout('bad', d), workout('good', '2026-12-01'), workout('older', '2026-11-30')])).toEqual(['Push good', 'Push older'])
})

it('keeps a workout whose day is odd but whose month can be read', () => {
  expect(names([workout('time', '2026-12-02T10:00:00Z'), workout('good', '2026-12-01')])).toEqual(['Push time', 'Push good'])
})

it('draws nothing when no workout has a date', () => {
  expect(names([workout('bad', undefined)])).toEqual([])
  expect(host.textContent).toBe('')
})
