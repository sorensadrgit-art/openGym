// How a session's exercise entries are built from a routine. Shared by the live start and by
// "log a past workout", which is the same screen pointed at another day — both must walk up
// to identical entries, or the two paths drift apart the first time a prescription rule changes.
// Imports both history.js and progression.js (which itself imports history.js); nothing in
// either imports this file, so there is no cycle.
import { buildSets, applyIntensifierPlan, applyFailurePlan, modeOf, barFloor, isBw, isPerSide, sideReps, lastEntryFor, insertWarmupRow, bandClimbReps } from './history.js'
import { gymSplitView } from './gym-split.js'
import { isWarmupRow, isSideSet, syncSideAggregate, blockOf } from './workout-model.js'
import { nextPrescription, applyPrescription, defaultIncrement, weightIncrement, plannedOf, deloadTo, DELOAD_FACTOR, sessionsFor } from './progression.js'
import { dropGrid } from './plates.js'
import { backoffStepOf, applyBackoff } from './backoff.js'
import { dbLoadFor, historyAs, ownedWeightsFor, withMeaning } from './dumbbells.js'
import { isAssisted } from './exercises.js'
import { sessionHistory } from './backfill.js'
import { programmeSlot, pctWeight, rpeWeight, programmeStatus } from './programmes.js'
import { isDeloadDay, deloadSets } from './deload-cycle.js'
import { todayISO } from './format.js'
import { exConverted, exView, viewTarget, storedTarget, storedRow, storedPlan } from './ex-unit.js'
import { warmupSource, warmupModeOf, withWarmupBlock } from './warmup-ramp.js'
import { withSessionTarget } from './session-targets.js'
import { variantLine } from './routine-variants.js'

/**
 * Where a planned session's reps come from (Settings → During a workout). 'plan', the default:
 * the routine's own sets × reps, with history and the progression policy deciding the weight —
 * and a policy that moves reps (double progression, bodyweight, a timed hold) still moving them
 * from there. 'last': the reps you logged last time, the way every planned session opened before
 * this setting existed. A profile saved before it, or one that never chose, reads as 'plan'.
 *
 * An exercise whose progression is off has no prescription, so its rows open at the routine's own
 * weight and reps. 'last' sends those to last time's weight and reps too (the weight as well as
 * the reps, since no policy is there to decide it). A deload or rehab routine (`noProg`) keeps the
 * routine's numbers.
 */
export const startsFromLast = st => st?.startFrom === 'last'

/**
 * One carried warm-up row: the load and reps (or duration) the last session logged, reset for
 * the new one. Nothing else survives — not done, not effort, not the tick time, not drops or
 * bursts. A per-side row keeps each side's own numbers and resyncs its aggregate. `edited`
 * stays, so a warm-up you set by hand is carried again next time.
 */
const carriedWarmupRow = (row, mode) => {
  if (isSideSet(row)) {
    const side = s => ({ w: Number(s?.w) || 0, r: Number(s?.r) || 0, done: false })
    return syncSideAggregate({ phase: 'warmup', warmup: true, edited: true, sides: { L: side(row.sides.L), R: side(row.sides.R) } })
  }
  if (mode === 'time') return { sec: row.sec, w: Number(row.w) || 0, done: false, phase: 'warmup', warmup: true, edited: true }
  return { w: Number(row.w) || 0, r: Number(row.r) || 0, done: false, phase: 'warmup', warmup: true, edited: true }
}

/**
 * Puts a carried warm-up block in front of the finished work rows. Only the rows you set by hand
 * (`edited`, lib/workout-model.js markWarmupEdited) keep last time's numbers; an automatic rung in
 * the block is built again with insertWarmupRow, so it still ramps toward today's work weight
 * instead of freezing at the one it was made for. The block's length is last time's.
 */
function withCarriedWarmups(rows, carry, mode, cfg, step, floor) {
  let out = rows
  for (const row of carry) {
    if (!row.edited) { out = insertWarmupRow(out, mode, cfg, step, floor); continue }
    const at = out.findIndex(x => !isWarmupRow(x))
    out = at === -1 ? [...out, carriedWarmupRow(row, mode)] : [...out.slice(0, at), carriedWarmupRow(row, mode), ...out.slice(at)]
  }
  return out
}

/**
 * The warm-up block "Your last session" carries into a planned build (#525), or null when
 * there is nothing to carry — no last entry, no warm-up rows in it, or rows that no longer fit
 * the exercise's mode (a rep count for an exercise that is timed now, or none for one that is
 * reps now). Null means the ramp is built from the routine's `warmupSets` exactly as before.
 * A block with no row set by hand is an automatic ramp, so that is null too: carrying it would
 * freeze the first session's 50/75% rungs while the work weight climbs, and the routine's own
 * warm-up count would stop mattering. Rows from before the `edited` mark read as automatic.
 */
function carriedWarmups(st, cfg, routine, noProg) {
  if (!startsFromLast(st) || noProg || cfg.intensifier?.type === 'restpause') return null
  // A slot that chose its warm-ups (auto, its own saved rows, none) keeps that choice: today's
  // tweaks are today's, and the saved block is not overwritten by them (#525).
  if (warmupModeOf(cfg)) return null
  const mode = modeOf(cfg)
  // Cardio has no carried warm-up block. A rep exercise with progression off still carries
  // marked warm-ups when it starts its work rows from the last session.
  if (mode === 'cardio') return null
  const rows = lastEntryFor(st, cfg.id, routine?.id)?.warmups || []
  if (!rows.some(row => row.edited)) return null
  const fits = row => (mode === 'time' ? row.sec > 0 : isSideSet(row) || row.r > 0)
  return rows.every(fits) ? rows : null
}

/**
 * One planned exercise, built the way a session builds it: the prescription, the rows it opens
 * with and the target it is judged against. The session start, a mid-session edit of the
 * exercise, and an exercise added to or swapped into a planned session all build through here,
 * so an entry cannot come out differently depending on where it was made. `routine` is the one
 * the exercise is planned in: its own history comes first (#216) and its policy applies.
 * `noProg` builds the routine's own numbers with no prescription, as an excluded routine does.
 */
export function buildPlannedEntry(stored, cfg, routine, opts) {
  // A routine with variants (lib/routine-variants.js): the lift goes on from its own plan's line.
  return inExUnit(variantLine(stored, cfg, routine), cfg, (st, c) => planEntry(st, c, routine, opts))
}

function planEntry(stored, cfg, routine, { noProg: keptOut = false, day } = {}) {
  // A slot in a mobility or cool-down block (N19) is prep and recovery: it opens at the routine's
  // own numbers with no prescription, as a slot kept out of progression does, and with no warm-ups
  // of its own. The entry carries the block, so the workout heads it and every reader leaves it out.
  const recovery = blockOf(cfg)
  const noProg = keptOut || !!recovery
  // What a dumbbell weight means for this exercise today (lib/dumbbells.js): the history it
  // progresses from is read in that meaning, so a switch from "40 total" to per bell opens at
  // 20, not at 40 a hand. Only a switch between the two explicit meanings converts anything.
  const meaning = dbLoadFor(stored, cfg)
  const st = historyAs(stored, cfg.id, meaning)
  // `plan` is kept on the entry purely so the workout can explain the number it chose.
  // The day the session is built for: the one asked for, else the running session's, else today.
  const iso = day || stored?.active?.d || todayISO()
  let plan = noProg ? { policy: 'off', kind: 'off' } : nextPrescription(st, cfg, routine, { today: iso })
  // The warm-up ramp and the prescription snap to the exercise's own increment (1.25 kg
  // plates exist), not the unit default; a timed exercise's `inc` is seconds, so it keeps the
  // default for its optional load.
  const step = modeOf(cfg) === 'reps' ? weightIncrement(cfg, st.unit) : defaultIncrement(cfg.id, st.unit)
  // A running programme's target for this exercise this week (lib/programmes.js) replaces the
  // policy's prescription: the weight from the %1RM, the reps from the routine, so neither the
  // policy nor "Your last session" moves numbers the programme set.
  const slot = noProg ? null : programmeSlot(stored, routine?.id, cfg.id, iso)
  // A deload week of your own (lib/deload-cycle.js), with no programme running: fewer work sets,
  // the weight and reps where they were, and the session kept out of progression (the caller
  // reads `deload`). Only a lifting exercise of a routine; a timed hold or cardio trains as usual.
  const cycle = !noProg && !slot && !!routine && modeOf(cfg) === 'reps' && !(Array.isArray(cfg.pyramid) && cfg.pyramid.length)
    && isDeloadDay(stored, iso, !!programmeStatus(stored, iso)?.current)
  if (cycle) {
    const lastW = sessionsFor(st, cfg.id, cfg, routine?.id).filter(x => x.mode === 'reps').at(-1)?.weight
    const n = deloadSets(cfg.sets)
    plan = {
      policy: plan.policy, kind: 'deloadweek', sets: n,
      ...(lastW > 0 ? { weight: lastW } : plan.weight != null && plan.kind !== 'up' ? { weight: plan.weight } : cfg.weight > 0 ? { weight: cfg.weight } : {}),
      ...(cfg.reps > 0 ? { reps: cfg.reps } : {}),
      why: ['Deload week: {0} of {1} sets, same weight. Lighter on purpose.', n, Math.max(1, cfg.sets || 1)],
      prog: { deload: true },
    }
  }
  // What the rows are built from: the routine's own, with a deload week's fewer sets.
  // A wave's week has sets of its own (progression.js wavePrescription): the rows are that many.
  // So does a stage of its own (progression.js, stages on a miss): its sets, and its reps.
  const rowCfg = cycle || (!slot && plan.waveAt && plan.sets > 0) ? { ...cfg, sets: plan.sets }
    : !slot && Number.isInteger(plan.stage) && plan.sets > 0 ? { ...cfg, sets: plan.sets, ...(plan.reps > 0 ? { reps: plan.reps } : {}) }
      : cfg
  const policyKind = plan.kind
  if (slot) plan = programmePlan(st, cfg, plan, slot, step)
  const planReps = !startsFromLast(st) || plan.kind === 'programme'
  const fromLast = !noProg && policyKind === 'off' && !slot && startsFromLast(st)
  // Warm-ups ramp over the dumbbells you own when the profile lists them (issue #376): a rung
  // lands on the heaviest bell under it, never on a weight in between that no rack holds.
  const ramp = (modeOf(cfg) === 'reps' && ownedWeightsFor(st, cfg)) || step
  // Back-off sets step down from the top set by the exercise's own step (lib/backoff.js).
  // Not under a wave: its sets climb by percentage (progression.js wavePrescription).
  const backoffStep = modeOf(cfg) === 'reps' && backoffStepOf(cfg, st.unit) && !(plan.waveAt && !slot) ? step : 0
  // Warm-ups carried from the last session ("Your last session") are final: they go in front
  // AFTER the prescription, back-off and intensifier steps, none of which may rewrite them.
  const warmCarry = carriedWarmups(st, cfg, routine, noProg)
  // A generated or saved warm-up block (lib/warmup-ramp.js) is built last too, from the weight the
  // first work set really opens at, on the active gym's plates and dumbbells.
  const block = !recovery && !warmCarry && ['auto', 'own'].includes(warmupSource(st, cfg).kind)
  const buildOpts = { step: ramp, rid: routine?.id, useTarget: policyKind === 'off' && !fromLast, planReps, ...(plan.rpeCap ? { holdBands: true } : {}) }
  // Bands that go up start the reps again from the bottom (history.js seedBands): the heavier band
  // is this session's progress, not one rep more on top of it.
  const climbReps = plan.reps != null ? bandClimbReps(st, rowCfg, buildOpts) : 0
  if (climbReps) plan = { ...plan, reps: climbReps, rowReps: undefined, rowWeights: undefined, why: undefined }
  const floor = barFloor(st, cfg.id)
  const grid = dropGrid(st, cfg)
  const snap = plan.layoff && typeof grid === 'function' ? grid : null
  const built = applyPrescription(buildSets(st, warmCarry || block || recovery ? { ...rowCfg, warmupSets: 0 } : rowCfg, buildOpts), plan, ramp, floor, isAssisted(cfg))
  const rows = backoffStep ? applyBackoff(built, backoffStep, floor, snap) : built
  // A wave's sets are its own (progression.js wavePrescription): a rest-pause or drop-set plan
  // would reshape them, and its closing set decides the next training max. So are a stage's
  // (N14): reshaped, doing every row would still read as a miss. "Last set to failure" only
  // marks a row, so it still applies.
  const ownSets = (plan.waveAt || Number.isInteger(plan.stage)) && !slot
  const shaped = ownSets ? applyFailurePlan(rows, cfg) : applyIntensifierPlan(rows, cfg, grid)
  const sets = warmCarry ? withCarriedWarmups(shaped, warmCarry, modeOf(cfg), cfg, ramp, barFloor(st, cfg.id))
    : block ? withWarmupBlock(st, cfg, shaped, { grid: dropGrid(st, cfg), floor: barFloor(st, cfg.id), unit: st.unit })
      : shaped
  // `preType` is the routine editor's memory of the slot before a routine type (lib/circuit.js), not a target.
  const { preType: _preType, ...target } = cfg
  // Stamped on the session, so the meaning it was logged with stays with it (dumbbells.js).
  if (meaning !== 'as') target.dbLoad = meaning
  if (plan.weight != null) target.weight = plan.weight
  if (plan.reps != null) target.reps = plan.reps
  if (plan.sec != null) target.sec = plan.sec
  // A carry's distance the "Add distance" rule set (N18), read back against the next session.
  if (plan.m != null) target.m = plan.m
  if (plan.sets != null) target.sets = plan.sets
  // Triple progression's per-set aim (progression.js readSession grades by it). Only a session
  // whose prescription set it carries one: a config that picked one up from a copied target
  // must not have a later session graded against an old day's aims.
  if (Array.isArray(plan.rowReps)) target.rowReps = plan.rowReps
  else delete target.rowReps
  // The step the back-off sets were built with, kept on the session so reading it back
  // (progression.js readSession) holds each set to its own weight even after the plan changes.
  if (backoffStep) {
    target.backoffStep = backoffStep
    if (floor > 0) target.backoffFloor = floor
    else delete target.backoffFloor
    if (snap) target.backoffWeights = rows.filter(x => !isWarmupRow(x)).map(x => x.w)
    else delete target.backoffWeights
  } else {
    delete target.backoffStep
    delete target.backoffFloor
    delete target.backoffWeights
  }
  // Undulating's day (progression.js DUP_DAYS): the next session reads it to pick the day after.
  if (Number.isInteger(plan.dup)) target.dup = plan.dup
  else delete target.dup
  // The stage (progression.js, stages on a miss), read back the same way.
  if (Number.isInteger(plan.stage)) target.stage = plan.stage
  else delete target.stage
  // The wave's week and training max (progression.js wavePrescription), read back the same way.
  // Its own key: `target.wave` is the routine's wave settings, copied with the rest of the plan.
  // The closing set's load as built (after a layoff cap), so the wave grades it by what it asked.
  if (plan.waveAt) target.waveAt = Array.isArray(plan.rowWeights) && plan.rowWeights.length ? { ...plan.waveAt, load: plan.rowWeights.at(-1) } : plan.waveAt
  else delete target.waveAt
  // Shorter rests (density): the rest this session runs on, which the next one steps down from.
  // "No timer" on the exercise stays no timer.
  if (plan.rest > 0 && !target.restOff) target.restSec = plan.rest
  // Rows that opened at last session's reps rather than the plan's ("Your last session", and no
  // policy that decided reps), so the workout card can say where the number came from. Written
  // only when true, and never saved with the finished workout.
  // An exercise with progression off that opened at last time's numbers (fromLast) says so too.
  const carried = !planReps && (plan.kind !== 'off' || fromLast) && plan.reps == null && modeOf(cfg) === 'reps'
    && rows.some(s => !isWarmupRow(s) && s.r !== cfg.reps)
  // `planned` is what the routine asked for, kept apart from the target the prescription moved,
  // so the next session can tell an edited plan from a progressed one (nextPrescription).
  return { target, plan, sets, planned: plannedOf(cfg), ...(carried ? { carried: true } : {}), ...(slot?.deload || cycle ? { deload: true } : {}), ...(recovery ? { block: recovery } : {}) }
}

// An exercise with a weight unit of its own (#657, lib/ex-unit.js) is built in that unit: on the
// state as it sees it, so the progression's step, the warm-up ramp, the plates and a programme's
// %1RM land on that unit's grid. What comes out is stored back in the profile's unit, the
// numbers of the config it was built from kept as they were.
function inExUnit(stored, cfg, build) {
  const id = cfg?.id
  if (!exConverted(stored, id)) return build(stored, cfg)
  const out = build(exView(stored, id), viewTarget(stored, id, cfg))
  return {
    ...out,
    target: storedTarget(stored, id, out.target, cfg),
    ...(out.planned ? { planned: storedTarget(stored, id, out.planned, plannedOf(cfg)) } : {}),
    ...(out.plan ? { plan: storedPlan(stored, id, out.plan) } : {}),
    sets: (out.sets || []).map(s => storedRow(stored, id, s)),
  }
}

/**
 * The prescription a programme's target makes of the policy's (buildPlannedEntry). A %1RM with an
 * estimate to take it from sets the weight; without one (a first session, a body-weight lift) the
 * policy's weight stands. A deload week without a %1RM takes the policy's weight down by the
 * deload factor. The reps and sets are left to the routine, the RPE rides along to be shown.
 */
export function programmePlan(st, cfg, plan, slot, step) {
  const reps = modeOf(cfg) === 'reps' && !isBw(cfg) && !isAssisted(cfg)
  const owned = reps ? ownedWeightsFor(st, cfg) : null
  // `st`'s history is already in the routine's dumbbell meaning (planEntry); read the 1RM in it.
  const as = dbLoadFor(st, cfg)
  // The 1RM it is taken from is this gym's for an exercise kept per gym (lib/gym-split.js), as the
  // progression engine reads it: another gym's pulleys are another weight.
  const here = gymSplitView(st, cfg.id)
  let weight = reps && slot.pct != null ? pctWeight(here, cfg.id, slot.pct, { step, owned, floor: barFloor(st, cfg.id), as }) : null
  if (weight == null && slot.deload && reps) {
    const base = plan.weight ?? cfg.weight
    if (base > 0) weight = deloadTo(base, step, DELOAD_FACTOR)
  }
  // An RPE with no %1RM: the weight those reps at that RPE come to, shown as a suggestion (N1).
  // The reps are the routine's under a programme, as for a %1RM. A per-side slot's reps count both
  // sides and its 1RM is estimated a side (lib/onerm.js), so the RPE is read for one side's reps.
  const rpeReps = isPerSide(cfg) ? sideReps(cfg.reps) : cfg.reps
  const rpeW = reps && slot.pct == null && slot.rpe != null && !slot.deload && rpeReps > 0
    ? rpeWeight(here, cfg.id, rpeReps, slot.rpe, { step, owned, floor: barFloor(st, cfg.id), as }) : null
  const why = [slot.pct != null && weight != null ? 'Week {0} of {1}: {2}% of your best 1RM' : slot.deload ? 'Week {0} of {1}: deload week' : 'Week {0} of {1}',
    slot.week, slot.weeks, slot.pct]
  return {
    policy: plan.policy, kind: 'programme', why,
    // Without a weight of its own the policy's stands, so the weight still moves as it would have.
    ...(weight != null ? { weight } : plan.weight != null ? { weight: plan.weight } : {}),
    prog: { week: slot.week, weeks: slot.weeks, ...(slot.pct != null ? { pct: slot.pct } : {}), ...(slot.rpe != null ? { rpe: slot.rpe } : {}), ...(rpeW != null ? { rpeW } : {}), ...(slot.deload ? { deload: true } : {}) },
  }
}

/**
 * What an exercise's settings sheet opens with in a running session: the entry's target with the
 * sets and reps (the range, the seconds) its routine planned put back in place of today's.
 *
 * The sheet edits the plan. Today's target is the prescription, and a double-progression aim, a
 * bodyweight climb or a set the rep ceiling added has moved it off the plan. Opened at those
 * numbers, a save that changed nothing stamped them as the plan, and the next build read that as
 * an edit: "Plan changed", the raise undone within the session, the climb started again the next
 * time (#275). The weight stays today's, the one on the bar. An entry built before plans were
 * stamped has only its target.
 */
export function plannedConfigOf(entry) {
  // Where a wave stood is the session's, not the plan's (progression.js wavePrescription).
  const { waveAt: _waveAt, ...out } = entry?.target || {}
  const planned = entry?.planned
  if (!planned) return out
  for (const key of ['sets', 'reps', 'repsMin', 'sec', 'm']) {
    if (planned[key] != null) out[key] = planned[key]
    // A plan with no range has no bottom to keep.
    else if (key === 'repsMin') delete out.repsMin
  }
  return out
}

/**
 * Whether an entry is rebuilt the way an excluded routine builds its exercises: at the routine's
 * own numbers, with no prescription (buildPlannedEntry's `noProg`).
 *
 * `entry.noProg` comes from two places. A deload or rehab routine freezes it onto every exercise
 * it starts, and those are built without a prescription. An exercise's ⋯ menu sets it by hand for
 * one session, and that only stops the session from counting: its rows stay at the prescription.
 * Read as the first kind, a hand-set flag made a rebuild (Progression settings saved, a swap) drop
 * today's 102.5 to the routine's own 60, and its Undo then let those 60 count as progress. So only
 * an entry whose routine is itself kept out is built that way.
 */
export const builtOutOfProgression = (entry, routine) => entry?.noProg === true && routine?.excludeFromProgression === true

/**
 * An exercise added to or swapped into a running session, beside `slot`. A planned slot builds
 * it the way its routine would; freestyle reproduces what you did last time, so swapping barbell
 * for dumbbell bench does not start you at an empty bar. Read from before the session's day when
 * it is logged into the past (sessionHistory).
 */
export function buildSessionEntry(st, id, cfg, routine, slot) {
  const full = { ...cfg, id }
  const past = sessionHistory(st)
  if (routine) return buildPlannedEntry(past, full, routine, { noProg: builtOutOfProgression(slot, routine) })
  const out = inExUnit(st, full, v => freestyleEntry(v, id, viewTarget(st, id, cfg)))
  // A slot's mobility or cool-down block (N19) outlives its routine: a swap keeps it.
  return blockOf(full) ? { ...out, block: blockOf(full) } : out
}

function freestyleEntry(st, id, cfg) {
  const full = { ...cfg, id }
  const past = sessionHistory(st)
  // Freestyle stamps the meaning of a dumbbell weight and reads last time in it, the way
  // buildPlannedEntry does for a planned exercise (lib/dumbbells.js).
  const step = modeOf(full) === 'reps' ? (ownedWeightsFor(st, full) || weightIncrement(full, st.unit)) : defaultIncrement(id, st.unit)
  const block = ['auto', 'own'].includes(warmupSource(st, full).kind)
  const rows = applyIntensifierPlan(buildSets(historyAs(past, id, dbLoadFor(st, full)), block ? { ...full, warmupSets: 0 } : full, { step, preferLast: true }), full, dropGrid(st, full))
  const sets = block ? withWarmupBlock(st, full, rows, { grid: dropGrid(st, full), floor: barFloor(st, id), unit: st.unit }) : rows
  return { target: withMeaning(st, cfg, id), plan: null, sets }
}

// Returns a bare array of session entries. "Excluded from progression" is per-entry now
// (`entry.noProg`, written only when true) rather than a wrapper flag — a rehab routine merged
// into real work must exclude only its own exercises. The merge helper (lib/session-merge.js)
// stamps `entry.rid`, so the single-routine and combined paths share this builder unchanged; it
// only reads the routine's id, to start each exercise from that routine's own history (#216).
// `day` is the date the session is for, when it is not the one in progress or today (a preview
// of another day, MCP preview_session): a layoff and the day's own targets are read for it.
export function buildSessionEntries(st, r, { day } = {}) {
  // The prescription is applied as the session is built, so you walk up to the bar with the
  // right weight already on the screen instead of being told about it afterwards.
  const noProg = r?.excludeFromProgression === true
  const d = day || st?.active?.d || todayISO()
  const entries = (r ? r.ex : []).map(cfg => {
    const { deload, ...built } = buildPlannedEntry(st, cfg, r, { noProg, day: d })
    // A programme's deload week stays out of progression, as a deload routine does.
    return { id: cfg.id, sg: cfg.sg, ...built, ...(noProg || deload ? { noProg: true } : {}) }
  })
  // The rows a coach or planner set for this routine on this day (#972, lib/session-targets.js),
  // in place of the prescription's; the routine and its targets stay what they built.
  return withSessionTarget(st, r, entries, d, TARGET_HELPERS)
}
const TARGET_HELPERS = { modeOf, isPerSide }
