// @vitest-environment happy-dom
// One named stack for several exercises (N22, lib/dumbbells.js): made from an exercise's own list
// or in Settings, Equipment, Shared stacks; picked on other exercises; edited once for all of them.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRoot } from 'react-dom/client'
import { useStore, DEF } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { barWeightSheet, sharedStacksSheet } from './sheets.jsx'
import { stackOf, stackRefOf, namedStacksOf } from './lib/dumbbells.js'
import { bindUI } from './components/ui.jsx'

bindUI(useUI)

const PUSHDOWN = '0201'  // cable pushdown
const ROW = '0163'       // cable front seated row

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
const S = () => useStore.getState().S
const button = (host, text) => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const type = (input, v) => act(() => {
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  set.call(input, v)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})

describe('shared stacks', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    useUI.setState({ sheets: [], toasts: [] })
    useStore.setState({ S: { ...JSON.parse(JSON.stringify(DEF)), unit: 'kg' }, user: null })
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

  it('an exercise’s list is shared, picked on a second exercise, and one edit moves both', () => {
    useStore.getState().update(s => { s.stackWeights = { [PUSHDOWN]: { unit: 'kg', weights: [5, 10, 15], _ts: 1 } } })
    act(() => barWeightSheet(PUSHDOWN, { id: PUSHDOWN }))
    const first = mountTopSheet()
    act(() => button(first, 'Share this list with other exercises').click())
    const [made] = namedStacksOf(S())
    expect(made).toMatchObject({ name: 'Stack 1', weights: [5, 10, 15] })
    expect(stackRefOf(S(), PUSHDOWN)).toBe(made.id)

    // The stack's own sheet opened on top: name it.
    const sheet = mountTopSheet()
    type(sheet.querySelector('input[aria-label="Name"]'), 'Cable tower')
    expect(namedStacksOf(S())[0].name).toBe('Cable tower')

    // The row's editor now shows the shared stack under its picker.
    act(() => barWeightSheet(ROW, { id: ROW }))
    const row = mountTopSheet()
    expect(row.textContent).toContain('Shared stacks')
    expect(row.textContent).toContain('Its own list')
    act(() => [...row.querySelectorAll('button, [role="button"]')].find(b => b.textContent.includes('Shared stacks')).click())
    const picker = mountTopSheet()
    act(() => [...picker.querySelectorAll('button, [role="option"], [role="radio"]')].find(b => b.textContent.includes('Cable tower')).click())
    expect(stackRefOf(S(), ROW)).toBe(made.id)
    expect(stackOf(S(), ROW)).toEqual([5, 10, 15])

    // One weight added to the stack, from Settings: both exercises step through it.
    act(() => sharedStacksSheet())
    const list = mountTopSheet()
    expect(list.textContent).toContain('2 exercises')
    act(() => [...list.querySelectorAll('button, [role="button"]')].find(b => b.textContent.includes('Cable tower')).click())
    const edit = mountTopSheet()
    type(edit.querySelector('input[aria-label="Weight stack: Weight (kg)"]'), '12.5')
    act(() => button(edit, 'Add').click())
    expect(stackOf(S(), PUSHDOWN)).toEqual([5, 10, 12.5, 15])
    expect(stackOf(S(), ROW)).toEqual([5, 10, 12.5, 15])
    // The row taken off it goes back to having no list of its own.
    act(() => edit.querySelector('[aria-label^="Remove "][aria-label*="row" i]').click())
    expect(stackRefOf(S(), ROW)).toBe(null)
    expect(stackOf(S(), ROW)).toEqual([])
  })

  it('a new stack is made in Settings, and deleting it sends its exercises back to their own lists', () => {
    act(() => sharedStacksSheet())
    const list = mountTopSheet()
    expect(list.textContent).toContain('Set up a stack once')
    act(() => button(list, 'New stack').click())
    const [made] = namedStacksOf(S())
    expect(made).toMatchObject({ name: 'Stack 1', weights: [] })
    const edit = mountTopSheet()
    expect(edit.textContent).toContain('No weights yet')
    expect(edit.textContent).toContain('No exercise uses it yet')
    useStore.getState().update(s => { s.stackWeights = { [PUSHDOWN]: { unit: 'kg', weights: [3, 6], stackId: made.id, _ts: 1 } } })
    act(() => button(edit, 'Delete').click())
    const confirm = mountTopSheet()
    act(() => button(confirm, 'Delete').click())
    expect(namedStacksOf(S())).toEqual([])
    expect(S().stacks[made.id]).toMatchObject({ gone: true })
    expect(stackOf(S(), PUSHDOWN)).toEqual([3, 6])
  })
})
