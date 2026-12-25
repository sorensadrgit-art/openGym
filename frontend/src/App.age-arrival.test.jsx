// @vitest-environment happy-dom
// The age question on a new device (App.jsx, lib/age-policy.js bandPending): from a sign-in until
// the account's profile has arrived its band is not known, and nobody is asked. An account whose
// profile turns out to have no band is asked then. The store is the real one; only the server is not.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { api } = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock('./lib/sound.js', () => ({
  setPlayOnSilent: vi.fn(), setVibrate: vi.fn(), setAlarmBuzzer: vi.fn(),
  beep: vi.fn(), chime: vi.fn(), vibrate: vi.fn(), alertBuzz: vi.fn(), unlock: vi.fn(),
  playOnSilentSupported: vi.fn(() => false), vibrateSupported: vi.fn(() => false), appleTouchDevice: vi.fn(() => false),
}))
vi.mock('./lib/api.js', async importOriginal => ({ ...await importOriginal(), api, beacon: vi.fn() }))

import App from './App.jsx'
import { DEF, useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { askAddDeviceData } from './sheets.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const SAM = { id: 'u-sam', name: 'Sam' }
let host, root, original, reads

const copy = extra => ({ ...structuredClone(DEF), sound: false, ...extra })
const account = extra => ({ state: { ...copy(), _ts: 100, ...extra }, rev: 4 })
const workout = id => ({ id, d: '2026-12-01', start: 1, entries: [] })
const asked = () => host.textContent.includes('How old are you?')
const notice = () => host.textContent.includes('Accounts start at 16')
const tabs = () => document.querySelector('#tabbar')
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r)) })
// The oldest GET /api/data still waiting is answered, or fails.
const arrive = async value => { reads.shift().resolve(value); await settle() }
const fail = async error => { reads.shift().reject(error); await settle() }
const unreachable = () => new TypeError('Failed to fetch')
const button = name => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name)

async function open(path) {
  window.location.hash = '#' + path
  root = createRoot(host)
  await act(async () => root.render(<App />))
  await settle()
}
// What every sign-in does: views/Login.jsx, PasswordAuth.jsx, ServerSync.jsx, Passkeys.jsx.
async function signIn(adopt = true) {
  await act(async () => {
    useStore.getState().setUser(SAM, { adopt })
    useStore.getState().adoptProfile(askAddDeviceData, adopt === true ? {} : adopt).catch(() => {})
  })
  await settle()
}

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
  original = useStore.getState()
  reads = []
  api.mockReset()
  api.mockImplementation((path, opts) => {
    if (path === '/api/data' && opts?.method !== 'PUT') return new Promise((resolve, reject) => reads.push({ resolve, reject }))
    if (path === '/api/data') return Promise.resolve({ ok: true, rev: 5 })
    if (path === '/api/me') return Promise.resolve({ user: SAM })
    if (path === '/api/config') return Promise.resolve({ allow_guest: true, signed_in: true })
    return Promise.resolve({})
  })
  window.scrollTo = vi.fn()
  useUI.setState({ sheets: [], work: null, timer: null, ageStop: false })
  useStore.setState({ S: copy(), user: null, ready: true, boot: vi.fn(), ageDevice: 'adult', config: { allow_guest: true } })
  host = document.createElement('div')
  document.body.appendChild(host)
})
afterEach(async () => {
  await act(async () => { useStore.getState().setUser(null) })
  act(() => root.unmount())
  host.remove()
  useStore.setState(original)
  useUI.setState({ ageStop: false, sheets: [] })
  window.history.replaceState(null, '', '/')
  localStorage.clear(); sessionStorage.clear()
})

describe.each([
  ['a passkey, a password or signing in again', () => open('/home').then(() => signIn())],
  ['a device link', () => open('/home').then(() => signIn({ alwaysAsk: true }))],
  ['the return from the identity provider', async () => {
    window.history.replaceState(null, '', '/?oidc=signed-in#/home')
    useStore.setState({ ready: false, config: null, boot: original.boot })
    await open('/home')
  }],
])('signed in on a new device by %s', (_, arriveSignedIn) => {
  it('an account that has answered is never asked, however long its profile takes', async () => {
    await arriveSignedIn()
    expect(useStore.getState().user).toEqual(SAM)
    expect(reads).toHaveLength(1)
    expect(asked()).toBe(false)
    expect(host.textContent).toContain('Hi Sam')
    expect(tabs()).not.toBeNull()
    await arrive(account({ ageBand: 'adult' }))
    expect(useStore.getState().S.ageBand).toBe('adult')
    expect(asked()).toBe(false)
  })

  it('an account with no band is asked once its profile is in, and the answer is kept', async () => {
    await arriveSignedIn()
    expect(asked()).toBe(false)
    await arrive(account())
    expect(asked()).toBe(true)
    await act(async () => host.querySelector('[data-answer="teen"]').click())
    expect(asked()).toBe(false)
    expect(useStore.getState().S.ageBand).toBe('teen')
  })

  it('a new account, with no profile on the server yet, is asked', async () => {
    await arriveSignedIn()
    expect(asked()).toBe(false)
    await arrive({ state: null, rev: 0 })
    expect(asked()).toBe(true)
  })
})

it('a guest\'s band is not taken for the account\'s: no notice for an adult, the notice for a 13 to 15 account', async () => {
  useStore.setState({ S: copy({ ageBand: 'young' }) })
  await open('/home')
  await signIn()
  expect(notice()).toBe(false)
  expect(asked()).toBe(false)
  await arrive(account({ ageBand: 'adult' }))
  expect(notice()).toBe(false)

  await act(async () => useStore.getState().setUser(null))
  localStorage.removeItem('gym_owner')
  useStore.setState({ S: copy({ ageBand: 'adult' }) })
  await signIn()
  expect(notice()).toBe(false)
  await arrive(account({ ageBand: 'young' }))
  expect(notice()).toBe(true)
})

describe('while the sign-in\'s own question about this device\'s workouts is open', () => {
  beforeEach(async () => {
    useStore.setState({ S: copy({ workouts: [workout('guest-1')] }) })
    await open('/home')
    await signIn()
  })

  it.each([['Keep profile as is', 0], ['Add them', 1]])('no age question lies under it, and "%s" can be answered', async (answer, added) => {
    await arrive(account({ ageBand: 'adult', workouts: [workout('w1')] }))
    expect(button(answer)).toBeTruthy()
    expect(asked()).toBe(false)
    await act(async () => button(answer).click())
    await settle()
    await arrive(account({ ageBand: 'adult', workouts: [workout('w1')] }))   // read again once answered
    expect(useStore.getState().sync.held).toBe(false)
    expect(useStore.getState().S.workouts).toHaveLength(1 + added)
    expect(asked()).toBe(false)
  })

  it('an account with no band is asked after it, not before', async () => {
    await arrive(account({ workouts: [workout('w1')] }))
    expect(asked()).toBe(false)
    await act(async () => button('Keep profile as is').click())
    await settle()
    expect(asked()).toBe(false)
    await arrive(account({ workouts: [workout('w1')] }))
    expect(asked()).toBe(true)
  })
})

describe('the server cannot be reached for the profile', () => {
  it('the app stays usable and nobody is asked, try after try; the profile decides once it is there', async () => {
    await open('/home')
    await signIn()
    await fail(unreachable())
    expect(useStore.getState().sync).toMatchObject({ held: true, offline: true })
    expect(asked()).toBe(false)
    expect(tabs()).not.toBeNull()
    expect(host.textContent).toContain('Hi Sam')
    // Tried again and failed again: still held, still open.
    await act(async () => { useStore.getState().syncNow() })
    await fail(unreachable())
    expect(asked()).toBe(false)
    // Reached at last, and the account has no band: this is where it stops.
    await act(async () => { useStore.getState().syncNow() })
    await arrive(account())
    expect(useStore.getState().sync.held).toBe(false)
    expect(asked()).toBe(true)
    expect(tabs()).toBeNull()
  })

  it('a 13 to 15 account signing in again on its own copy keeps the notice all along', async () => {
    localStorage.setItem('gym_owner', SAM.id)
    useStore.setState({ S: copy({ ageBand: 'young' }) })
    await open('/home')
    await signIn()
    expect(notice()).toBe(true)
    await fail(unreachable())
    expect(notice()).toBe(true)
    expect(tabs()).toBeNull()
  })
})

it('no moment between the hold and the profile in which the band looks missing', async () => {
  // React draws in a microtask after a store change, so that is where the gap would show.
  const gaps = []
  useStore.setState({ S: copy({ workouts: [workout('guest-1')] }) })
  await open('/home')
  await signIn()
  await arrive(account({ ageBand: 'adult' }))
  const stop = useStore.subscribe(() => queueMicrotask(() => {
    const { S, sync, user } = useStore.getState()
    if (user && !sync.held && !S.ageBand) gaps.push('asked')
  }))
  await act(async () => button('Keep profile as is').click())
  await settle()
  await arrive(account({ ageBand: 'adult' }))
  stop()
  expect(useStore.getState().S.ageBand).toBe('adult')
  expect(gaps).toEqual([])
})
