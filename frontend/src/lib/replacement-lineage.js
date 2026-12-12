// Replacement lineage: which workout replaced which, and what a merge does about it.
//
// Two defects live here (docs/next/DEFECT-CROSS-TAB-REPLACEMENT.md):
//
//   A-1  Two devices each re-log the same day and each choose "Replace". Nothing says the two
//        new sessions are rivals, so the merge keeps both: one training day, two records, the
//        volume counted twice.
//   A-2  A device that had been away edits the ORIGINAL record after the replacement was filed.
//        The removal model keeps any record edited after its removal, so the original comes
//        back and the history holds the old session and its replacement.
//
// The fix is a durable record of the replacement itself, and a merge step that reads it.
//
// ---- The representation -----------------------------------------------------------------------
//
// One map, `S.replaceLineage`, keyed by the REPLACEMENT:
//
//     S.replaceLineage = { "<replacementKey>": { replaces: "<replacedKey>", at: <stamp> } }
//
// Each entry names ONE immediate predecessor: the replacement's own key, the key it replaced,
// and when the replacement was filed. The map is the marker; there is no second lineage field
// on the workout record, so nothing is written twice and no record needs migrating.
//
// The map is durable where the workout record is not. A replacement of a replacement drops the
// middle record from the workout list (it is replaced, not deleted), and a field on that record
// would go with it. The map keeps the edge, so the chain A -> B -> C still says that C descends
// from A even though B is no longer in the list. Transitive resolution therefore walks the
// map, not the workout list.
//
// The key of a workout is the one the sync already uses: its id, or its day and start when it
// has none (a record from before ids existed). A replacement of such a record is named the
// same way, so an old record can be superseded too.
//
// ---- The conflict record --------------------------------------------------------------------
//
// When two versions of one original disagree, the merge keeps BOTH in `S.replaceConflicts`,
// each whole, so nothing is silently lost:
//
//     S.replaceConflicts = {
//       "<replacedKey>": {
//         target: "<replacedKey>",
//         at: <stamp>,
//         winner: "<key>",            // the version the rules pick, before the person chooses
//         kept: "<key>" | null,       // what the person chose; null while unresolved
//         resolvedAt: <stamp> | null,
//         versions: [ { key, at, workout } ],
//       },
//     }
//
// One record per original, so a second device that knows nothing of the conflict cannot erase
// it (the merge unions the records) and a resolved conflict cannot come back because a stale
// device re-asserts the old version (the resolution is kept: `kept` and `resolvedAt`).
//
// ---- What this module does not do --------------------------------------------------------------
//
// It never evicts. The retention limits below are measured and reported, and the person is
// told when the map is over them; the eviction itself is a later, separately approved step.
// See docs/next/REPLACEMENT-LINEAGE-RETENTION.md.

const clone = o => JSON.parse(JSON.stringify(o))
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])

// ---- The limits -------------------------------------------------------------------------------
//
// The conflict map is the only unbounded thing this feature adds, and it holds whole workouts,
// so its size is measured in bytes and not in records alone. The sync body is capped at 5 MiB
// on the client (store/useStore.js MAX_SYNC_BODY) and on the server, and the profile itself has
// to fit in it too; a conflict map may therefore take at most a fifth of the budget before it
// is a problem. Nothing is evicted at the limit in this phase: the person is told the map is
// over its limit, and every version stays recoverable. The order a later eviction would use is
// written down in docs/next/REPLACEMENT-LINEAGE-RETENTION.md.
export const REPLACEMENT_CONFLICT_MAX = 200
export const REPLACEMENT_CONFLICT_MAX_BYTES = 1024 * 1024

// How much room a chain walk may take. A document nobody controls can hold a cycle, and a walk
// that never ends is worse than a walk that stops: the bound is far above any real chain.
const MAX_CHAIN_DEPTH = 64

/** The key a workout is known by: its id, or its day and start when it has none. */
export function workoutKeyOf(w) {
  if (!isMap(w)) return null
  if (w.id != null) return String(w.id)
  if (w.d == null && w.start == null) return null
  return `${w.d ?? ''}|${w.start ?? ''}`
}

/** When a workout was last changed: its own stamp, or its end, or its start. */
export const workoutTimeOf = w => Number(w?._ts) || Number(w?.end) || Number(w?.start) || 0

// ---- What counts as the same session (Q1) ------------------------------------------------------
//
// Two versions of one original are compared on what was TRAINED, not on how they are stored:
// the exercises and their sets, the loads, reps and measurements, the note, the media, the
// timing, and the other fields the person wrote. Identity (the id), sync stamps (_ts, _f, _u)
// and the derived values (vol, prs, routineIds) are left out: two claimants of one original
// always differ in the id and the stamp, and a comparison that included the derived values
// would call every replacement a conflict.
//
// The order of the exercises and of the sets is kept: which exercise came first, and how many
// sets of it, is what the person did. Two copies of one session that list the same exercises in
// a different order are different sessions, and are treated as such.
const SET_NUMBERS = ['w', 'r', 'sec', 'min', 'm', 'km', 'dist', 'speed']

const phaseOf = set => {
  const p = set?.phase
  if (p === 'warmup' || p === 'warm-up' || p === 'warm_up') return 'warmup'
  if (p === 'work') return 'work'
  return set?.warmup === true ? 'warmup' : 'work'
}

const typeOf = set => (set?.type === 'dropset' || set?.type === 'restpause' ? set.type : 'straight')

function canonicalSide(side) {
  if (!isMap(side)) return null
  const out = {}
  for (const f of SET_NUMBERS) out[f] = Number(side[f]) || 0
  out.done = side.done === true
  out.rir = side.rir == null ? null : Number(side.rir)
  out.rpe = side.rpe == null ? null : Number(side.rpe)
  out.note = side.note ? String(side.note) : null
  return out
}

function canonicalSet(set) {
  if (!isMap(set)) return null
  const out = {}
  for (const f of SET_NUMBERS) out[f] = Number(set[f]) || 0
  out.done = set.done === true
  out.rir = set.rir == null ? null : Number(set.rir)
  out.rpe = set.rpe == null ? null : Number(set.rpe)
  out.note = set.note ? String(set.note) : null
  out.phase = phaseOf(set)
  out.type = typeOf(set)
  if (isMap(set.sides)) out.sides = { L: canonicalSide(set.sides.L), R: canonicalSide(set.sides.R) }
  if (Array.isArray(set.drops)) out.drops = set.drops.map(d => [Number(d?.w) || 0, Number(d?.r) || 0])
  if (Array.isArray(set.clusters)) out.clusters = set.clusters.map(c => [Number(c?.r) || 0, Number(c?.restSec) || 0])
  return out
}

function canonicalEntry(entry) {
  if (!isMap(entry)) return null
  return {
    id: entry.id == null ? null : String(entry.id),
    note: entry.note ? String(entry.note) : null,
    sets: list(entry.sets).map(canonicalSet),
  }
}

/** The hashes of a workout's photos and videos: which media, not in which order. */
export function mediaHashesOf(w) {
  const seen = new Set()
  for (const m of list(w?.media)) {
    if (isMap(m) && typeof m.hash === 'string' && m.hash) seen.add(m.hash)
  }
  return [...seen].sort()
}

/**
 * A workout as what was trained, on a canonical form: the same training written two ways (key
 * order, a stamp, a derived volume) is the same training, and two trainings that differ are
 * different. Pure, and the same form on the client and on the server.
 */
export function canonicalWorkout(w) {
  if (!isMap(w)) return null
  return {
    d: w.d ?? null,
    start: Number(w.start) || 0,
    end: Number(w.end) || 0,
    name: w.name ?? null,
    note: w.note ? String(w.note) : null,
    bw: w.bw ?? null,
    gym: isMap(w.gym) ? (w.gym.id ?? null) : (w.gym ?? null),
    autoEnded: w.autoEnded === true,
    media: mediaHashesOf(w),
    entries: list(w.entries).map(canonicalEntry),
  }
}

/** Whether two versions of one original differ in what was trained. */
export function materiallyDifferent(a, b) {
  return JSON.stringify(canonicalWorkout(a)) !== JSON.stringify(canonicalWorkout(b))
}

// ---- The lineage map --------------------------------------------------------------------------

/** A claim as it is stored, or null when it is not a claim at all. */
export function normalizeClaim(c) {
  if (!isMap(c) || c.replaces == null) return null
  return { replaces: String(c.replaces), at: Number(c.at) || 0 }
}

/**
 * Both copies' lineage: every replacement either copy knows, and for a replacement both know
 * the later claim. The tie-break is the replaced key, so the answer is the same whichever copy
 * is merged into which.
 */
export function mergeReplaceLineage(a, b) {
  const x = isMap(a) ? a : {}, y = isMap(b) ? b : {}
  const out = {}
  for (const [k, v] of Object.entries(x)) { const c = normalizeClaim(v); if (c) out[k] = c }
  for (const [k, v] of Object.entries(y)) {
    const c = normalizeClaim(v)
    if (!c) continue
    const cur = out[k]
    if (!cur || c.at > cur.at || (c.at === cur.at && c.replaces > cur.replaces)) out[k] = c
  }
  return Object.keys(out).length ? out : null
}

// ---- The conflict records ---------------------------------------------------------------------

const versionKey = v => `${v.key}#${v.at}`
const versionSort = (a, b) => (a.key === b.key ? a.at - b.at : a.key < b.key ? -1 : 1)

function normalizeVersion(v) {
  if (!isMap(v) || v.key == null || !isMap(v.workout)) return null
  return { key: String(v.key), at: Number(v.at) || 0, workout: clone(v.workout) }
}

/**
 * Both copies' conflict records: one record per original, the versions of both unioned, and the
 * resolution taken from the side that resolved it later. A stale device that knows nothing of
 * the conflict therefore cannot erase it, and two devices that resolved it differently settle
 * on the same answer: the later resolution wins, and a tie goes to the greater key.
 */
export function mergeReplaceConflicts(a, b) {
  const x = isMap(a) ? a : {}, y = isMap(b) ? b : {}
  const out = {}
  for (const [target, rec] of Object.entries({ ...x, ...y })) {
    const versions = new Map()
    let at = 0
    let winner = null
    let kept = null
    let resolvedAt = null
    for (const src of [x[target], y[target]]) {
      if (!isMap(src)) continue
      for (const v of list(src.versions)) {
        const nv = normalizeVersion(v)
        if (!nv) continue
        const id = versionKey(nv)
        const cur = versions.get(id)
        if (!cur) versions.set(id, nv)
      }
      at = Math.max(at, Number(src.at) || 0)
      if (src.winner != null) winner = String(src.winner)
      const rAt = Number(src.resolvedAt) || 0
      if (src.kept != null && (rAt > resolvedAt || (rAt === resolvedAt && String(src.kept) > String(kept)))) {
        kept = String(src.kept)
        resolvedAt = rAt
      }
    }
    if (!versions.size && !winner) continue
    out[target] = {
      target,
      at,
      winner: winner ?? null,
      kept,
      resolvedAt: kept ? resolvedAt : null,
      versions: [...versions.values()].sort(versionSort),
    }
  }
  return Object.keys(out).length ? out : null
}

// ---- The merge step ----------------------------------------------------------------------------

/** The replacements of one target, and of everything those replaced, without looping forever. */
function transitiveSuccessors(target, succ) {
  const seen = new Set()
  const out = []
  let frontier = [target]
  for (let depth = 0; depth < MAX_CHAIN_DEPTH && frontier.length; depth++) {
    const next = []
    for (const node of frontier) {
      for (const s of succ.get(node) || []) {
        if (seen.has(s)) continue
        seen.add(s)
        out.push(s)
        next.push(s)
      }
    }
    frontier = next
  }
  return out
}

const claimAt = (claims, key) => Number(claims?.[key]?.at) || 0

/** The version that wins: the later replacement, and the greater key on a tie. */
function pickWinner(keys, claims) {
  let best = null
  for (const k of keys) {
    if (best == null) { best = k; continue }
    const a = claimAt(claims, k), b = claimAt(claims, best)
    if (a > b || (a === b && k > best)) best = k
  }
  return best
}

/**
 * What a merge does with the lineage it holds.
 *
 * For every original that a replacement claims: the replacements that descend from it are
 * found (through the map, so a middle record that is no longer in the list still counts), the
 * live ones are compared, and exactly one of them survives. The original itself is dropped
 * whatever its own edit stamp says, which is what closes A-2; a stale edit of it is kept as a
 * recoverable version instead of being thrown away.
 *
 * Pure: no clock is read here, and every value it writes is a function of what it was given.
 *
 * Returns the workout list to keep, the conflict records, and the workouts that were dropped.
 */
export function lineagePlan(workouts, lineage, conflicts) {
  const claims = isMap(lineage) ? lineage : {}
  const byKey = new Map()
  for (const w of list(workouts)) {
    const k = workoutKeyOf(w)
    if (k == null || byKey.has(k)) continue
    byKey.set(k, w)
  }
  // predecessor -> the replacements that claim it
  const succ = new Map()
  for (const [k, raw] of Object.entries(claims)) {
    const c = normalizeClaim(raw)
    if (!c) continue
    const arr = succ.get(c.replaces) || []
    if (!arr.includes(k)) arr.push(k)
    succ.set(c.replaces, arr)
  }
  // The records as they are, before anything is dropped, so the answer does not depend on the
  // order the targets are walked in.
  const winners = new Map()
  const losers = new Set()
  for (const target of [...succ.keys()].sort()) {
    const descendants = transitiveSuccessors(target, succ)
    const live = descendants.filter(k => byKey.has(k))
    if (!live.length) continue
    const winner = pickWinner(live, claims)
    winners.set(target, winner)
    for (const k of live) if (k !== winner) losers.add(k)
  }
  const dropped = new Set(losers)
  for (const [target, winner] of winners) {
    if (target !== winner && byKey.has(target)) dropped.add(target)
  }
  // The conflict records: the ones already there, plus a record for every original whose
  // versions disagree.
  const out = {}
  for (const [target, rec] of Object.entries(isMap(conflicts) ? conflicts : {})) {
    if (isMap(rec)) out[target] = clone(rec)
  }
  for (const [target, winner] of winners) {
    const live = [...transitiveSuccessors(target, succ)].filter(k => byKey.has(k))
    const versions = []
    const add = (key, at) => {
      const w = byKey.get(key)
      if (!w) return
      versions.push({ key, at: at || workoutTimeOf(w), workout: clone(w) })
    }
    add(winner, claimAt(claims, winner))
    for (const k of live) {
      if (k === winner) continue
      // The record's own stamp, not the claim's: a version edited since is a version of its own,
      // and the one before it stays in the record instead of being overwritten by it.
      add(k, 0)
    }
    if (byKey.has(target)) add(target, 0)
    const winnerRecord = versions.find(v => v.key === winner)
    const differs = versions.some(v => v.key !== winner && materiallyDifferent(v.workout, winnerRecord?.workout))
    const prev = out[target]
    const merged = new Map()
    for (const v of list(prev?.versions)) { const nv = normalizeVersion(v); if (nv) merged.set(versionKey(nv), nv) }
    for (const v of versions) { const id = versionKey(v); if (!merged.has(id)) merged.set(id, v) }
    const all = [...merged.values()].sort(versionSort)
    const at = Math.max(Number(prev?.at) || 0, ...all.map(v => v.at || 0), claimAt(claims, winner))
    if (!differs && !prev) continue
    out[target] = {
      target,
      at,
      winner,
      kept: prev?.kept ?? null,
      resolvedAt: prev?.resolvedAt ?? null,
      versions: all,
    }
  }
  const kept = list(workouts).filter(w => {
    const k = workoutKeyOf(w)
    return k == null || !dropped.has(k)
  })
  return { workouts: kept, conflicts: Object.keys(out).length ? out : null, dropped: [...dropped] }
}

// ---- The retention limits ------------------------------------------------------------------------

const byteLength = s => {
  try { return new TextEncoder().encode(s).length } catch { return s.length }
}

/**
 * How much room the conflict records take, and whether they are over the limit. The size is
 * measured on the serialized records, not on the number of them: one conflict holds whole
 * workouts, so a few large ones can weigh more than many small ones.
 */
export function conflictUsage(conflicts) {
  const map = isMap(conflicts) ? conflicts : {}
  const entries = Object.keys(map).length
  const bytes = byteLength(JSON.stringify(map))
  const unresolved = Object.values(map).filter(r => isMap(r) && r.kept == null).length
  return {
    entries,
    bytes,
    unresolved,
    maxEntries: REPLACEMENT_CONFLICT_MAX,
    maxBytes: REPLACEMENT_CONFLICT_MAX_BYTES,
    over: entries > REPLACEMENT_CONFLICT_MAX || bytes > REPLACEMENT_CONFLICT_MAX_BYTES,
  }
}

/**
 * The claim a filed replacement writes: the key it is, the key it replaced, and when it was
 * filed. Null when there was no replacement, or when the record it replaced is not there.
 */
export function replacementClaim(replaced, w) {
  const key = workoutKeyOf(w)
  const replaces = workoutKeyOf(replaced)
  if (key == null || replaces == null) return null
  return { key, replaces, at: workoutTimeOf(w) }
}
