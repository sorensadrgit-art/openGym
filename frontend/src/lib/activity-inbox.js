// The upload address's device side (R14, ADR 0017). Another app (FitoTrack's auto-export) posts
// GPX, TCX or FIT files to the server, which only keeps them; a signed-in device collects them:
// reads each through the same readers as a file chosen by hand (lib/health-import.js), imports it
// with the same dedupe (lib/health-records.js), and deletes it from the server only once what it
// held is saved here and on the server. A file this device cannot read stays there until the
// person discards it. Pure: the network, the store and the toasts come in as functions.

export const INBOX_KINDS = ['gpx', 'tcx', 'fit']

/** Look at the inbox at most this often on its own (on start and when the app comes back). */
export const CHECK_GAP_MS = 2 * 60 * 1000

/** Whether this device collects uploads: a signed-in profile on a server that offers them, never the demo. */
export function inboxOn(config, user, demo = false) {
  return !!(config && config.activity_uploads && config.api_tokens && user && !demo)
}

/** Whether to look again: `last` when it last looked (ms), `force` when the person asked. */
export function needsCheck(last, now = Date.now(), { force = false } = {}) {
  return !!force || !(last > 0) || now - last >= CHECK_GAP_MS
}

/**
 * A downloaded file as the readers take it: named by its kind only (".gpx"), so the session keeps
 * the title the file itself gives it, not a name the server made up.
 */
export function inboxFile(blob, kind) {
  if (!INBOX_KINDS.includes(kind)) throw new Error('kind')
  const type = kind === 'fit' ? 'application/octet-stream' : 'application/xml'
  if (typeof File === 'function') return new File([blob], '.' + kind, { type })
  const b = new Blob([blob], { type })
  b.name = '.' + kind
  return b
}

/**
 * Collects the files waiting on the server, oldest first.
 * `files` the list the server gave ({ id, kind, size, received }); the rest are functions:
 * fetchFile(file) → Blob, readFile(blob, file) → what readHealthFile answers,
 * save(records, file) → { ok, n } (n entries new to this profile), flush() → whether the save
 * reached the server, remove(id). `account` the account the list belongs to and currentAccount()
 * the one signed in now: when they part, nothing more is read or saved. `skip` a Set of ids this
 * device already found unreadable, not fetched again.
 * Returns { imported, collected, unreadable, kept, stopped }: entries added, ids deleted from the
 * server, ids this device cannot read (left there), ids left for the next time.
 */
export async function collectInbox(files, { account, currentAccount, fetchFile, readFile, save, flush, remove, skip = new Set() } = {}) {
  const out = { imported: 0, collected: [], unreadable: [], kept: [], stopped: false }
  const done = []
  const same = () => !account || currentAccount?.() === account
  for (const f of Array.isArray(files) ? files : []) {
    if (!f || typeof f.id !== 'string') continue
    if (skip.has(f.id)) { out.unreadable.push(f.id); continue }
    if (!same()) { out.stopped = true; break }
    let blob
    try { blob = await fetchFile(f) } catch { out.kept.push(f.id); continue }
    if (!same()) { out.stopped = true; break }
    let read
    try { read = await readFile(blob, f) } catch { read = { error: 'unreadable' } }
    // Nothing to import (a GPX without a track) counts as unreadable too: deleted, it would be lost unseen.
    if (!read || read.error || read.kind !== 'records' || !Array.isArray(read.records) || !read.records.length) {
      skip.add(f.id)
      out.unreadable.push(f.id)
      continue
    }
    let res
    try { res = save(read.records, f) } catch { res = null }
    if (!res || !res.ok) { out.kept.push(f.id); continue }
    out.imported += res.n || 0
    done.push(f.id)
  }
  if (out.stopped) { out.kept.push(...done); return out }
  if (!done.length) return out
  let flushed = false
  try { flushed = !!(await flush()) } catch { flushed = false }
  if (!flushed || !same()) { out.kept.push(...done); out.stopped = !same(); return out }
  for (const id of done) {
    try { await remove(id); out.collected.push(id) } catch { out.kept.push(id) }
  }
  return out
}
