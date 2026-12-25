// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FirstRep from './FirstRep.jsx'
import { setLang } from '../lib/i18n.js'

const setup = vi.hoisted(() => vi.fn())
const discard = vi.hoisted(() => vi.fn())
vi.mock('./scene.js', () => ({ open: async () => ({ createScene: setup, discard }) }))
let root, host
const login = vi.fn()
const mount = async () => {
  await act(async () => {
    root.render(<FirstRep><button onClick={login}>Login</button></FirstRep>)
  })
}
const skip = () => host.querySelector('.rep-skip')
const state = () => host.querySelector('.first-rep').dataset.state
const tick = async () => act(async () => { await vi.dynamicImportSettled() })
beforeEach(() => {
  localStorage.removeItem('iv_first_rep_seen')
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  setup.mockReset()
  login.mockReset()
  discard.mockReset()
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

it('keeps login mounted through skip and ignores a late scene failure', async () => {
  let fail
  setup.mockImplementation((canvas, hooks) => {
    fail = hooks.fail
    return { dispose: vi.fn(), finish: vi.fn() }
  })
  await mount()
  await tick()
  const signIn = host.querySelector('.rep-auth button')
  act(() => skip().click())
  expect(state()).toBe('AUTH_READY')
  expect(document.activeElement).toBe(signIn)
  expect(login).not.toHaveBeenCalled()
  act(() => fail())
  signIn.click()
  expect(login).toHaveBeenCalledTimes(1)
})

it('keeps the real child available when the scene throws', async () => {
  setup.mockImplementation(() => { throw new Error('model load failed') })
  await mount()
  await tick()
  expect(state()).toBe('FALLBACK')
  host.querySelector('.rep-auth button').click()
  expect(login).toHaveBeenCalledOnce()
})

it('never starts graphics when motion is reduced', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(() => ({
    matches: true, addEventListener() {}, removeEventListener() {},
  }))
  await mount()
  expect(state()).toBe('AUTH_READY')
  expect(skip()).toBeNull()
  expect(setup).not.toHaveBeenCalled()
})

it('remembers a skip independently of signing in', async () => {
  await mount()
  act(() => skip().click())
  act(() => root.render(null))
  await mount()
  expect(state()).toBe('AUTH_READY')
  expect(login).not.toHaveBeenCalled()
})

it('takes an existing local profile straight to the login controls', async () => {
  for (const key of ['gym_owner', 'gym_user', 'gym_guest']) {
    localStorage.setItem(key, 'existing')
    try {
      await mount()
      expect(state(), key).toBe('AUTH_READY')
      expect(setup).not.toHaveBeenCalled()
    } finally {
      act(() => root.render(null))
      localStorage.removeItem(key)
    }
  }
})

it('re-renders hero controls when the language changes after mount', async () => {
  await setLang('en')
  try {
    await mount()
    const before = skip().textContent
    await act(async () => { await setLang('de') })
    expect(skip().textContent).not.toBe(before)
  } finally {
    await act(async () => { await setLang('en') })
  }
})

it('lets go of a scene that arrives after the visitor has skipped it', async () => {
  let arrive
  const arriving = new Promise(resolve => { arrive = resolve })
  await act(async () => { root.render(<FirstRep loadScene={() => arriving}><button>Login</button></FirstRep>) })
  act(() => skip().click())
  await act(async () => { arrive({ createScene: setup, discard }) })
  expect(setup).not.toHaveBeenCalled()
  expect(discard).toHaveBeenCalledOnce()
})

describe('the flight to sign-in', () => {
  const scene = { fly: vi.fn(), lift: vi.fn(), grip: vi.fn(), finish: vi.fn(), complete: vi.fn(), dispose: vi.fn() }
  const line = () => [...host.querySelectorAll('.rep-say p')].filter(p => p.dataset.on === 'true').map(p => p.textContent)
  const data = () => host.querySelector('.first-rep').dataset
  let top = 0
  // The stage is 800 px and the way 1000: the last tenth of it rests at the last stop.
  const layout = way => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function () { return this.className === 'rep-run' ? 800 + way : 800 })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () { return { top: this.className === 'rep-auth' ? 5000 : -top, bottom: 0, left: 0, right: 0, width: 0, height: 0 } })
  }
  const scroll = y => act(() => { top = y; window.scrollY = y; window.dispatchEvent(new Event('scroll')) })
  beforeEach(() => { top = 0; window.scrollY = 0; Object.values(scene).forEach(f => f.mockReset()); setup.mockReturnValue(scene) })
  afterEach(() => { window.scrollY = 0 })

  it('follows the scroll from stop to stop and back to the opening', async () => {
    layout(1000)
    await mount(); await tick()
    expect(data().flight).toBe('true')
    expect(scene.fly).not.toHaveBeenCalled()
    scroll(300)
    expect(scene.fly).toHaveBeenLastCalledWith(1 / 3)
    expect([data().away, line()]).toEqual(['2', ['Your workouts.']])
    scroll(600)
    expect(line()).toEqual(['Your weights.'])
    expect(host.querySelector('.rep-status').textContent).toBe('Your weights.')
    scroll(990)
    expect(scene.fly).toHaveBeenLastCalledWith(1)
    expect(line()).toEqual(['Your profile.'])
    scroll(0)
    expect(scene.fly).toHaveBeenLastCalledWith(0)
    expect([data().away, line()]).toEqual(['0', []])
  })

  it('goes on by the button, a stop at a time, and from the last to sign-in', async () => {
    layout(1000)
    const go = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await mount(); await tick()
    const next = () => host.querySelector('.rep-next')
    act(() => next().click())
    expect(go).toHaveBeenLastCalledWith({ top: 300, behavior: 'smooth' })
    scroll(300)
    act(() => next().click())
    expect(go).toHaveBeenLastCalledWith({ top: 600, behavior: 'smooth' })
    scroll(900)
    act(() => next().click())
    expect(state()).toBe('AUTH_READY')
    expect(scene.finish).toHaveBeenCalledOnce()
    expect(document.activeElement).toBe(host.querySelector('.rep-auth button'))
    expect(data().flight).toBe('false')
    expect(next()).toBeNull()
  })

  it('goes back to the opening when a lift starts or a control is focused a little way off', async () => {
    layout(1000)
    const go = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await mount(); await tick()
    const grip = host.querySelector('.rep-grip')
    grip.setPointerCapture = () => {}
    const down = () => act(() => { grip.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0, pointerId: 1 })) })
    down()
    expect(go).not.toHaveBeenCalled()
    scroll(20)
    expect(state(), 'the last pixels of a scroll do not take the weight away').toBe('GRIPPED')
    scroll(100)
    expect(state()).not.toBe('GRIPPED')
    expect(data().away).toBe('1')
    down()
    expect(go).toHaveBeenLastCalledWith(0, 0)
    go.mockClear()
    act(() => host.querySelector('.rep-instruction').focus())
    expect(go).toHaveBeenLastCalledWith(0, 0)
  })

  it('does not lift on Space once the opening is left', async () => {
    layout(1000)
    await mount(); await tick()
    const space = () => act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true })) })
    scroll(300)
    space()
    expect(state()).toBe('IDLE')
    scroll(0)
    space()
    expect(state()).toBe('COMPLETED')
  })

  it('holds the lens still once the lift is done', async () => {
    layout(1000)
    await mount(); await tick()
    act(() => host.querySelector('.rep-instruction').click())
    expect(scene.complete).toHaveBeenCalledOnce()
    scroll(400)
    expect(scene.fly).not.toHaveBeenCalled()
    expect(host.querySelector('.rep-next')).toBeNull()
  })

  it('waits for the boot screen to go', async () => {
    layout(1000)
    const boot = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'boot' }))
    await mount(); await tick()
    expect(data().flight).toBe('false')
    await act(async () => { boot.remove(); await new Promise(resolve => setTimeout(resolve)) })
    expect(data().flight).toBe('true')
  })

  it('stays out where the styles leave it no room, and for a visitor who had scrolled on already', async () => {
    layout(0)
    await mount(); await tick()
    scroll(500)
    expect(scene.fly).not.toHaveBeenCalled()
    act(() => root.render(null))
    window.scrollY = 300
    await mount(); await tick()
    expect(data().flight).toBe('false')
    expect(host.querySelector('.rep-next')).toBeNull()
  })

  it('keeps the whole line up in a language that says it in one', async () => {
    layout(1000)
    await setLang('zh-TW')
    try {
      await mount(); await tick()
      expect(line()).toEqual([])
      scroll(300)
      const first = line()
      expect(first).toHaveLength(1)
      scroll(900)
      expect(line()).toEqual(first)
    } finally { await act(async () => { await setLang('en') }) }
  })
})
