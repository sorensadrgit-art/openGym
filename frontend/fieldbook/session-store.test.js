import { describe, expect, it, vi } from 'vitest'
import { sampleSession } from './session-fixture.js'
import { createFieldbookStore, selectTraining } from './session-store.js'

const storageKey = 'ironvane:fieldbook:v1:main'
const sessionId = 'fb-session-1'

function harness() {
  const entries = new Map([['gym_state_v1', 'untouched']])
  const storage = {
    getItem: vi.fn(key => entries.get(key) ?? null),
    setItem: vi.fn((key, value) => entries.set(key, value)),
  }
  const makeId = vi.fn(() => sessionId)
  const open = () => createFieldbookStore({
    storage,
    makeId,
    now: () => new Date('2026-09-02T12:00:00Z'),
  })
  return { open, makeId, storage, entries }
}

const log = (revision, slotId, w = '20', r = '8', id = sessionId) =>
  ({ revision, sessionId: id, slotId, w, r })

describe('the synthetic training ledger', () => {
  it('starts once and commits only a valid log for the current session, slot and revision', () => {
    const { open, makeId, storage, entries } = harness()
    const store = open()
    expect(store.getState()).toMatchObject({ revision: 0, active: null, undo: null })
    expect(storage.getItem.mock.calls).toEqual([[storageKey]])
    expect(storage.setItem).not.toHaveBeenCalled()

    store.getState().start(0)
    store.getState().start(0)
    store.getState().start(1)
    expect(makeId).toHaveBeenCalledTimes(1)
    const started = store.getState()
    expect(started).toMatchObject({
      revision: 1,
      active: {
        id: sessionId,
        date: '2026-09-02',
        slots: [
          { id: 'set-1', w: 20, r: 8, logged: false },
          { id: 'set-2', w: 20, r: 8, logged: false },
        ],
      },
      undo: null,
    })
    expect(storage.setItem).toHaveBeenCalledTimes(1)

    for (const intent of [
      log(0, 'set-1'),
      log(1, 'missing'),
      log(1, 'set-1', '20', '8', 'fb-other-session'),
      log(1, 'set-1', ''),
      log(1, 'set-1', 'Infinity'),
      log(1, 'set-1', '-1'),
      log(1, 'set-1', '20', '0'),
      log(1, 'set-1', '20', '8.5'),
    ]) started.log(intent)
    expect(store.getState()).toBe(started)
    expect(storage.setItem).toHaveBeenCalledTimes(1)

    started.log(log(1, 'set-1'))
    started.log(log(1, 'set-1'))
    store.getState().log(log(2, 'set-1'))
    expect(store.getState().revision).toBe(2)
    expect(selectTraining(store.getState())).toMatchObject({
      logged: 1, total: 2, volume: 160, nextSlotId: 'set-2',
    })
    expect(storage.setItem.mock.calls.map(([key]) => key)).toEqual([storageKey, storageKey])
    expect(JSON.parse(entries.get(storageKey))).toMatchObject({
      version: 1, scenario: 'main', revision: 2, active: { id: sessionId },
    })
    expect(entries.get('gym_state_v1')).toBe('untouched')
  })

  it('resumes the log and Undo token without writing, then restores the previous set once', () => {
    const { open, storage } = harness()
    let store = open()
    store.getState().start(0)
    store.getState().log(log(1, 'set-1', '25', '9'))
    expect(storage.setItem).toHaveBeenCalledTimes(2)

    store = open()
    const resumed = store.getState()
    expect(resumed).toMatchObject({
      revision: 2,
      active: {
        id: sessionId,
        slots: [
          { id: 'set-1', w: 25, r: 9, logged: true },
          { id: 'set-2', w: 20, r: 8, logged: false },
        ],
      },
      undo: { sessionId, slotId: 'set-1', logRevision: 2 },
    })
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    resumed.undoLast({ sessionId: 'fb-other-session', revision: 2 })
    resumed.undoLast({ sessionId, revision: 1 })
    expect(store.getState()).toBe(resumed)
    resumed.undoLast({ sessionId, revision: 2 })
    resumed.undoLast({ sessionId, revision: 2 })
    expect(storage.setItem).toHaveBeenCalledTimes(3)

    store = open()
    expect(store.getState()).toMatchObject({ revision: 3, undo: null })
    expect(store.getState().active.slots[0]).toEqual({ id: 'set-1', w: 20, r: 8, logged: false })
    expect(selectTraining(store.getState())).toMatchObject({
      logged: 0, total: 2, volume: 0, nextSlotId: 'set-1',
    })
    store.getState().log(log(1, 'set-1'))
    expect(storage.setItem).toHaveBeenCalledTimes(3)

    store.getState().log(log(3, 'set-1'))
    store.getState().log(log(4, 'set-2'))
    store.getState().undoLast({ sessionId, revision: 5 })
    expect(store.getState()).toMatchObject({ revision: 6, undo: null })
    expect(selectTraining(store.getState())).toMatchObject({
      logged: 1, total: 2, volume: 160, nextSlotId: 'set-2',
    })
    expect(storage.setItem).toHaveBeenCalledTimes(6)
  })

  it.each(['{broken', '{"version":2,"scenario":"main","revision":0,"active":null,"undo":null}'])(
    'leaves corrupt or unsupported storage untouched (%s)',
    text => {
      const { open, storage, entries } = harness()
      entries.set(storageKey, text)
      const store = open()
      expect(store.getState()).toMatchObject({ active: null, storageMode: 'memory-only' })
      store.getState().start(0)
      store.getState().log(log(1, 'set-1'))
      expect(store.getState()).toMatchObject({ revision: 2, storageMode: 'memory-only' })
      expect(storage.setItem).not.toHaveBeenCalled()
      expect(entries.get(storageKey)).toBe(text)
    },
  )

  it('refuses a persisted Undo token with the wrong session ID', () => {
    const { open, storage, entries } = harness()
    const first = open()
    first.getState().start(0)
    first.getState().log(log(1, 'set-1'))
    const invalid = JSON.parse(entries.get(storageKey))
    invalid.undo.sessionId = 'fb-other-session'
    entries.set(storageKey, JSON.stringify(invalid))
    storage.setItem.mockClear()

    expect(open().getState()).toMatchObject({ revision: 0, active: null, storageMode: 'memory-only' })
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(JSON.parse(entries.get(storageKey))).toEqual(invalid)
  })

  it.each([
    ['a stale pending set prescription', 'set-2'],
    ['a stale Undo prescription', 'set-1'],
  ])('leaves bytes alone for %s even when slot IDs match', (_name, changedSlot) => {
    const { open, storage, entries } = harness()
    const started = open()
    started.getState().start(0)
    started.getState().log(log(1, 'set-1', '25', '9'))
    const old = entries.get(storageKey)
    storage.setItem.mockClear()

    const fixture = {
      ...sampleSession,
      slots: sampleSession.slots.map(slot => slot.id === changedSlot ? { ...slot, r: 12 } : slot),
    }
    const latest = createFieldbookStore({ fixture, storage })
    expect(latest.getState()).toMatchObject({ revision: 0, active: null, undo: null, storageMode: 'memory-only' })
    expect(entries.get(storageKey)).toBe(old)
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('keeps a refused write in memory without retrying, and reloads the last good snapshot', () => {
    const { open, storage, entries } = harness()
    const store = open()
    store.getState().start(0)
    const lastGood = entries.get(storageKey)
    storage.setItem.mockImplementationOnce(() => { throw new Error('Quota exceeded') })
    store.getState().log(log(1, 'set-1', '24', '9'))
    store.getState().log(log(2, 'set-2'))

    expect(selectTraining(store.getState()).logged).toBe(2)
    expect(store.getState()).toMatchObject({ revision: 3, storageMode: 'memory-only' })
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    expect(entries.get(storageKey)).toBe(lastGood)
    expect(open().getState()).toMatchObject({ revision: 1, storageMode: 'available', undo: null })
    expect(storage.setItem).toHaveBeenCalledTimes(2)
  })

  it('falls back to memory if access to session storage itself throws', () => {
    const store = createFieldbookStore({ storage: () => { throw new Error('Access denied') } })
    store.getState().start(0)
    expect(store.getState()).toMatchObject({ revision: 1, storageMode: 'memory-only' })
  })

  it('reads and writes only the selected scenario key', () => {
    const { open, storage, entries } = harness()
    open().getState().start(0)
    const main = entries.get(storageKey)
    storage.getItem.mockClear()
    storage.setItem.mockClear()
    const reconciled = createFieldbookStore({ scenario: 'reconcile-a2', storage })
    expect(reconciled.getState().active).toBeNull()
    reconciled.getState().start(0)
    expect(storage.getItem.mock.calls).toEqual([['ironvane:fieldbook:v1:reconcile-a2']])
    expect(storage.setItem.mock.calls.map(([key]) => key)).toEqual(['ironvane:fieldbook:v1:reconcile-a2'])
    expect(entries.get(storageKey)).toBe(main)
    expect(entries.get('gym_state_v1')).toBe('untouched')
  })
})
