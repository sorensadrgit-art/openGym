// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Fieldbook } from './fieldbook.jsx'
import { createFieldbookStore } from './session-store.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root, host, attempts, storage, preference, scrollTo

beforeEach(() => {
  document.body.append(host = document.createElement('div'))
  history.replaceState(null, '', '/')
  attempts = []
  storage = { getItem: vi.fn(() => null), setItem: vi.fn() }
  preference = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', vi.fn(() => preference))
  scrollTo = vi.spyOn(window, 'scrollTo')
})

afterEach(() => {
  if (root) act(() => root.unmount())
  root = null
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mount(reduced = false) {
  preference.matches = reduced
  const motionDriver = {
    start(node, turn) {
      const previousOpacity = node.style.opacity
      node.style.opacity = '0.4'
      const cancel = vi.fn()
      attempts.push({ ...turn, cancel, previousOpacity })
      return { cancel }
    },
  }
  root = createRoot(host)
  act(() => root.render(<Fieldbook store={createFieldbookStore({ storage })} motionDriver={motionDriver} />))
}

function go(hash) {
  act(() => {
    history.replaceState(null, '', `/${hash}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

const heading = () => host.querySelector('h1')
const overlay = () => host.querySelector('[data-page-turn]')

function activate(text) {
  const button = [...host.querySelectorAll('button')].find(el => el.textContent === text)
  expect(button, `Missing button: ${text}`).toBeTruthy()
  button.focus()
  act(() => button.click())
}

describe('fieldbook page turns', () => {
  it('never starts decorative or scrolling motion in reduced mode', () => {
    mount(true)
    activate('Start sample session')
    activate('Log set 1')
    activate('Undo last set')
    go('#progress')
    go('#explore')
    expect(attempts).toHaveLength(0)
    expect(overlay().hidden).toBe(true)
    expect(document.activeElement).toBe(heading())
    expect(scrollTo.mock.calls.every(args => args.length === 2 && args[0] === 0 && args[1] === 0)).toBe(true)
    expect(storage.setItem).toHaveBeenCalledTimes(3)
  })

  it('cancels a running turn when the preference changes without moving focus or replaying commands', () => {
    mount()
    activate('Start sample session')
    expect(attempts).toHaveLength(1)
    expect(overlay().hidden).toBe(false)
    expect(overlay().getAttribute('aria-hidden')).toBe('true')
    expect(overlay().querySelectorAll('a, button, input, [tabindex]')).toHaveLength(0)
    const trainHeading = heading()
    act(() => {
      preference.matches = true
      preference.dispatchEvent(new Event('change'))
    })
    expect(attempts[0].cancel).toHaveBeenCalledTimes(1)
    expect(overlay().hidden).toBe(true)
    expect(overlay().getAttribute('style')).toBeNull()
    act(() => attempts[0].complete())
    expect(document.activeElement).toBe(trainHeading)
    go('#today')
    expect(attempts).toHaveLength(1)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('reverses from the current fold and rejects stale completions without consuming another set', () => {
    mount()
    activate('Start sample session')
    const log = [...host.querySelectorAll('button')].find(el => el.textContent === 'Log set 1')
    expect(log).toBeTruthy()
    log.focus()
    act(() => { log.click(); log.click() })
    expect(document.activeElement.textContent).toBe('Set ledger')
    act(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(storage.setItem).toHaveBeenCalledTimes(2)

    go('#today')
    expect(attempts[0].direction).toBe(1)
    expect(attempts[1]).toMatchObject({ direction: -1, interrupted: true, previousOpacity: '0.4' })
    expect(attempts[0].cancel).toHaveBeenCalledTimes(1)
    go('#train')
    expect(attempts).toHaveLength(3)
    expect(attempts[1].cancel).toHaveBeenCalledTimes(1)
    act(() => { attempts[1].complete(); attempts[0].complete() })
    expect(overlay().hidden).toBe(false)
    expect(heading().textContent).toBe('Train')
    expect(document.activeElement).toBe(heading())
    expect(host.querySelectorAll('main h1')).toHaveLength(1)
    expect(host.querySelector('main').textContent).toContain('1 of 2 sets logged')
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    act(() => attempts[2].complete())
    expect(overlay().hidden).toBe(true)
    expect(overlay().getAttribute('style')).toBeNull()
  })

  it('keeps only the latest destination after a burst of navigation in the same turn', () => {
    mount()
    activate('Start sample session')
    const [plan, progress, explore] = ['#plan', '#progress', '#explore'].map(
      href => host.querySelector(`nav a[href="${href}"]`),
    )
    act(() => { plan.click(); progress.click(); explore.click() })
    expect(heading().textContent).toBe('Explore')
    expect(document.activeElement).toBe(heading())
    expect(host.querySelectorAll('main')).toHaveLength(1)
    expect(host.querySelectorAll('nav [aria-current="page"]')).toHaveLength(1)
    expect(host.querySelector('nav [aria-current="page"]').hash).toBe('#explore')
    expect(location.hash).toBe('#explore')
    expect(attempts).toHaveLength(2)
    expect(attempts[0].cancel).toHaveBeenCalledTimes(1)
    act(() => attempts[0].complete())
    expect(overlay().hidden).toBe(false)
    act(() => attempts[1].complete())
    expect(overlay().hidden).toBe(true)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })
})
