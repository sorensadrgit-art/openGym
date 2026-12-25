// @vitest-environment happy-dom
// The keyboard and the mouse can both be on the Undo: it runs on once neither is.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Toast from './Toast.jsx'
import { useUI } from '../store/useUI.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host
const shown = () => useUI.getState().toastMsg !== ''
const wait = ms => act(() => { vi.advanceTimersByTime(ms) })
// React hears enter and leave through pointerover and pointerout.
const pointer = (type, relatedTarget = null) => act(() => {
  document.querySelector('.toast-act').dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', relatedTarget }))
})
const focus = on => act(() => { const undo = document.querySelector('.toast-act'); on ? undo.focus() : undo.blur() })

beforeEach(() => {
  vi.useFakeTimers()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root.render(<Toast />))
  act(() => useUI.getState().toast('Set 2 gone.', { action: 'Undo', onAction: () => {} }))
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.clearAllTimers(); vi.useRealTimers() })

it('stays while the keyboard is on Undo, though the mouse came and went', () => {
  focus(true); pointer('pointerover'); pointer('pointerout', document.body)
  wait(20000)
  expect(shown()).toBe(true)
  focus(false); wait(5001)
  expect(shown()).toBe(false)
})

it('stays under the mouse, though the keyboard moved on', () => {
  pointer('pointerover'); focus(true); focus(false)
  wait(20000)
  expect(shown()).toBe(true)
  pointer('pointerout', document.body); wait(5001)
  expect(shown()).toBe(false)
})

it('does not stay for the focus a mouse press left behind', () => {
  pointer('pointerover'); pointer('pointerdown'); focus(true); pointer('pointerout', document.body)
  wait(5001)
  expect(shown()).toBe(false)
})
