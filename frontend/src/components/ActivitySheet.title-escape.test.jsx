// @vitest-environment happy-dom
// B13: a title can come from a file now, so it is stranger text than the person's own. It must
// render inert: as text on the screen, never as markup in the page.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const mocks = vi.hoisted(() => ({ S: null, sheet: null }))
vi.mock('../store/useStore.js', async () => {
  const React = await import('react')
  const listeners = new Set()
  const update = mut => { const S = structuredClone(mocks.S); mut(S); mocks.S = S; listeners.forEach(f => f()) }
  const useStore = selector => {
    const [, tick] = React.useReducer(x => x + 1, 0)
    React.useEffect(() => { listeners.add(tick); return () => listeners.delete(tick) }, [])
    return selector({ S: mocks.S, update })
  }
  useStore.getState = () => ({ S: mocks.S, update })
  return { useStore }
})
vi.mock('../store/useUI.js', () => {
  const snap = () => ({ toast: () => {}, openSheet: render => { mocks.sheet = render } })
  const useUI = selector => (selector ? selector(snap()) : snap())
  useUI.getState = snap
  return { useUI }
})
import { activitySheet, ActivityRow } from './ActivitySheet.jsx'

// What a file could carry in its name: markup, a script, an image with an event handler.
const HOSTILE = '<script>alert("x")</script><img src=x onerror="alert(1)">'
const activity = (title) => ({ id: 'i1', d: '2026-11-10', sport: 'run', min: 30, title, src: 'import', _ts: 1 })

let host, root
beforeEach(() => {
  mocks.S = { unit: 'kg', workouts: [], activities: { i1: activity(HOSTILE) } }
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('a title that came from a file (B13)', () => {
  it('is shown as text, never as markup', async () => {
    await act(async () => root.render(<ActivityRow a={activity(HOSTILE)} />))
    const row = host.querySelector('.act-row')
    expect(row.querySelector('script')).toBe(null)
    expect(row.querySelector('img')).toBe(null)
    expect(row.querySelector('.tt').textContent).toBe(HOSTILE)
    expect(row.innerHTML).toContain('&lt;script&gt;')
  })

  it('leaves no handler behind in the activity sheet either', async () => {
    activitySheet({ id: 'i1' })
    await act(async () => root.render(mocks.sheet(() => {})))
    expect(host.querySelector('script')).toBe(null)
    expect(host.querySelector('img')).toBe(null)
    expect([...host.querySelectorAll('*')].some(el => [...el.attributes].some(a => a.name.startsWith('on')))).toBe(false)
  })
})
