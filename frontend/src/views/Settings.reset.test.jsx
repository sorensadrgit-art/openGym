// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Settings from './Settings.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

// "Reset everything" is one dialog with two truths. A guest's data lives in this browser only.
// A signed-in profile pushes the empty state to the server like any other change, so the wipe
// reaches every device that syncs with it.
const mocks = vi.hoisted(() => {
  const state = { S: null, user: null }
  state.replaceState = vi.fn()
  state.resetEverything = vi.fn()
  state.confirmSheet = vi.fn()
  state.api = vi.fn(() => Promise.resolve({ ok: true }))
  state.toast = vi.fn()
  state.forgetDevice = vi.fn(() => Promise.resolve(true))
  state.foreign = false
  state.snapshot = () => ({
    S: state.S,
    user: state.user,
    update: mut => {
      const next = structuredClone(state.S)
      mut(next)
      state.S = next
    },
    replaceState: state.replaceState, resetEverything: state.resetEverything, setUser: vi.fn(), pullState: vi.fn(), pushState: vi.fn(),
    signOut: vi.fn(), signOutAll: vi.fn(), resetDemo: vi.fn(), disconnectServer: vi.fn(),
  })
  return state
})
vi.mock('../store/useStore.js', () => {
  const useStore = selector => selector ? selector(mocks.snapshot()) : mocks.snapshot()
  useStore.getState = mocks.snapshot
  return { useStore, DEF: { reminder: { time: '17:30' }, workouts: [] }, hasData: () => false }
})
vi.mock('../store/useUI.js', () => {
  const snap = () => ({ toast: (...a) => mocks.toast(...a), openSheet: vi.fn() })
  const useUI = selector => selector ? selector(snap()) : snap()
  useUI.getState = snap
  return { useUI }
})
vi.mock('react-router-dom', () => ({ useNavigate: () => () => {} }))
vi.mock('../lib/api.js', () => ({
  api: (...a) => mocks.api(...a), webauthnOK: () => false, passkeyLogin: vi.fn(), passkeyRegister: vi.fn(), IS_ANDROID: false,
}))
vi.mock('../lib/push.js', () => ({ pushSupported: () => false, enablePush: vi.fn(), disablePush: vi.fn(), sendTestPush: vi.fn() }))
vi.mock('../lib/wakelock.js', () => ({ wakeLockSupported: () => false }))
vi.mock('../lib/reset-device.js', () => ({ forgetDeviceData: () => mocks.forgetDevice(), webdavIsForeign: () => mocks.foreign }))
vi.mock('../sheets.jsx', () => ({
  starterPlanSheet: vi.fn(), confirmSheet: (...a) => mocks.confirmSheet(...a), importFromApp: vi.fn(),
  importFromHevy: vi.fn(), equipmentProfileSheet: vi.fn(), menuSheet: vi.fn(),
}))

globalThis.__APP_VERSION__ ??= 'test'

let host, root
beforeEach(() => {
  mocks.S = {
    unit: 'kg', restSec: 90, restPauseSec: 15, sound: false, effort: 'none',
    gifSize: 'full', workouts: [], routines: [], exWeights: {},
  }
  mocks.user = null
  mocks.replaceState.mockClear()
  mocks.resetEverything.mockClear()
  mocks.confirmSheet.mockClear()
  mocks.api.mockClear()
  mocks.toast.mockClear()
  mocks.forgetDevice.mockClear()
  mocks.foreign = false
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = () => act(() => root.render(<Settings page="data" />))
const resetRow = () => [...host.querySelectorAll('.lrow')].find(r => r.textContent.includes('Reset everything'))
const openDialog = () => {
  act(() => { resetRow().click() })
  expect(mocks.confirmSheet).toHaveBeenCalledTimes(1)
  return mocks.confirmSheet.mock.calls[0][0]
}
// Any request naming the AI Coach (its routes are gone from the server): there must be none.
const coachCalls = () => mocks.api.mock.calls.filter(([path]) => /coach/i.test(String(path)))

const PROFILE = ['Your plan, your own exercises, your gyms and your settings', 'Workouts and their records, dumbbell records included', 'Body weight, measurements and health readings', 'Photos and videos']
const DEVICE = ['The WebDAV backup link and its password', 'The openNutrition link and the days it read', 'KineLab recordings']

describe('Settings — reset everything', () => {
  it('forgets what this device keeps beside the profile, and says when it could not', async () => {
    mocks.forgetDevice.mockResolvedValueOnce(false)
    mount()
    await act(async () => { openDialog().onConfirm() })
    expect(mocks.forgetDevice).toHaveBeenCalledTimes(1)
    expect(mocks.toast).toHaveBeenLastCalledWith('Some KineLab recordings or saved links could not be deleted. Try again.')
  })

  it('does not promise to delete a WebDAV link another account made here', () => {
    mocks.foreign = true
    mount()
    expect(openDialog().details[0].items).toEqual([...PROFILE, ...DEVICE.slice(1)])
  })

  it('guest: says the wipe is local, resets to the defaults', () => {
    mount()
    const dialog = openDialog()
    expect(dialog.title).toBe('Reset everything?')
    expect(dialog.details).toEqual([{ title: 'Deleted on this device:', items: [...PROFILE, ...DEVICE] }])
    expect(dialog.message).toBe('Your language, age range and display settings on this device stay, and so does what other profiles saved here. Backups already on your WebDAV server stay too. This cannot be undone.')
    expect(mocks.forgetDevice).not.toHaveBeenCalled()
    act(() => { dialog.onConfirm() })
    // the store's reset: the empty copy, stamped (useStore resetEverything)
    expect(mocks.resetEverything).toHaveBeenCalledTimes(1)
    expect(coachCalls()).toHaveLength(0)
    expect(mocks.toast).toHaveBeenCalledWith('All data reset')
  })

  it('signed in: says the wipe reaches the server and every device', () => {
    mocks.user = { uid: 'u1', name: 'Ana' }
    mount()
    const dialog = openDialog()
    expect(dialog.details).toEqual([
      { title: 'Deleted from your profile on this server and on every signed-in device:', items: PROFILE },
      { title: 'Deleted on this device only:', items: ['Health readings kept only here', 'Photos for the body picker', ...DEVICE] },
    ])
    act(() => { dialog.onConfirm() })
    expect(coachCalls()).toHaveLength(0)   // the AI Coach is gone; nothing of it to forget
    expect(mocks.resetEverything).toHaveBeenCalledTimes(1)
    expect(mocks.toast).toHaveBeenCalledWith('All data reset')
  })

})

describe('Settings — footer', () => {
  it('links the source code to this build’s repository, on About & updates', () => {
    act(() => root.render(<Settings page="about" />))
    const link = [...host.querySelectorAll('a')].find(a => a.textContent === 'Source code')
    expect(link.getAttribute('href')).toBe('https://github.com/sorensadrgit-art/openGym')
  })
})
