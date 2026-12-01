// @vitest-environment happy-dom

/* A push whose failure handling throws while the page is being torn down must not become an
   unhandled rejection. WebKit cancels an in-flight PUT on navigation and reports it as an access
   control error; doPush catches that, but its catch runs failed() -> setSync() -> set(), and a
   subscriber that throws there (a listener mid-teardown) made doPush reject. pushState promises
   "never throws" (see settle), and several callers drop the promise: the pagehide flush, the
   debounce timer, and the follow-up inside .finally. The boundary keeps the contract: the copy
   stays owed and nothing leaks. Found by the cloud-webkit guest-10 E2E on Windows (PR #173
   baseline acceptance); the same test passes on Chromium and CI Linux WebKit by timing. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/api.js', () => ({ api: vi.fn(), setRemoteAuth: vi.fn() }))
const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('../sheets.jsx', () => ({ askAddDeviceData: vi.fn(async () => 'keep') }))
vi.mock('./useUI.js', () => ({ useUI: { getState: () => ({ toast, stopRest: vi.fn(), abandonWork: vi.fn() }) } }))

import { api } from '../lib/api.js'
import { DEF, useStore } from './useStore.js'

const clone = value => JSON.parse(JSON.stringify(value))
const USER = { id: 'user-1', name: 'One' }
const fresh = { offline: false, pending: false, auth: false, lastError: null, lastSynced: 0, server: null }
// What WebKit says when it cancels a fetch mid-navigation: no status, so doPush sees a network error.
const cancelled = () => new Error('Fetch API cannot load http://localhost/api/data due to access control checks.')

let unsubscribe = null
beforeEach(() => {
  localStorage.clear()
  api.mockReset(); toast.mockReset()
  useStore.setState({ S: clone(DEF), user: USER, ready: true, sync: { ...fresh }, config: null })
  api.mockImplementation(() => Promise.reject(cancelled()))
  // A listener that throws when the push's failure marks the device offline: the teardown stand-in.
  unsubscribe = useStore.subscribe((s, prev) => {
    if (s.sync?.offline && !prev.sync?.offline) throw new Error('subscriber mid-teardown')
  })
})
afterEach(() => {
  if (unsubscribe) { unsubscribe(); unsubscribe = null }
  vi.restoreAllMocks()
})

describe('a push whose failure handling throws', () => {
  it('keeps the never-throws contract and leaves the copy owed', async () => {
    await expect(useStore.getState().pushState()).resolves.toBeUndefined()
    expect(api).toHaveBeenCalledWith('/api/data', expect.objectContaining({ method: 'PUT' }))
    expect(localStorage.getItem('gym_dirty')).toBe('1')
  })

  it('a second push asked for while one is in flight settles too (the dropped follow-up)', async () => {
    const first = useStore.getState().pushState()
    const second = useStore.getState().pushState()
    // The coalesced caller gets the follow-up push's own outcome; what matters is that neither
    // promise rejects.
    const settled = await Promise.all([first, second])
    expect(settled).toHaveLength(2)
    expect(settled[0]).toBeUndefined()
  })

  it('the pagehide flush asks for a push without leaking a rejection', async () => {
    // happy-dom does not forward Node promise rejections to window's unhandledrejection event;
    // the leak itself is covered by the two tests above (a dropped rejection fails the run through
    // vitest's process-level reporting). Here: the flush still asks for the push it exists for.
    // Arm the debounce the flush exists for: a change owed to the server.
    useStore.getState().update(s => { s.unit = 'lb' })
    window.dispatchEvent(new Event('pagehide'))
    await new Promise(r => setTimeout(r, 0))
    await new Promise(r => setTimeout(r, 0))
    expect(api).toHaveBeenCalledWith('/api/data', expect.objectContaining({ method: 'PUT' }))
  })
})