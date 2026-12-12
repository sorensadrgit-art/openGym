// @vitest-environment happy-dom
// Settings → Integrations → Upload address (R14): off it offers the address, on it shows and
// copies it with the FitoTrack steps, lists what waits on the server, lets the person discard a
// file this device could not read, and a new address or Turn off asks first.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const URL0 = 'https://gym.example.com/api/inbox/upload/ogt_' + 'A'.repeat(43)
const mocks = vi.hoisted(() => ({ view: null, calls: [], confirm: null, copied: null, status: { unreadable: [], busy: false, last: 0 }, checked: 0, discarded: [] }))
vi.mock('../lib/activity-inbox-run.js', () => ({
  getInbox: async () => mocks.view,
  makeAddress: async renew => {
    mocks.calls.push(['make', renew])
    mocks.view = { ...mocks.view, address: { on: true, base: 'https://gym.example.com/api/inbox/upload', url: renew ? URL0.replace(/A+$/, 'B'.repeat(43)) : URL0, token: 'ogt_' + (renew ? 'B' : 'A').repeat(43) } }
  },
  stopAddress: async () => { mocks.calls.push(['stop']); mocks.view = { ...mocks.view, address: { on: false } } },
  checkInbox: async () => { mocks.checked++ },
  discardWaiting: async id => { mocks.discarded.push(id); mocks.view = { ...mocks.view, files: mocks.view.files.filter(f => f.id !== id) } },
  inboxStatus: () => mocks.status,
  onInboxStatus: () => () => {},
}))
vi.mock('../sheets.jsx', () => ({ confirmSheet: o => { mocks.confirm = o } }))
vi.mock('../lib/clipboard.js', () => ({ copyText: async v => { mocks.copied = v; return true } }))

const { ActivityInboxSheet } = await import('./ActivityInbox.jsx')
let root, host
const btn = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve() }) }
const limits = { maxMB: 5, maxFiles: 50, days: 30 }
beforeEach(() => {
  mocks.view = { address: { on: false }, files: [], limits }
  mocks.calls = []; mocks.confirm = null; mocks.copied = null; mocks.checked = 0; mocks.discarded = []
  mocks.status = { unreadable: [], busy: false, last: 0 }
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('the upload address sheet', () => {
  it('makes the address, shows it with the FitoTrack steps, copies it and the token', async () => {
    act(() => root.render(<ActivityInboxSheet close={() => {}} />))
    await flush()
    expect(host.textContent).toContain('Files up to 5 MB, at most 50 waiting, each kept for 30 days.')
    act(() => btn('Make my upload address').click())
    await flush()
    expect(mocks.calls).toEqual([['make', false]])
    expect(host.querySelector('.cal-url').textContent).toBe(URL0)
    expect(host.textContent).toContain('Export workouts as GPX')
    act(() => btn('Copy address').click())
    await flush()
    expect(mocks.copied).toBe(URL0)
    act(() => btn('Copy token').click())
    await flush()
    expect(mocks.copied).toBe('ogt_' + 'A'.repeat(43))
  })

  it('a new address and Turn off ask first', async () => {
    mocks.view.address = { on: true, base: 'https://gym.example.com/api/inbox/upload', url: URL0, token: 'ogt_' + 'A'.repeat(43) }
    act(() => root.render(<ActivityInboxSheet close={() => {}} />))
    await flush()
    act(() => btn('Make a new address').click())
    expect(mocks.calls).toEqual([])
    await act(async () => { await mocks.confirm.onConfirm() })
    await flush()
    expect(mocks.calls).toEqual([['make', true]])
    expect(host.querySelector('.cal-url').textContent).toMatch(/B{43}$/)
    act(() => btn('Turn off').click())
    await act(async () => { await mocks.confirm.onConfirm() })
    await flush()
    expect(mocks.calls.at(-1)).toEqual(['stop'])
    expect(btn('Make my upload address')).toBeTruthy()
  })

  it('lists what waits; a file this device could not read can be discarded, after a question', async () => {
    const a = 'a'.repeat(64), b = 'b'.repeat(64)
    mocks.view = { address: { on: true, url: URL0, base: 'x' }, files: [{ id: a, kind: 'gpx', size: 10, received: Date.now() }, { id: b, kind: 'fit', size: 10, received: Date.now() }], limits }
    mocks.status = { unreadable: [b], busy: false, last: 1 }
    act(() => root.render(<ActivityInboxSheet close={() => {}} />))
    await flush()
    expect(host.textContent).toContain('This device could not read it.')
    expect(host.textContent).toContain('Comes in the next time this device looks.')
    const discard = [...host.querySelectorAll('button')].filter(x => x.textContent.trim() === 'Discard')
    expect(discard).toHaveLength(1)
    act(() => discard[0].click())
    expect(mocks.discarded).toEqual([])
    await act(async () => { await mocks.confirm.onConfirm() })
    await flush()
    expect(mocks.discarded).toEqual([b])
    act(() => btn('Check now').click())
    await flush()
    expect(mocks.checked).toBe(1)
  })

  it('says so when the server cannot be reached', async () => {
    mocks.view = null
    const run = await import('../lib/activity-inbox-run.js')
    vi.spyOn(run, 'getInbox').mockRejectedValueOnce(new Error('offline'))
    act(() => root.render(<ActivityInboxSheet close={() => {}} />))
    await flush()
    expect(host.textContent).toContain('Could not reach your server')
  })
})
