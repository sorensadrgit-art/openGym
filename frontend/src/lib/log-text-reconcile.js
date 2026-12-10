// Which parsed session is which across edits of one Log from text import, without the UI.
//
// Log from text reads several sessions from one pasted text, and the person may edit the
// text and submit again. Identity is state the workflow holds, not something to infer: the
// registry below remembers every session seen, each under an id that is never reused, and a
// freshly parsed session keeps an id only when its whole content (day, name, note and every
// item) is identical to exactly one seen session, unclaimed by any other parsed row. There
// is deliberately no other matching: not on the day alone, a shared exercise, the row, the
// item count, part of the content, or any nearness score. Anything not identical and
// unambiguous is a question for the person, reported with its reason, its session, and the
// saved workouts they may choose to replace. The module lists those candidates; it never
// picks one.
//
// A later run wires the tabs and the save path to this. The workflow threads the registry
// through: each submission reconciles against the registry the last one returned, records
// one decision per row (new, replace a saved workout, or skip), and marks rows saved or
// failed. Nothing here mutates what it is given; every function returns new values.
//
// A parsed session is what readLogText holds per session (lib/log-text.js): the day a dated
// heading names as `date`, the heading as `name`, the closing lines as `note`, and the
// items read from it. A reviewed session carries the same content with its resolved day as
// `iso` (lib/log-text-sessions.js); the two shapes match each other.

import { uid } from './format.js'

// A plain-data copy with object keys in order, so the same content keys the same however it
// was built. Arrays keep their order: reordered items are edited content, not the same
// session. Values the parser never holds (functions, dates) pass through as they are.
const sortedClone = v => {
  if (Array.isArray(v)) return v.map(sortedClone)
  if (v && typeof v === 'object' && (v.constructor === Object || v.constructor === undefined)) {
    const out = {}
    for (const k of Object.keys(v).sort()) {
      if (v[k] !== undefined) out[k] = sortedClone(v[k])
    }
    return out
  }
  return v
}

// The day a session logs on: `iso` on a reviewed session, `date` on a freshly parsed one.
const dayOf = s => (s.iso != null ? s.iso : s.date != null ? s.date : null)

// The content identity compares: day, name, note and every item, and nothing else.
const contentOf = s => ({ day: dayOf(s), name: s.name != null ? s.name : null, note: s.note != null ? s.note : null, items: s.items != null ? s.items : [] })
const contentKey = s => JSON.stringify(sortedClone(contentOf(s)))

const isRegistry = r => !!r && typeof r === 'object' && Array.isArray(r.entries) && typeof r.next === 'number'

/**
 * A registry holding no seen session yet. The workflow keeps the one each reconcile returns.
 *
 * `scope` makes this registry's ids its own. Every import mounts its own registry (sheets.jsx)
 * and the ids are used as workout ids, so a counter alone restarted at 1 for each import: a
 * later import of the same text met the earlier one's `log-1` as a workout already saved and
 * wrote nothing while reporting it as saved, and two devices could collide on sync. A registry
 * made by hand without a scope gets one the first time it is reconciled against.
 */
export function createRegistry() {
  return { entries: [], next: 1, scope: uid() }
}

/**
 * Whether two sessions hold the whole same content: day, name, note and every item. A
 * parsed session (`date`) and a reviewed one (`iso`) compare on the same day. Anything
 * shapeless holds no content, so it is never identical to anything, not even itself.
 */
export function sameSessionContent(a, b) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false
  if (!b || typeof b !== 'object' || Array.isArray(b)) return false
  return contentKey(a) === contentKey(b)
}

/**
 * Each parsed session held against the registry: { results, registry }.
 *
 * A row is `matched` only when its whole content is identical to exactly one seen session
 * and no other parsed row is identical to that same entry; then it keeps that entry's id.
 * A row identical to nothing is `unmatched`; a row identical to more than one seen session,
 * or to one another parsed row also matches, is `ambiguous`. Both carry a reason, and every
 * row carries its session and the candidate saved workouts (`opts.workouts`, in the order
 * given, unfiltered), so the person can decide. Nothing is chosen for them.
 *
 * The returned registry is the next one to reconcile against: the given entries plus one
 * fresh entry per newly seen session, each under an id no other session will ever take, in
 * this registry or in any other. A missing row gets no id and no entry. An absent registry
 * reads as an empty one.
 */
export function reconcileSessions(registry, sessions, opts = {}) {
  if (!Array.isArray(sessions)) throw new Error('Sessions must be a list')
  const base = registry == null ? createRegistry() : registry
  if (!isRegistry(base)) throw new Error('Registry is not a reconcile registry')
  const scope = typeof base.scope === 'string' && base.scope ? base.scope : uid()
  const workouts = Array.isArray(opts && opts.workouts) ? opts.workouts : []
  const keys = base.entries.map(e => JSON.stringify(sortedClone({ day: e.day, name: e.name, note: e.note, items: e.items })))
  const rowKeys = sessions.map(s => (s && typeof s === 'object' && !Array.isArray(s) ? contentKey(s) : null))
  // How many parsed rows each seen session is identical to; a shared entry matches nobody.
  const claims = new Map()
  for (const k of rowKeys) {
    if (k == null) continue
    keys.forEach((ek, i) => {
      if (ek === k) claims.set(i, (claims.get(i) || 0) + 1)
    })
  }
  let next = base.next
  const entries = base.entries.map(e => ({ ...e, items: sortedClone(e.items) }))
  const results = sessions.map((s, index) => {
    const candidates = [...workouts]
    if (rowKeys[index] == null) return { index, key: 'row-' + index, status: 'unmatched', id: null, session: s, candidates, reason: 'session is missing' }
    const hits = []
    keys.forEach((ek, i) => {
      if (ek === rowKeys[index]) hits.push(i)
    })
    if (hits.length === 1 && claims.get(hits[0]) === 1) {
      const id = base.entries[hits[0]].id
      return { index, key: id, status: 'matched', id, session: s, candidates, reason: null }
    }
    if (hits.length > 1) return { index, key: 'row-' + index, status: 'ambiguous', id: null, session: s, candidates, reason: 'identical to more than one seen session' }
    if (hits.length === 1) return { index, key: 'row-' + index, status: 'ambiguous', id: null, session: s, candidates, reason: 'another parsed session matches the same seen session' }
    // Newly seen: a snapshot under a fresh id, so later edits to the parsed row move nothing.
    const id = 'log-' + scope + '-' + (next++)
    entries.push({ id, ...sortedClone(contentOf(s)) })
    return { index, key: id, status: 'unmatched', id, session: s, candidates, reason: 'no identical session seen before' }
  })
  return { results, registry: { entries, next, scope } }
}

/**
 * The decisions so far with one more: { [key]: { action } } where the action is `new`,
 * `replace` (with the saved workout's id as `replaceId`), or `skip`. The key is the row's
 * `key`. A later decision for the same row wins. An absent map reads as an empty one.
 * Refuses anything but those three.
 */
export function recordDecision(decisions, key, decision) {
  if (typeof key !== 'string' || !key) throw new Error('Decision needs a session key')
  const known = decisions || {}
  if (typeof known !== 'object' || Array.isArray(known)) throw new Error('Decisions must be a map')
  const action = decision && decision.action
  if (action !== 'new' && action !== 'replace' && action !== 'skip') throw new Error('Decision must be new, replace or skip')
  if (action === 'replace' && (typeof decision.replaceId !== 'string' || !decision.replaceId)) throw new Error('A replace decision needs a workout id')
  return { ...known, [key]: action === 'replace' ? { action, replaceId: decision.replaceId } : { action } }
}

/** The outcomes so far with one row saved under its workout id. An absent map reads as an empty one. */
export function markSaved(outcomes, key, workoutId) {
  const known = outcomes || {}
  if (typeof known !== 'object' || Array.isArray(known)) throw new Error('Outcomes must be a map')
  if (typeof key !== 'string' || !key) throw new Error('An outcome needs a session key')
  if (typeof workoutId !== 'string' || !workoutId) throw new Error('A saved outcome needs a workout id')
  return { ...known, [key]: { status: 'saved', id: workoutId } }
}

/** The outcomes so far with one row failed, with its reason. An absent map reads as an empty one. */
export function markFailed(outcomes, key, reason) {
  const known = outcomes || {}
  if (typeof known !== 'object' || Array.isArray(known)) throw new Error('Outcomes must be a map')
  if (typeof key !== 'string' || !key) throw new Error('An outcome needs a session key')
  if (typeof reason !== 'string' || !reason) throw new Error('A failed outcome needs a reason')
  return { ...known, [key]: { status: 'failed', reason } }
}

/**
 * Whether submitting these reconciled rows with these decisions would write any workout
 * twice: two rows landing on the same id, whether as new workouts under one id or as
 * replaces of one saved workout. A skipped row writes nothing, so it never collides, and a
 * row with no id and no replace target writes nothing either. Absent decisions read as new.
 */
export function wouldWriteTwice(results, decisions) {
  if (!Array.isArray(results)) throw new Error('Rows must be a list')
  const seen = new Set()
  for (const row of results) {
    if (!row || typeof row !== 'object') continue
    const decision = decisions ? decisions[row.key] : undefined
    if (decision && decision.action === 'skip') continue
    const target = decision && decision.action === 'replace' ? decision.replaceId : row.id
    if (target == null) continue
    if (seen.has(target)) return true
    seen.add(target)
  }
  return false
}
