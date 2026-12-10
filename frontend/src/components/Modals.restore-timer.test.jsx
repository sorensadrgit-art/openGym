// @vitest-environment happy-dom
// The scroll-restore timer Modals arms when a sheet closes is its own: nothing of it may run
// against a page that is gone. Unmounting Modals with a sheet open used to leave the 350 ms
// timer armed, and it fired after the test environment was torn down ("window is not defined"),
// which failed the whole run as an unhandled error (PR #245, Tests / frontend).
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Modals from './Modals.jsx'
import { useUI } from '../store/useUI.js'

let host, root

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  useUI.setState({ sheets: [] })
  window.scrollTo = vi.fn()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  if (root) act(() => { root.unmount() })
  root = null
  host?.remove()
  useUI.setState({ sheets: [] })
  vi.useRealTimers()
})

describe('Modals restore timer', () => {
  it('does not touch the page after it is gone', async () => {
    vi.useFakeTimers()
    await act(async () => { root.render(<Modals />) })
    await act(async () => { useUI.getState().openSheet(() => <div />) })
    await act(async () => { root.unmount() })
    root = null
    // Nothing of Modals is left running: the page is torn down before the 350 ms restore
    // timer would come due, as it is when a test file ends.
    expect(vi.getTimerCount()).toBe(0)
    vi.stubGlobal('window', undefined)
    try {
      expect(() => vi.advanceTimersByTime(1000)).not.toThrow()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
