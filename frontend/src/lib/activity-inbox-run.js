// The upload address (R14, ADR 0017), as the app runs it. lib/activity-inbox.js holds the rules;
// this file wires them to the server, the store and the toasts, and keeps one check at a time.
// The check starts from App.jsx (lib/use-activity-inbox.js: a little after start and when the
// app comes back to the screen) and from the sheet (components/ActivityInbox.jsx, Check now).
import { api, apiBlob } from './api.js'
import { t } from './i18n.js'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { readHealthFile, loadLocalVitals, saveLocalVitals } from './health-import.js'
import { importRecords } from './health-records.js'
import { collectInbox, inboxFile, needsCheck } from './activity-inbox.js'

const forAccount = uid => ({ 'X-OpenGym-Account': String(uid) })
const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) })

/** The address and the files waiting: { address, files, limits }. */
export const getInbox = () => api('/api/inbox')
/** Turns the address on, or gives it a new token (`renew`): the old one stops working. */
export const makeAddress = (renew = false) => post('/api/inbox/address', { renew: !!renew })
/** Turns the address off; the files already waiting stay until collected or discarded. */
export const stopAddress = () => post('/api/inbox/address/revoke')
/** Deletes one waiting file from the server. */
export const discardFile = (id, uid) => api('/api/inbox/files/' + id, { method: 'DELETE', ...(uid ? { headers: forAccount(uid) } : {}) })

// What the screens show: the files still waiting after the last look, which of them this device
// cannot read, whether a look is running. Kept per account; another account starts afresh.
let status = { account: null, files: null, unreadable: [], busy: false, error: null, last: 0 }
const subs = new Set()
const emit = patch => { status = { ...status, ...patch }; for (const f of subs) { try { f() } catch { /* a screen gone */ } } }
export const inboxStatus = () => status
export const onInboxStatus = fn => { subs.add(fn); return () => subs.delete(fn) }

const skip = new Set()     // ids this device could not read: not downloaded again
const told = new Set()     // unreadable ids already mentioned in a toast
let running = null

const userId = () => useStore.getState().user?.id ?? null
// Reset everything (store resetEverything) gives the profile a new `resetAt`, here or, through
// sync, from another device. A check that began before it must not save what it fetched into the
// fresh profile: it would put back runs the person just wiped (and the server's waiting files are
// cleared by the same reset, Settings.jsx clearMediaAfterReset). So a check is bound to the reset
// stamp it began under, and to the account; when either moves on, the check stops.
const resetMark = () => Number(useStore.getState().S?.resetAt) || 0

function saveRecords(records) {
  let res = null
  useStore.getState().update(s => { res = importRecords(s, records, { local: s.vitalsLocal === true ? loadLocalVitals() : null }) })
  if (!res) return { ok: false, n: 0 }
  if (res.local && !saveLocalVitals(res.local)) return { ok: false, n: 0 }
  const n = (res.activities || 0) + (res.workouts || 0) + (res.weights || 0) + (res.measurements || 0) + (res.vitals || 0)
  return { ok: true, n, usable: res.usable }
}

// Whether what this device holds has reached the server: only then may the files go.
async function flush() {
  const st = useStore.getState()
  await st.pushState()
  const after = useStore.getState()
  if (after.sync?.status !== 'ok') return false
  const owed = after.unsyncedChanges?.()
  return !owed || !owed.owed || (owed.count === 0 && !!owed.media)
}

/**
 * Looks at the inbox and collects what is waiting. At most once every few minutes unless `force`
 * (the person asked). Resolves the collectInbox result, or null when it did not look; never throws.
 */
export function checkInbox({ force = false, now = Date.now() } = {}) {
  if (running) return running
  const account = userId()
  if (!account) return Promise.resolve(null)
  if (status.account !== account) {
    skip.clear(); told.clear()
    emit({ account, files: null, unreadable: [], error: null, last: 0 })
  }
  if (!needsCheck(status.last, now, { force })) return Promise.resolve(null)
  const mark = resetMark()
  // The account this check belongs to while it is still current, else none.
  const current = () => (resetMark() === mark ? userId() : null)
  // Abandoned by a reset: what it knew of the waiting files is gone, the next look starts afresh.
  const dropped = () => { emit({ files: null, unreadable: [], last: 0 }); return null }
  running = (async () => {
    emit({ busy: true, error: null })
    try {
      const view = await getInbox()
      if (userId() !== account) return null
      if (current() !== account) return dropped()
      // Files that reached the server before the profile's last reset belong to what was wiped.
      // The reset asks the server to clear them, but that request can fail (offline, or the
      // server's config not loaded yet), and the reset may have been made on another device: so
      // every check deletes them instead of bringing them in. `received` is the server's clock,
      // `resetAt` the resetting device's; a file sent in the seconds of a skew is the cost.
      const all = Array.isArray(view?.files) ? view.files : []
      const stale = mark ? all.filter(f => Number(f.received) <= mark) : []
      for (const f of stale) { try { await discardFile(f.id, account) } catch { /* tried again next check */ } }
      if (userId() !== account) return null
      if (current() !== account) return dropped()
      const files = stale.length ? all.filter(f => !stale.includes(f)) : all
      const unit = useStore.getState().S?.unit === 'lb' ? 'lb' : 'kg'
      const res = await collectInbox(files, {
        account,
        currentAccount: current,
        fetchFile: f => apiBlob('/api/inbox/files/' + f.id, { expectSize: f.size, headers: forAccount(account) }),
        readFile: (blob, f) => readHealthFile(inboxFile(blob, f.kind), { unit }),
        save: saveRecords,
        flush,
        remove: id => discardFile(id, account),
        skip,
      })
      if (userId() !== account) return null
      if (current() !== account) return dropped()
      const gone = new Set(res.collected)
      emit({ files: files.filter(f => !gone.has(f.id)), unreadable: res.unreadable, last: Date.now() })
      const toast = useUI.getState().toast
      if (res.imported > 0) toast(t('New entries from your upload address: {0}', res.imported))
      const fresh = res.unreadable.filter(id => !told.has(id))
      if (fresh.length) {
        fresh.forEach(id => told.add(id))
        toast(t('A file sent to your upload address could not be read. Open Upload address to discard it.'))
      }
      return res
    } catch (e) {
      emit({ error: { status: e?.status ?? 0, code: e?.code || 'http' }, last: Date.now() })
      return null
    } finally {
      emit({ busy: false })
    }
  })().finally(() => { running = null })
  return running
}

/** Discards one waiting file (one this device cannot read, usually) and forgets it here. */
export async function discardWaiting(id) {
  const account = userId()
  await discardFile(id, account)
  skip.delete(id)
  emit({ files: (status.files || []).filter(f => f.id !== id), unreadable: status.unreadable.filter(x => x !== id) })
}

/** Test seam: forget everything this module keeps between checks. */
export function _resetInbox() {
  running = null
  skip.clear(); told.clear()
  status = { account: null, files: null, unreadable: [], busy: false, error: null, last: 0 }
}
