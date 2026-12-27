// @vitest-environment happy-dom
// "Reset everything" and KineLab's recordings: whose go, and whose stay. The videos themselves are
// in IndexedDB, which only a real browser has (e2e/reset-everything.e2e.mjs).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetStudioRecordings, studioProfile } from './studio-recordings.js'

const signedIn = id => { localStorage.setItem('gym_owner', id); localStorage.setItem('gym_user', JSON.stringify({ id })) }
beforeEach(() => { vi.unstubAllGlobals(); localStorage.clear() })
/** The same storage, refusing every write while `is()` says it is full. Reading and removing go on. */
const fullWhile = is => {
  const real = localStorage
  vi.stubGlobal('localStorage', {
    get length() { return real.length }, key: i => real.key(i), getItem: k => real.getItem(k), removeItem: k => real.removeItem(k),
    setItem: (k, v) => { if (is()) throw new DOMException('full', 'QuotaExceededError'); real.setItem(k, v) },
  })
}

describe('studioProfile', () => {
  it('names the same profile the studio does', async () => {
    const cases = {
      guest: () => localStorage.setItem('gym_guest', '1'),
      account: () => signedIn('a b/ü'),
      'a guest beside a remembered account': () => { signedIn('a'); localStorage.setItem('gym_guest', '1') },
      'signed out, owner kept': () => localStorage.setItem('gym_owner', 'a'),
      'another account': () => { signedIn('a'); localStorage.setItem('gym_owner', 'b') },
      broken: () => localStorage.setItem('gym_user', '{'),
      nobody: () => {},
    }
    for (const [name, set] of Object.entries(cases)) {
      localStorage.clear()
      set()
      vi.resetModules()
      const { studioKey } = await import('../../kinelab/src/ironvane-profile.mjs')
      expect(studioKey('x'), name).toBe('iv-motion:' + studioProfile() + ':x')
    }
  })
})

describe('forgetStudioRecordings', () => {
  it('deletes what the studio really saved for this profile, and nothing of another or of its settings', async () => {
    signedIn('u1')
    vi.resetModules()
    const { SessionStorage } = await import('../../kinelab/src/sessions/session-storage.mjs')
    expect(new SessionStorage().saveSession({ id: 's1', recordedAt: 1, exerciseId: 'squat', frameCount: 1 })).toBe(true)
    localStorage.setItem('iv-motion:user:u1:kinelab_motion_settings_v2', '{}')
    localStorage.setItem('iv-motion:user:u10:kinelab_session_data_s1', '{}')
    localStorage.setItem('iv-motion:guest:kinelab_sessions_index_v1', '[]')
    expect(new SessionStorage().getIndex()).toHaveLength(1)
    await forgetStudioRecordings()
    expect(new SessionStorage().getIndex()).toEqual([])
    expect(Object.keys(localStorage).filter(k => k.startsWith('iv-motion:')).sort()).toEqual([
      'iv-motion:guest:kinelab_sessions_index_v1',
      'iv-motion:user:u10:kinelab_session_data_s1',
      'iv-motion:user:u1:kinelab_motion_settings_v2',
      'iv-motion:user:u1:kinelab_reset',                 // the mark for a studio still open
    ])
  })
  it('makes room before it asks for any: a full storage does not keep the recordings', async () => {
    localStorage.setItem('gym_guest', '1')
    localStorage.setItem('iv-motion:guest:kinelab_session_data_s1', '{}')
    localStorage.setItem('iv-motion:guest:kinelab_sessions_index_v1', '[{"id":"s1"}]')
    fullWhile(() => localStorage.getItem('iv-motion:guest:kinelab_session_data_s1') !== null)
    await forgetStudioRecordings()
    vi.unstubAllGlobals()
    expect(Object.keys(localStorage).filter(k => /session/.test(k))).toEqual([])
  })
  it('deletes them even when nothing at all can be written, and then says that a studio may still be open', async () => {
    localStorage.setItem('gym_guest', '1')
    localStorage.setItem('iv-motion:guest:kinelab_session_data_s1', '{}')
    fullWhile(() => true)
    await expect(forgetStudioRecordings()).rejects.toThrow('full')
    vi.unstubAllGlobals()
    expect(Object.keys(localStorage).filter(k => /session/.test(k))).toEqual([])
  })
  it('a studio that was open saves nothing afterwards; one opened later does', async () => {
    localStorage.setItem('gym_guest', '1')
    const session = { id: 's2', recordedAt: 1, exerciseId: 'squat', frameCount: 1 }
    vi.resetModules()
    const open = new (await import('../../kinelab/src/sessions/session-storage.mjs')).SessionStorage()
    await forgetStudioRecordings()
    expect(open.insertSession(session)).toBe('failed')
    expect(open.saveSession(session)).toBe(false)
    expect(Object.keys(localStorage).filter(k => /session/.test(k))).toEqual([])
    vi.resetModules()
    const later = new (await import('../../kinelab/src/sessions/session-storage.mjs')).SessionStorage()
    expect(later.insertSession(session)).toBe('saved')
  })
})
