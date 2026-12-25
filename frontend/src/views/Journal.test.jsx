// @vitest-environment happy-dom
// gm-journal (1.4.5): Stats → More → Journal, a binder of every note, a page a month, with filters and folders.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Journal from './Journal.jsx'
import { dayNoteSheet } from '../sheets.jsx'
import { todayISO } from '../lib/format.js'
import { DEF, useStore } from '../store/useStore.js'

vi.mock('../sheets.jsx', async original => ({ ...(await original()), dayNoteSheet: vi.fn() }))
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})) }))
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const clone = value => JSON.parse(JSON.stringify(value))

let root, container
afterEach(() => { if (root) act(() => root.unmount()); container?.remove(); root = container = null })

function mount(patch = {}) {
  const S = clone(DEF)
  Object.assign(S, {
    workouts: [
      { id: 'a', d: '2026-10-01', start: 1, name: 'Push', note: 'Slept badly', entries: [{ id: '0025', sets: [{ w: 60, r: 8, done: true, note: 'shoulder pinch' }] }] },
      { id: 'b', d: '2026-11-01', start: 2, name: 'Legs', entries: [{ id: '0043', note: 'Knees happy', sets: [] }] },
    ],
    measurements: [{ d: '2026-10-15', t: 1, waist: 80, note: 'After the holidays' }],
    journalFolders: { f: { name: 'Shoulder', filter: { q: 'shoulder' }, _ts: 1 } },
  }, patch)
  useStore.setState({ S, user: null })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<MemoryRouter><Journal /></MemoryRouter>))
}
const rows = () => [...container.querySelectorAll('.jn-row .jn-text')].map(e => e.textContent)
const tabs = () => [...container.querySelectorAll('.jn-tabs button')].map(b => b.textContent)
const tab = key => container.querySelector(`.jn-tabs [data-page="${key}"]`)
const open = () => container.querySelector('.jn-tabs [aria-current="page"]')?.dataset.page
const turn = way => container.querySelector(`.jn-turn [data-turn="${way}"]`)
const turns = () => [...container.querySelectorAll('.jn-turn button')].map(b => b.dataset.turn)
const chip = text => [...container.querySelectorAll('.chip')].find(c => c.textContent.includes(text))

describe('Journal', () => {
  it('opens today’s note even from an empty journal', () => {
    mount({ workouts: [], measurements: [], journalFolders: {} })
    act(() => container.querySelector('.jn-today').click())
    expect(dayNoteSheet).toHaveBeenCalledWith(todayISO())
  })
  it('is a binder: one month lies open, newest first, and a tab opens another', () => {
    mount()
    expect(tabs()).toEqual(['Nov 2026', 'Oct 2026'])
    expect(rows()).toEqual(['Knees happy'])
    expect(open()).toBe('2026-11')
    expect(container.querySelector('.hdr [role="status"]').textContent).toBe('4 notes')
    act(() => tab('2026-10').click())
    expect(rows()).toEqual(['After the holidays', 'Slept badly', 'shoulder pinch'])
    expect(open()).toBe('2026-10')
    expect(container.querySelector('.jn-page h2').textContent).toBe('October 2026 3 notes')
  })
  it('turns page by page and takes the reader to the top of the new one', () => {
    mount({ exNotes: { '0025': 'Elbows in' } })
    act(() => tab('2026-11').click())
    expect(turns()).toEqual(['older'])
    act(() => turn('older').click())
    expect(open()).toBe('2026-10')
    expect(container.querySelector('.jn-page').dataset.turn).toBe('older')
    expect(document.activeElement).toBe(container.querySelector('.jn-page h2'))
    expect(turns()).toEqual(['newer', 'older'])
    act(() => turn('older').click())
    expect(rows()).toEqual(['Elbows in'])
    expect(container.querySelector('.jn-page h2').textContent).toContain('Kept on the exercise')
    expect(turns()).toEqual(['newer'])
    act(() => turn('newer').click())
    expect(open()).toBe('2026-10')
  })
  it('keeps the page while you are away, and a tab leaves the focus on itself', () => {
    mount()
    act(() => tab('2026-11').click())
    act(() => { tab('2026-10').focus(); tab('2026-10').click() })
    expect(open()).toBe('2026-10')
    expect(document.activeElement).toBe(tab('2026-10'))
    act(() => root.unmount()); container.remove()
    mount()
    expect(open()).toBe('2026-10')
    act(() => tab('2026-11').click())
  })
  it('puts every match on one page, whatever its month, and goes back to the binder after', () => {
    mount()
    act(() => chip('Exercise notes').click())
    act(() => chip('Set notes').click())
    expect(rows()).toEqual(['Knees happy', 'shoulder pinch'])
    expect(container.querySelectorAll('.jn-group')).toHaveLength(2)
    expect(tabs()).toEqual([])
    act(() => chip('All notes').click())
    expect(tabs()).toHaveLength(2)
  })
  it('two words can be typed one key at a time', () => {
    mount()
    const field = () => container.querySelector('input[aria-label="Search your notes"]')
    const type = text => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field(), text)
      field().dispatchEvent(new Event('input', { bubbles: true }))
    })
    for (const key of 'slept bad') type(field().value + key)
    expect(field().value).toBe('slept bad')
    expect(container.textContent).toContain('Slept badly')
    expect(container.textContent).not.toContain('Knees happy')
    type('')
    expect(field().value).toBe('')
  })

  it('a kind chip narrows the notes, a folder applies its saved filter', () => {
    mount()
    act(() => chip('Set notes').click())
    expect(rows()).toEqual(['shoulder pinch'])
    expect(container.querySelector('.hdr [role="status"]').textContent).toBe('1 note')
    act(() => chip('Set notes').click())
    act(() => chip('Shoulder').click())
    expect(rows()).toEqual(['shoulder pinch'])
    act(() => chip('All notes').click())
    expect(rows()).toEqual(['Knees happy'])
  })
  it('turns to today’s page when today’s note is written from an older one', () => {
    mount()
    act(() => tab('2026-10').click())
    const today = todayISO()
    act(() => useStore.getState().update(s => { s.dayNotes = { ...s.dayNotes, [today]: { text: 'Rested', _ts: 1 } } }))
    expect(open()).toBe(today.slice(0, 7))
    expect(container.querySelector('.jn-page').dataset.turn).toBe('newer')
    expect(rows()).toContain('Rested')
  })
  it('has no tabs or turning with a single page', () => {
    mount({ workouts: [], journalFolders: {} })
    expect(rows()).toEqual(['After the holidays'])
    expect(tabs()).toEqual([])
    expect(turns()).toEqual([])
  })
  it('says so when nothing is written yet', () => {
    mount({ workouts: [], measurements: [], journalFolders: {} })
    expect(container.textContent).toContain('Nothing written down yet')
  })
})
