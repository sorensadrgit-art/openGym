import { createStore } from 'zustand/vanilla'
import { createPreviewStorage } from './preview-storage.js'
import { sampleSession } from './session-fixture.js'

const isLoad = value => Number.isFinite(value) && value >= 0
const isReps = value => Number.isInteger(value) && value > 0
const isId = value => typeof value === 'string' && value.trim() !== ''
const isDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}
const inputNumber = value => typeof value === 'number' || (typeof value === 'string' && value.trim())
  ? Number(value)
  : NaN
const matchesPrescription = (values, slot) => values.w === slot.w && values.r === slot.r

function decodeSnapshot(data, seed, fixture) {
  if (data?.version !== seed.version || data.scenario !== seed.scenario
    || !Number.isSafeInteger(data.revision) || data.revision < 0) return null
  const { active, undo, revision } = data
  if (revision === 0) return active === null && undo === null ? seed : null
  if (!active || !isId(active.id) || !isDate(active.date) || active.planId !== fixture.id
    || !Array.isArray(active.slots) || active.slots.length !== fixture.slots.length) return null
  const slots = []
  for (const [i, slot] of active.slots.entries()) {
    const prescribed = fixture.slots[i]
    if (!slot || slot.id !== prescribed.id || !isLoad(slot.w) || !isReps(slot.r)
      || typeof slot.logged !== 'boolean' || (!slot.logged && !matchesPrescription(slot, prescribed))) return null
    slots.push({ id: slot.id, w: slot.w, r: slot.r, logged: slot.logged })
  }
  if (revision === 1 && (undo !== null || slots.some(slot => slot.logged))) return null
  let restoredUndo = null
  if (undo !== null) {
    if (!undo || undo.sessionId !== active.id || undo.logRevision !== revision
      || !slots.some(slot => slot.id === undo.slotId && slot.logged)
      || !isLoad(undo.before?.w) || !isReps(undo.before?.r)
      || !matchesPrescription(undo.before, fixture.slots.find(slot => slot.id === undo.slotId))) return null
    restoredUndo = {
      sessionId: undo.sessionId, slotId: undo.slotId, logRevision: undo.logRevision,
      before: { w: undo.before.w, r: undo.before.r },
    }
  }
  return {
    ...seed, revision, undo: restoredUndo,
    active: { id: active.id, date: active.date, planId: active.planId, slots },
  }
}

export function selectTraining({ active }) {
  const slots = active?.slots ?? []
  const logged = slots.filter(slot => slot.logged)
  return {
    logged: logged.length,
    total: slots.length,
    volume: logged.reduce((total, slot) => total + slot.w * slot.r, 0),
    nextSlotId: slots.find(slot => !slot.logged)?.id ?? null,
  }
}

export function createFieldbookStore({
  scenario = 'main',
  fixture = sampleSession,
  storage = () => globalThis.sessionStorage,
  now = () => new Date(`${fixture.date}T12:00:00Z`),
  makeId = () => `${fixture.id}-session`,
} = {}) {
  const seed = {
    version: 1, scenario: scenario === 'reconcile-a2' ? scenario : 'main',
    revision: 0, active: null, undo: null,
  }
  const persistence = createPreviewStorage(seed.scenario, storage)
  const { snapshot, storageMode } = persistence.read(data => decodeSnapshot(data, seed, fixture), seed)

  return createStore((set, get) => {
    const commit = (current, active, undo) => {
      const next = { ...seed, revision: current.revision + 1, active, undo }
      set({ ...next, storageMode: persistence.write(next) })
    }

    return {
      ...snapshot,
      storageMode,
      start(revision) {
        const current = get()
        if (current.active || revision !== current.revision) return
        const active = {
          id: makeId(),
          date: now().toISOString().slice(0, 10),
          planId: fixture.id,
          slots: fixture.slots.map(slot => ({ ...slot })),
        }
        commit(current, active, null)
      },
      log({ sessionId, slotId, revision, w, r }) {
        const current = get()
        const active = current.active
        if (!active || active.id !== sessionId || current.revision !== revision) return
        const slot = active.slots.find(item => item.id === slotId)
        const load = inputNumber(w)
        const reps = inputNumber(r)
        if (!slot || slot.logged || !isLoad(load) || !isReps(reps)) return
        const slots = active.slots.map(item => item === slot ? { ...slot, w: load, r: reps, logged: true } : item)
        commit(current, { ...active, slots }, {
          sessionId, slotId, logRevision: current.revision + 1, before: { w: slot.w, r: slot.r },
        })
      },
      undoLast({ sessionId, revision }) {
        const current = get()
        const { active, undo } = current
        if (!active || active.id !== sessionId || undo?.sessionId !== sessionId
          || revision !== current.revision || undo.logRevision !== revision) return
        const slot = active.slots.find(item => item.id === undo.slotId)
        if (!slot?.logged) return
        const slots = active.slots.map(item => item === slot ? { ...slot, ...undo.before, logged: false } : item)
        commit(current, { ...active, slots }, null)
      },
    }
  })
}
