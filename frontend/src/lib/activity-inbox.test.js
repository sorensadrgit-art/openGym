// The upload address's device side (R14, ADR 0017): which files a device collects, and the one
// rule that matters most, that a file leaves the server only once what it holds is saved here
// and on the server. A file this device cannot read stays for the person to discard.
import { describe, it, expect, vi } from 'vitest'
import { inboxOn, collectInbox, inboxFile, needsCheck, CHECK_GAP_MS } from './activity-inbox.js'

const files = (...ids) => ids.map((id, i) => ({ id, kind: 'gpx', size: 100, received: 1000 + i }))

function deps(over = {}) {
  const saved = []
  const removed = []
  return {
    saved, removed,
    account: 'u1',
    currentAccount: () => 'u1',
    fetchFile: vi.fn(async f => new Blob(['<gpx>' + f.id + '</gpx>'])),
    readFile: vi.fn(async () => ({ kind: 'records', records: [{ kind: 'session' }] })),
    save: vi.fn(records => { saved.push(records); return { ok: true, n: 1 } }),
    flush: vi.fn(async () => true),
    remove: vi.fn(async id => { removed.push(id) }),
    ...over,
  }
}

describe('inboxOn', () => {
  it('only for a signed-in profile on a server that offers it, never in the demo', () => {
    const config = { api_tokens: true, activity_uploads: { maxMB: 5, maxFiles: 50, days: 30 } }
    expect(inboxOn(config, { id: 'u1' }, false)).toBe(true)
    expect(inboxOn(config, null, false)).toBe(false)
    expect(inboxOn(config, { id: 'u1' }, true)).toBe(false)
    expect(inboxOn({ api_tokens: true }, { id: 'u1' }, false)).toBe(false)
    expect(inboxOn(null, { id: 'u1' }, false)).toBe(false)
  })
})

describe('collectInbox', () => {
  it('imports every file, saves once, then deletes each from the server', async () => {
    const d = deps()
    const r = await collectInbox(files('a', 'b'), d)
    expect(d.saved).toHaveLength(2)
    expect(d.flush).toHaveBeenCalledTimes(1)
    expect(d.removed).toEqual(['a', 'b'])
    expect(r).toMatchObject({ imported: 2, collected: ['a', 'b'], unreadable: [], kept: [], stopped: false })
    // deleted only after the save reached the server
    expect(d.flush.mock.invocationCallOrder[0]).toBeLessThan(d.remove.mock.invocationCallOrder[0])
  })

  it('a run sent twice imports nothing new and is still collected', async () => {
    const d = deps({ save: vi.fn(() => ({ ok: true, n: 0 })) })
    const r = await collectInbox(files('a'), d)
    expect(r.imported).toBe(0)
    expect(r.collected).toEqual(['a'])
  })

  it('a file this device cannot read stays on the server and is not fetched again', async () => {
    const skip = new Set()
    const d = deps({ readFile: vi.fn(async (blob, f) => (f.id === 'bad' ? { error: 'unreadable' } : { kind: 'records', records: [{ kind: 'session' }] })), skip })
    const r = await collectInbox(files('bad', 'ok'), d)
    expect(r.unreadable).toEqual(['bad'])
    expect(d.removed).toEqual(['ok'])
    expect(skip.has('bad')).toBe(true)
    const again = await collectInbox(files('bad'), d)
    expect(again.unreadable).toEqual(['bad'])
    expect(d.fetchFile).toHaveBeenCalledTimes(2)
    // a CSV-like answer (columns to confirm) is not something a run can import either
    const csv = await collectInbox(files('c'), deps({ readFile: async () => ({ kind: 'csv', table: {} }) }))
    expect(csv.unreadable).toEqual(['c'])
    // nor is a file with nothing in it to import (a GPX without a track): deleting it would lose it unseen
    const empty = await collectInbox(files('e'), deps({ readFile: async () => ({ kind: 'records', records: [] }) }))
    expect(empty.unreadable).toEqual(['e'])
  })

  it('nothing is deleted when the save did not reach the server', async () => {
    const d = deps({ flush: vi.fn(async () => false) })
    const r = await collectInbox(files('a', 'b'), d)
    expect(d.remove).not.toHaveBeenCalled()
    expect(r.kept).toEqual(['a', 'b'])
    expect(r.collected).toEqual([])
  })

  it('nothing is deleted when this device could not save it', async () => {
    const d = deps({ save: vi.fn(() => ({ ok: false, n: 0 })) })
    const r = await collectInbox(files('a'), d)
    expect(d.flush).not.toHaveBeenCalled()
    expect(d.remove).not.toHaveBeenCalled()
    expect(r.kept).toEqual(['a'])
  })

  it('a file that would not download is left for the next time; the rest go on', async () => {
    const d = deps({ fetchFile: vi.fn(async f => { if (f.id === 'a') throw new Error('offline'); return new Blob(['x']) }) })
    const r = await collectInbox(files('a', 'b'), d)
    expect(r.kept).toEqual(['a'])
    expect(r.collected).toEqual(['b'])
  })

  it('a delete that fails keeps the file listed as kept, not collected', async () => {
    const d = deps({ remove: vi.fn(async () => { throw new Error('offline') }) })
    const r = await collectInbox(files('a'), d)
    expect(r.kept).toEqual(['a'])
    expect(r.collected).toEqual([])
  })

  it('stops when the device switched to another account, and imports nothing into it', async () => {
    let who = 'u1'
    const d = deps({ currentAccount: () => who, fetchFile: vi.fn(async () => { who = 'u2'; return new Blob(['x']) }) })
    const r = await collectInbox(files('a', 'b'), d)
    expect(r.stopped).toBe(true)
    expect(d.save).not.toHaveBeenCalled()
    expect(d.remove).not.toHaveBeenCalled()
  })

  it('never saves what it read for one account after the device switched to another while the file was parsed', async () => {
    let who = 'u1'
    const d = deps({ currentAccount: () => who, readFile: vi.fn(async () => { who = 'u2'; return { kind: 'records', records: [{ kind: 'session' }] } }) })
    const r = await collectInbox(files('a', 'b'), d)
    expect(d.save).not.toHaveBeenCalled()
    expect(d.readFile).toHaveBeenCalledTimes(1)
    expect(r).toMatchObject({ stopped: true, imported: 0, collected: [], unreadable: [] })
    expect(r.kept).toEqual(['a'])
    expect(d.flush).not.toHaveBeenCalled()
    expect(d.remove).not.toHaveBeenCalled()
  })

  it('stops when the run is no longer current while a file is read (Reset everything), and saves nothing', async () => {
    let who = 'u1'
    const d = deps({ currentAccount: () => who, readFile: vi.fn(async () => { who = null; return { kind: 'records', records: [{ kind: 'session' }] } }) })
    const r = await collectInbox(files('a', 'b'), d)
    expect(r.stopped).toBe(true)
    expect(d.save).not.toHaveBeenCalled()
    expect(d.flush).not.toHaveBeenCalled()
    expect(d.remove).not.toHaveBeenCalled()
  })
})

describe('collectInbox: a file with nothing usable in it', () => {
  it('stays on the server for the person to see and discard, like an unreadable one', async () => {
    const skip = new Set()
    const d = deps({ skip, save: vi.fn(() => ({ ok: true, n: 0, usable: 0 })) })
    const r = await collectInbox(files('a'), d)
    expect(r).toMatchObject({ imported: 0, collected: [], unreadable: ['a'], kept: [] })
    expect(skip.has('a')).toBe(true)
    expect(d.flush).not.toHaveBeenCalled()
    expect(d.remove).not.toHaveBeenCalled()
  })
  it('a real duplicate (usable, all already here) is collected and deleted', async () => {
    const d = deps({ save: vi.fn(() => ({ ok: true, n: 0, usable: 1 })) })
    const r = await collectInbox(files('a'), d)
    expect(r).toMatchObject({ imported: 0, collected: ['a'], unreadable: [] })
    expect(d.remove).toHaveBeenCalledWith('a')
  })
})

describe('inboxFile', () => {
  it('a file the readers know by its kind, with no name of its own to become a title', async () => {
    const f = inboxFile(new Blob(['<gpx>']), 'gpx')
    expect(f.name).toBe('.gpx')
    expect(f.size).toBe(5)
    expect(await f.text()).toBe('<gpx>')
    expect(inboxFile(new Blob([new Uint8Array([14])]), 'fit').name).toBe('.fit')
    expect(() => inboxFile(new Blob(['x']), 'csv')).toThrow()
  })
})

describe('needsCheck', () => {
  it('at most once per gap unless asked', () => {
    expect(needsCheck(0, 1_000_000)).toBe(true)
    expect(needsCheck(1_000_000, 1_000_000 + CHECK_GAP_MS - 1)).toBe(false)
    expect(needsCheck(1_000_000, 1_000_000 + CHECK_GAP_MS)).toBe(true)
    expect(needsCheck(1_000_000, 1_000_001, { force: true })).toBe(true)
  })
})
