// Moving a workout that is already in history to another date or start time.
//
// Nothing about what was lifted changes here: the sets, the volume and the notes are the
// record. What changes is when it happened — which means the history has to be re-filed in
// date order, the session has to keep the length it had, and the PR badges have to be
// re-derived, because "this was a personal record" is a claim about what came before it.
//
// Kept pure and separate from backfill.js (which is about logging a session that never
// existed) so the date arithmetic and the badge surgery are testable without the UI.
import { insertChronological, backfillStart } from './backfill.js'
import { bestWeightForEntry } from './history.js'
import { recordLoad } from './finish-workout.js'
import { beatsWeight } from './exercises.js'
import { stampWorkout } from './sync-merge.js'
import { isBellEx, entryDbLoad, entryAs } from './dumbbells.js'
import { isRecoveryBlockEntry, isSideSet } from './workout-model.js'

// Before ids existed a workout was keyed for sync by its day and start time
// (`workoutKey` in sync-merge.js). That is exactly what this edit changes, so moving such a
// record would give it a new key and the other device's untouched copy would come back from
// the merge as a second workout. Freezing the old key as the id keeps both sides agreeing on
// which record this is, and the union-by-id then lets the newer copy win.
export const legacySyncKey = w => `${w?.d}|${w?.start}`

// `<input type="time">` wants the wall-clock start in the browser's zone — the same zone
// backfillStart() writes it in, so this round-trips.
export const startTimeOf = w => {
  const d = new Date(w?.start || 0)
  const pad = n => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Which workout an edit is about. Ids are the identity everywhere else, but a legacy record
// has none and `x.id === undefined` would happily match the wrong one, so it is compared by the
// key the sync gives it (`workoutKey` in sync-merge.js). That is also what a move or an edit
// freezes as its id — so a sheet still holding the copy from before that (the detail sheet, when
// a sync brings the frozen record in while it is open) still finds its workout.
const syncKeyOf = w => (w?.id != null ? w.id : legacySyncKey(w))
export const sameWorkout = (a, b) => syncKeyOf(a) === syncKeyOf(b)

// The workout as it is after the move: same session, new position in time. The duration is
// carried rather than recomputed, so a session that ran 47 minutes still ran 47 minutes.
export function retimeWorkout(w, iso, time) {
  const duration = Math.max(0, (w.end ?? w.start) - w.start)
  const start = backfillStart(iso, time)
  const moved = { ...w, d: iso, start, end: start + duration }
  if (w.id == null) moved.id = legacySyncKey(w)
  // An import's stand-in start (lib/import-csv.js noClock) is the person's own once they set
  // another time; a new date alone leaves it made up.
  if (moved.noClock && time !== startTimeOf(w)) delete moved.noClock
  return moved
}

// Walks an exercise's history oldest first and says of each entry whether its load is a record, the
// finish sheet's own test (isWeightPr, finish-workout.js): on an assistance machine the least help
// leads (issue #232); a mobility or cool-down block sets no record; and a dumbbell weight is held
// against the history read in its own meaning, so 25 kg each (50) is not beaten by 40 kg in total.
// "As entered" is taken at face value both ways, which is why there is a best per meaning.
const MEANINGS = ['as', 'each', 'total']
// What an entry stakes is the finish's own reading (recordLoad). An old record without a load on its
// rows has only its topW to go by, unless a row was left half ticked: that was no record then.
function stakedLoad(e) {
  const half = (Array.isArray(e.sets) ? e.sets : []).some(s => isSideSet(s) && s.done !== true)
  return recordLoad(e) || (half ? 0 : bestWeightForEntry(e))
}
// Takes the entries of one workout at a time and answers for each. An exercise done twice in a
// workout is held against the workouts before it both times, never against itself.
function runningBest() {
  const best = new Map()
  const barOf = (m, id) => best.get(m + '|' + id) || 0
  return entries => {
    const counted = entries.map(e => !isRecoveryBlockEntry(e))
    const leads = entries.map((e, i) => counted[i] && beatsWeight(e.id, stakedLoad(e), barOf(entryDbLoad(e), e.id)))
    entries.forEach((e, i) => {
      if (counted[i]) for (const m of MEANINGS) {
        const top = bestWeightForEntry(entryAs(e, m))
        if (beatsWeight(e.id, top, barOf(m, e.id))) best.set(m + '|' + e.id, top)
      }
    })
    return leads
  }
}

// `prs` is written once, at finish, against the all-time best (bestWeightFor) — which reads as
// chronological only because history normally grows forwards. Once a session moves, a badge it
// was given may no longer be true.
//
// The rule is deliberately asymmetric: a move can take a badge away from any session whose
// claim the new order breaks, but only the session that moved can gain one. Imported and
// backfilled history is filed with `prs: []` for every session on purpose, so awarding badges
// by pure chronology would make a year of imported workouts sprout trophies the user never
// earned the first time one date was nudged. Revoking a claim the order has falsified is a
// correction; handing out new ones is an invention.
//
// Only `exerciseIds` are reconsidered — every other badge in history is left exactly as it was.
export function rebuildPrHistory(workouts, exerciseIds, moved = null) {
  const ids = new Set(exerciseIds || [])
  if (!ids.size) return workouts
  const leadsIn = runningBest()
  return workouts.map(w => {
    const had = w.prs || []
    const mine = (w.entries || []).filter(e => ids.has(e.id))
    if (!mine.length) return w
    // Leads everything dated before it. The running best grows whether or not a badge is
    // written, so a session that cannot gain one still raises the bar for the next.
    const leads = leadsIn(mine)
    const kept = mine.filter((e, i) => leads[i] && (w === moved || had.includes(e.id))).map(e => e.id)
    const prs = [...new Set([...had.filter(id => !ids.has(id)), ...kept])]
    if (prs.length === had.length && prs.every((id, i) => id === had[i])) return w
    return { ...w, prs }
  })
}

// The dumbbell and kettlebell records a history holds, put right. Until 2026-12-26 rebuildPrHistory
// compared their numbers as they stood, so correcting or moving an old session could take the badge
// from 25 kg each because of 40 kg in total, or leave one on the 40.
//
// Only an exercise done with two bells and logged both ways ('each' and 'total') can have been
// wrong, and only on the entries that say which they are: everything else keeps its badges exactly.
// That leaves imported history alone too, which never says. Unlike a rebuild this can give a badge
// back, because the fault took them away without a trace. It cannot tell those from a badge a
// session never had (one filed after the fact), so it is asked once per profile, not at every start
// (useStore correctRecords).
//
// `skip(id)`: an exercise left out of statistics and records (lib/stats-exclude.js) is passed over.
//
// Returns the same array when nothing is wrong. The workouts it corrects keep their edit stamp: this
// is not an edit, and must not win a sync over one made on another device.
export function recalcBellRecords(workouts, skip = () => false) {
  if (!Array.isArray(workouts)) return workouts
  const ways = new Map(), pairs = new Set()
  for (const w of workouts) for (const e of Array.isArray(w?.entries) ? w.entries : []) {
    const m = entryDbLoad(e)
    if (m !== 'as' && isBellEx(e.id) && !skip(e.id)) ways.set(e.id, (ways.get(e.id) || new Set()).add(m))
    // On one bell each and total are the same number (meaningFactor), so nothing could go wrong.
    if (m !== 'as' && entryAs(e, m === 'each' ? 'total' : 'each') !== e) pairs.add(e.id)
  }
  const ids = new Set([...ways].filter(([id, m]) => m.size > 1 && pairs.has(id)).map(([id]) => id))
  if (!ids.size) return workouts
  const leadsIn = runningBest()
  const fixed = new Map()
  const byTime = workouts.filter(w => Array.isArray(w?.entries))
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (Number(a.start) || 0) - (Number(b.start) || 0)))
  for (const w of byTime) {
    const had = Array.isArray(w.prs) ? w.prs : []
    const judged = new Set(), leads = new Set(), other = new Set()
    const mine = w.entries.filter(e => ids.has(e?.id))
    const led = leadsIn(mine)
    mine.forEach((e, i) => {
      if (entryDbLoad(e) === 'as') { other.add(e.id); return }
      judged.add(e.id)
      if (led[i]) leads.add(e.id)
    })
    const prs = had.filter(id => !judged.has(id) || leads.has(id) || other.has(id))
    for (const id of leads) if (!prs.includes(id)) prs.push(id)
    if (prs.length !== had.length || prs.some((id, i) => id !== had[i])) fixed.set(w, { ...w, prs })
  }
  return fixed.size ? workouts.map(w => fixed.get(w) || w) : workouts
}

// The history after a workout has been moved: the old copy is gone, the moved one sits where
// its new date and start time put it, and every exercise it touches has its badges rebuilt.
// Returns the new array, or `null` when there is nothing to move. The caller stores it.
//
// The moved workout carries the time of the move (stampWorkout): a conflict with a copy that
// still holds it where it was keeps the version edited last, not whichever copy is newer as a
// whole — a phone that logged a weigh-in since would otherwise put it back.
export function moveWorkout(workouts, ref, iso, time, now = Date.now()) {
  const list = Array.isArray(workouts) ? workouts : []
  const current = list.find(w => sameWorkout(w, ref))
  if (!current) return null
  const moved = stampWorkout(retimeWorkout(current, iso, time), now)
  const filed = insertChronological(list.filter(w => w !== current), moved)
  return rebuildPrHistory(filed, (current.entries || []).map(e => e.id), moved)
}

// The longest a session can be said to have run: a day. Past that it is a typo (99999 read as
// 1666 hours), and a session ending weeks from now throws off every stat that sums time.
export const MAX_DURATION_MIN = 24 * 60

// Whether a session started on `iso` at `time` and running `minutes` would still be going on at
// `now`. Today's date with a later time passed the date check and filed the workout hours ahead.
export const endsInFuture = (iso, time, minutes, now = Date.now()) =>
  backfillStart(iso, time) + Math.max(0, Number(minutes) || 0) * 60000 > now

// How long a saved session ran, in whole minutes — what the duration row starts from. At least a
// minute, the way a logged past session is at least one (backfillEnd).
export const durationMinOf = w => Math.max(1, Math.round(Math.max(0, (w?.end ?? w?.start ?? 0) - (w?.start ?? 0)) / 60000))

// The history after a session's length is corrected — the workout nobody ended until they got
// home, and that now reads three hours. The start stays where it was and the end follows it;
// nothing else changes, since neither the order of history nor any badge depends on the length.
// Stamped like every edit of a saved workout (stampWorkout), for a conflict to keep it. Returns
// the new array, or `null` when the workout is not there or already runs that long.
export function setWorkoutDuration(workouts, ref, minutes, now = Date.now()) {
  const list = Array.isArray(workouts) ? workouts : []
  const current = list.find(w => sameWorkout(w, ref))
  const min = Math.min(MAX_DURATION_MIN, Math.max(1, Math.round(Number(minutes) || 0)))
  if (!current || !Number.isFinite(current.start) || (current.end != null && min === durationMinOf(current))) return null
  // A record from before ids is keyed by its day and start, and neither moves here.
  const edited = stampWorkout({ ...current, end: current.start + min * 60000 }, now)
  return list.map(w => (w === current ? edited : w))
}
