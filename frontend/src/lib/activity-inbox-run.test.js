// The upload address's check as the app runs it: the store and the server are stand-ins here,
// the readers and the import are the real ones (a GPX the server kept comes into the profile once).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const server = { files: [], blobs: {}, deleted: [], fail: null, onList: null, onBlob: null }
const hooks = { onRead: null }
vi.mock('./api.js', () => ({
  api: vi.fn(async (path, opts = {}) => {
    if (server.fail) throw server.fail
    if (path === '/api/inbox') { const files = server.files.slice(); server.onList?.(); return { address: null, files, limits: { maxMB: 5, maxFiles: 50, days: 30 } } }
    const m = /^\/api\/inbox\/files\/(\w+)$/.exec(path)
    if (m && opts.method === 'DELETE') { server.deleted.push({ id: m[1], headers: opts.headers }); server.files = server.files.filter(f => f.id !== m[1]); return { ok: true, removed: true } }
    throw Object.assign(new Error('no route ' + path), { status: 404 })
  }),
  apiBlob: vi.fn(async (path, opts) => {
    const id = path.split('/').pop()
    server.lastBlobHeaders = opts?.headers
    server.onBlob?.()
    return new Blob([server.blobs[id]])
  }),
}))

const store = { S: { unit: 'kg', bodyweight: [], measurements: [], activities: [], workouts: [] }, user: { id: 'u1' }, sync: { status: 'ok' }, pushes: 0, pushOk: true }
vi.mock('../store/useStore.js', () => ({
  useStore: {
    getState: () => ({
      S: store.S,
      user: store.user,
      sync: store.sync,
      update: fn => { fn(store.S) },
      pushState: async () => { store.pushes++; store.sync = { status: store.pushOk ? 'ok' : 'offline' } },
      unsyncedChanges: () => ({ owed: !store.pushOk, count: store.pushOk ? 0 : 1 }),
    }),
  },
}))
const toasts = []
// The real readers, with a seam to act while a file is being read.
vi.mock('./health-import.js', async () => {
  const real = await vi.importActual('./health-import.js')
  return { ...real, readHealthFile: async (...a) => { const r = await real.readHealthFile(...a); hooks.onRead?.(); return r } }
})
vi.mock('../store/useUI.js', () => ({ useUI: { getState: () => ({ toast: m => toasts.push(m) }) } }))

const { checkInbox, inboxStatus, discardWaiting, _resetInbox } = await import('./activity-inbox-run.js')

const gpx = (start, name = 'Morning run') => `<?xml version="1.0"?><gpx version="1.1" creator="FitoTrack"><trk><name>${name}</name><type>running</type><trkseg>
<trkpt lat="47.0" lon="8.0"><time>${start}</time></trkpt>
<trkpt lat="47.001" lon="8.0"><time>${new Date(Date.parse(start) + 300000).toISOString()}</time></trkpt>
<trkpt lat="47.002" lon="8.0"><time>${new Date(Date.parse(start) + 600000).toISOString()}</time></trkpt>
</trkseg></trk></gpx>`

const id = c => c.repeat(64)

beforeEach(() => {
  _resetInbox()
  Object.assign(server, { files: [], blobs: {}, deleted: [], fail: null, onList: null, onBlob: null })
  hooks.onRead = null
  store.S = { unit: 'kg', bodyweight: [], measurements: [], workouts: [] }
  store.user = { id: 'u1' }
  store.sync = { status: 'ok' }
  store.pushes = 0
  store.pushOk = true
  toasts.length = 0
})

describe('checkInbox', () => {
  it('imports a waiting run, saves it to the server, then deletes it there', async () => {
    server.files = [{ id: id('a'), kind: 'gpx', size: 400, received: 1 }]
    server.blobs[id('a')] = gpx('2026-12-01T07:00:00Z')
    const r = await checkInbox({ force: true })
    expect(r.collected).toEqual([id('a')])
    expect(Object.keys(store.S.activities)).toHaveLength(1)
    expect(store.pushes).toBe(1)
    expect(server.deleted.map(d => d.id)).toEqual([id('a')])
    expect(server.deleted[0].headers).toEqual({ 'X-OpenGym-Account': 'u1' })
    expect(server.lastBlobHeaders).toEqual({ 'X-OpenGym-Account': 'u1' })
    expect(inboxStatus().files).toEqual([])
    expect(toasts).toHaveLength(1)
  })

  it('the same run sent again is not imported twice', async () => {
    server.files = [{ id: id('a'), kind: 'gpx', size: 400, received: 1 }]
    server.blobs[id('a')] = gpx('2026-12-01T07:00:00Z')
    await checkInbox({ force: true })
    server.files = [{ id: id('b'), kind: 'gpx', size: 400, received: 2 }]
    server.blobs[id('b')] = gpx('2026-12-01T07:00:00Z', 'Same run, sent again')
    const r = await checkInbox({ force: true })
    expect(r.imported).toBe(0)
    expect(r.collected).toEqual([id('b')])
    expect(Object.keys(store.S.activities)).toHaveLength(1)
  })

  it('keeps every file on the server while the save has not reached it', async () => {
    store.pushOk = false
    server.files = [{ id: id('a'), kind: 'gpx', size: 400, received: 1 }]
    server.blobs[id('a')] = gpx('2026-12-01T07:00:00Z')
    const r = await checkInbox({ force: true })
    expect(r.kept).toEqual([id('a')])
    expect(server.deleted).toEqual([])
    expect(inboxStatus().files).toHaveLength(1)
  })

  it('a file it cannot read stays, is shown, and is said once; Discard removes it', async () => {
    server.files = [{ id: id('c'), kind: 'gpx', size: 10, received: 1 }]
    server.blobs[id('c')] = '<gpx></gpx>'
    await checkInbox({ force: true })
    expect(inboxStatus().unreadable).toEqual([id('c')])
    expect(server.deleted).toEqual([])
    await checkInbox({ force: true })
    expect(toasts).toHaveLength(1)
    await discardWaiting(id('c'))
    expect(server.deleted.map(d => d.id)).toEqual([id('c')])
    expect(inboxStatus().unreadable).toEqual([])
    expect(inboxStatus().files).toEqual([])
  })

  it('a track too short to keep (20 s) is not deleted unseen: it waits for the person, as an unreadable file does', async () => {
    const t0 = '2026-12-01T07:00:00Z'
    server.files = [{ id: id('d'), kind: 'gpx', size: 300, received: 1 }]
    server.blobs[id('d')] = `<?xml version="1.0"?><gpx version="1.1" creator="FitoTrack"><trk><name>Oops</name><type>running</type><trkseg>
<trkpt lat="47.0" lon="8.0"><time>${t0}</time></trkpt><trkpt lat="47.0001" lon="8.0"><time>${new Date(Date.parse(t0) + 20000).toISOString()}</time></trkpt>
</trkseg></trk></gpx>`
    const r = await checkInbox({ force: true })
    expect(r.unreadable).toEqual([id('d')])
    expect(server.deleted).toEqual([])
    expect(Object.keys(store.S.activities || {})).toHaveLength(0)
    expect(inboxStatus().unreadable).toEqual([id('d')])
    expect(toasts).toEqual(['A file sent to your upload address could not be read. Open Upload address to discard it.'])
  })

  it('looks at most once every few minutes unless asked, and never without a signed-in account', async () => {
    expect(await checkInbox({ now: 1_000_000 })).not.toBeNull()
    expect(await checkInbox({ now: 1_000_000 + 1000 })).toBeNull()
    expect(await checkInbox({ force: true })).not.toBeNull()
    store.user = null
    expect(await checkInbox({ force: true })).toBeNull()
  })

  it('a server that refuses is noted, not thrown', async () => {
    server.fail = Object.assign(new Error('gone'), { status: 404, code: 'http' })
    expect(await checkInbox({ force: true })).toBeNull()
    expect(inboxStatus().error).toEqual({ status: 404, code: 'http' })
    expect(inboxStatus().busy).toBe(false)
  })
})

describe('Reset everything while a check is running (R14)', () => {
  // What the store's resetEverything does to this copy: a fresh profile with a new reset stamp.
  const reset = () => { store.S = { unit: 'kg', bodyweight: [], measurements: [], workouts: [], resetAt: Date.now() } }
  const waiting = () => {
    // Sent after any reset in these tests (a file older than the reset is deleted, see below).
    const later = Date.now() + 60000
    server.files = [{ id: id('a'), kind: 'gpx', size: 400, received: later }, { id: id('b'), kind: 'gpx', size: 400, received: later + 1 }]
    server.blobs[id('a')] = gpx('2026-12-01T07:00:00Z')
    server.blobs[id('b')] = gpx('2026-12-02T07:00:00Z', 'Evening run')
  }
  const nothingCameBack = r => {
    expect(r).toBeNull()
    expect(Object.keys(store.S.activities || {})).toHaveLength(0)
    expect(server.deleted).toEqual([])
    expect(toasts).toEqual([])
  }

  it('a reset while the list is fetched: nothing is downloaded or saved', async () => {
    waiting()
    server.onList = reset
    nothingCameBack(await checkInbox({ force: true }))
  })

  it('a reset while a file downloads: what it fetched is not saved afterwards', async () => {
    waiting()
    server.onBlob = reset
    nothingCameBack(await checkInbox({ force: true }))
  })

  it('a reset while a file is read: not saved either, nor the files after it', async () => {
    waiting()
    hooks.onRead = reset
    nothingCameBack(await checkInbox({ force: true }))
  })

  it('a reset after the run took a file in: the next files stay out', async () => {
    waiting()
    let n = 0
    server.onBlob = () => { if (++n === 2) reset() }
    expect(await checkInbox({ force: true })).toBeNull()
    expect(Object.keys(store.S.activities || {})).toHaveLength(0)
    expect(server.deleted).toEqual([])
  })

  it('files that reached the server before the last reset are deleted, not brought in (the reset could not clear them)', async () => {
    store.S.resetAt = 5000
    server.files = [{ id: id('a'), kind: 'gpx', size: 400, received: 4000 }, { id: id('b'), kind: 'gpx', size: 400, received: 6000 }]
    server.blobs[id('a')] = gpx('2026-12-01T07:00:00Z')
    server.blobs[id('b')] = gpx('2026-12-02T07:00:00Z')
    const r = await checkInbox({ force: true })
    expect(r.collected).toEqual([id('b')])
    expect(Object.keys(store.S.activities)).toHaveLength(1)
    expect(server.deleted.map(d => d.id).sort()).toEqual([id('a'), id('b')])
    expect(server.deleted.find(d => d.id === id('a')).headers).toEqual({ 'X-OpenGym-Account': 'u1' })
    expect(inboxStatus().files).toEqual([])
  })

  it('the next check after the reset looks again and works as usual', async () => {
    waiting()
    server.onBlob = reset
    await checkInbox({ force: true })
    server.onBlob = null
    expect(inboxStatus().busy).toBe(false)
    const r = await checkInbox()
    expect(r.collected).toHaveLength(2)
    expect(Object.keys(store.S.activities)).toHaveLength(2)
  })
})
