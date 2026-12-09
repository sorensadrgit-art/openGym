// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const calls = []
// The server's answers (api/server.js GET /api/oauth/request): 404 for a request it no longer
// holds, 401 for a browser with no session (a guest, or a session that ended).
const refused = (status, error) => Object.assign(new Error(error), { status, data: { error } })
const { signInAgain, server } = vi.hoisted(() => ({ signInAgain: vi.fn(), server: { session: false } }))
vi.mock('../components/ServerSync.jsx', () => ({ signInAgain }))
vi.mock('../lib/api.js', async orig => ({
  ...(await orig()),
  api: vi.fn(async (path, init) => {
    calls.push({ path, body: init?.body ? JSON.parse(init.body) : null })
    if (path.startsWith('/api/oauth/request')) {
      if (path.includes('gone')) throw refused(404, 'this sign-in has expired; start it again from the assistant')
      if (path.includes('guest') && !server.session) throw refused(401, 'not signed in')
      if (path.includes('offline')) throw new Error('The server did not answer in time.')
      return { id: 'r1', client: 'Claude', redirectHost: 'claude.ai', scopes: { workouts: 'view', plans: 'off', bodyweight: 'off', measurements: 'off', notes: 'off' } }
    }
    return { redirect: 'https://claude.ai/api/mcp/auth_callback?code=c&state=s' }
  }),
  appBase: () => '/', remoteAuth: () => null
}))
const { default: Connect } = await import('./Connect.jsx')
const { useStore } = await import('../store/useStore.js')
const { RESUME_KEY, takeConnect } = await import('../lib/connect-resume.js')

let host, root
beforeEach(() => {
  calls.length = 0; signInAgain.mockClear(); sessionStorage.clear(); useStore.setState({ user: null }); server.session = false
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })
const mount = async id => { await act(async () => { root.render(<MemoryRouter initialEntries={['/connect/' + id]}><Routes>
  <Route path="/connect/:id" element={<Connect />} />
  <Route path="/settings/account" element={<p className="at-account">Account</p>} />
  <Route path="/home" element={<p className="at-home">Home</p>} />
</Routes></MemoryRouter>) }); await act(async () => {}) }
const btn = text => [...host.querySelectorAll('.btn')].find(b => b.textContent.trim() === text)

describe('the connector consent screen', () => {
  it('names the assistant and where it goes back, and approves with the scopes it shows', async () => {
    const assign = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true })
    await mount('r1')
    expect(host.textContent).toContain('Claude wants to use your Ironvane')
    expect(host.textContent).toContain('claude.ai')
    await act(async () => { btn('Allow').click() })
    const approve = calls.find(c => c.path === '/api/oauth/approve')
    expect(approve.body).toEqual({ id: 'r1', scopes: { workouts: 'view', plans: 'off', bodyweight: 'off', measurements: 'off', notes: 'off' }, days: 90 })
    expect(assign).toHaveBeenCalledWith('https://claude.ai/api/mcp/auth_callback?code=c&state=s')
  })
  it('an expired request says so and makes nothing', async () => {
    await mount('gone')
    expect(host.textContent).toContain('This sign-in has expired')
    expect(btn('Sign in')).toBeUndefined()
    expect(calls.some(c => c.path === '/api/oauth/approve')).toBe(false)
  })
  it('a request it cannot reach is not offered a sign-in either', async () => {
    await mount('offline')
    expect(host.textContent).toContain('This sign-in has expired')
    expect(btn('Sign in')).toBeUndefined()
  })
})

// A guest ("Continue without account") who opens the link: the server answers only a session, so
// the request was there all along. It used to say "This sign-in has expired" (recorded 2026-12-06).
describe('the consent link opened as a guest', () => {
  const ID = 'guestReq12'
  it('offers to sign in instead of saying it expired', async () => {
    await mount(ID)
    expect(host.textContent).not.toContain('This sign-in has expired')
    expect(host.querySelector('h1').textContent).toBe('Sign in to answer the assistant')
    expect(host.textContent).toContain('this page opens again')
    expect(btn('Sign in').className).toContain('primary')
    expect(calls.some(c => c.path === '/api/oauth/approve' || c.path === '/api/oauth/deny')).toBe(false)
  })
  it('Sign in keeps the consent route for after the sign-in and goes to the account screen', async () => {
    await mount(ID)
    await act(async () => { btn('Sign in').click() })
    expect(host.querySelector('.at-account')).not.toBeNull()
    expect(JSON.parse(sessionStorage.getItem(RESUME_KEY)).route).toBe('/connect/' + ID)
    // What App takes back once there is a signed-in profile (lib/connect-resume.js).
    expect(takeConnect()).toBe('/connect/' + ID)
    expect(signInAgain).not.toHaveBeenCalled()
  })
  it('once signed in, the same link shows the consent screen', async () => {
    await mount(ID)
    calls.length = 0
    server.session = true
    await act(async () => { useStore.setState({ user: { id: 'u1', name: 'Sam' } }) })
    await act(async () => {})
    expect(calls.some(c => c.path.startsWith('/api/oauth/request'))).toBe(true)
    expect(host.textContent).toContain('Claude wants to use your')
  })
  it('a signed-in profile whose session ended signs in again right here', async () => {
    useStore.setState({ user: { id: 'u1', name: 'Sam' } })
    await mount(ID)
    expect(host.querySelector('h1').textContent).toBe('Sign in to answer the assistant')
    await act(async () => { btn('Sign in').click() })
    expect(signInAgain).toHaveBeenCalledTimes(1)
    expect(host.querySelector('.at-account')).toBeNull()
  })
  it('once signed in again (still signed in throughout), the request is asked for again and shown', async () => {
    useStore.setState({ user: { id: 'u1', name: 'Sam' } })
    await mount(ID)
    expect(host.querySelector('h1').textContent).toBe('Sign in to answer the assistant')
    // The passkey or password sign-in sets a fresh user; the session is good again.
    server.session = true
    await act(async () => { useStore.setState({ user: { id: 'u1', name: 'Sam' } }) })
    expect(host.querySelector('h1').textContent).toMatch(/^Claude wants to use your /)
  })
  it('a new user object while the consent is up does not ask again (the choices stay)', async () => {
    server.session = true
    useStore.setState({ user: { id: 'u1', name: 'Sam' } })
    await mount(ID)
    const before = calls.filter(c => c.path.startsWith('/api/oauth/request')).length
    await act(async () => { useStore.setState({ user: { id: 'u1', name: 'Sam' } }) })
    expect(calls.filter(c => c.path.startsWith('/api/oauth/request')).length).toBe(before)
  })
  it('Back to openGym goes home', async () => {
    await mount(ID)
    await act(async () => { btn('Back to Ironvane').click() })
    expect(host.querySelector('.at-home')).not.toBeNull()
  })
})
