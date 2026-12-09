// N19 (upstream backlog #57): a routine slot can belong to a Mobility block (before the main work)
// or a Cool-down block (after it). That work is prep and recovery, not training, so every reader
// that keeps warm-ups out of volume, records, 1RM, progression and plateaus keeps it out too.
import { describe, expect, it } from 'vitest'
import { blockOf, isRecoveryBlockEntry } from './workout-model.js'
import { BLOCKS, setUnitBlock, blockRuns } from './routine-blocks.js'
import { workoutVolume, entryExcluded, lastEntryFor, bestWeightFor } from './history.js'
import { countedWorkouts } from './counted-log.js'
import { buildSessionEntries, buildSessionEntry } from './session-start.js'
import { buildCompletedWorkout, sessionPrs } from './finish-workout.js'
import { sessionsFor } from './progression.js'
import { best1RM, e1rmSeries } from './onerm.js'
import { recordBaseline, entryRecords } from './set-records.js'
import { strengthOf, fatigueOf, FATIGUE_RIR_FLOOR_WEIGHT } from './recovery.js'
import { loadOfWorkouts, loadOfRoutine, sessionLoad } from './muscles.js'
import { plannedWeeklySets } from './weekly-sets.js'
import { plateausOf } from './plateaus.js'
import { workoutRows, WORKOUT_COLUMNS } from './export-csv.js'
import { buildPlanBundle, parsePlan } from './plan-share.js'
import { routineLinkBundle, readRoutineBundle } from './routine-link.js'
import { performanceTrend } from './deload-cycle.js'
import { exerciseHistory, bestSetFor } from './exercise-history.js'
import { previewRule } from './rule-preview.js'

const BENCH = '0025'
const SQUAT = '0043'
const work = (w, r, done = true) => ({ w, r, done })
const day = (d, entries, extra = {}) => ({ id: d, d, start: Date.parse(d + 'T10:00:00'), end: Date.parse(d + 'T11:00:00'), entries, ...extra })
const state = (workouts = [], routines = []) => ({ unit: 'kg', exWeights: {}, bodyweight: [], workouts, routines })

describe('blockOf and isRecoveryBlockEntry', () => {
  it('reads the two blocks and nothing else; absent is the main work', () => {
    expect(BLOCKS).toEqual(['mobility', 'cooldown'])
    expect(blockOf({ block: 'mobility' })).toBe('mobility')
    expect(blockOf({ block: 'cooldown' })).toBe('cooldown')
    expect(blockOf({})).toBe(null)
    expect(blockOf({ block: 'main' })).toBe(null)
    expect(blockOf({ block: 'warmup' })).toBe(null)
    expect(blockOf(null)).toBe(null)
  })
  it('a saved entry carries it on itself, or on the target it was built from', () => {
    expect(isRecoveryBlockEntry({ id: BENCH, block: 'cooldown' })).toBe(true)
    expect(isRecoveryBlockEntry({ id: BENCH, target: { block: 'mobility' } })).toBe(true)
    expect(isRecoveryBlockEntry({ id: BENCH, sets: [] })).toBe(false)
  })
})

describe('the routine editor', () => {
  it('marks a whole superset and moves it to its block: mobility first, cool-down last', () => {
    const ex = [{ id: 'a' }, { id: 'b', sg: 's1' }, { id: 'c', sg: 's1' }, { id: 'd' }]
    const at = setUnitBlock(ex, 2, 'cooldown')
    expect(ex.map(e => e.id)).toEqual(['a', 'd', 'b', 'c'])
    expect(ex.map(e => e.block || null)).toEqual([null, null, 'cooldown', 'cooldown'])
    expect(at).toBe(3)
    setUnitBlock(ex, 1, 'mobility')
    expect(ex.map(e => e.id)).toEqual(['d', 'a', 'b', 'c'])
    expect(ex[0].block).toBe('mobility')
  })
  it('back to the main work drops the field and keeps the order otherwise stable', () => {
    const ex = [{ id: 'm', block: 'mobility' }, { id: 'a' }, { id: 'z', block: 'cooldown' }]
    setUnitBlock(ex, 0, null)
    expect(ex).toEqual([{ id: 'm' }, { id: 'a' }, { id: 'z', block: 'cooldown' }])
    setUnitBlock(ex, 2, 'nonsense')
    expect('block' in ex[2]).toBe(false)
  })
  it('heads each run of a part, by index; the main work only once there is a block to tell it from', () => {
    const list = [{ block: 'mobility' }, { block: 'mobility' }, {}, { block: 'cooldown' }, {}, { block: 'cooldown' }]
    expect([...blockRuns(list)]).toEqual([[0, 'mobility'], [2, 'main'], [3, 'cooldown'], [4, 'main'], [5, 'cooldown']])
    expect([...blockRuns([{}, { block: 'cooldown' }])]).toEqual([[0, 'main'], [1, 'cooldown']])
    expect(blockRuns([{}, {}]).size).toBe(0)
  })
})

describe('a session built from the routine', () => {
  const routine = {
    id: 'r1', prog: 'linear',
    ex: [
      { id: SQUAT, sets: 2, reps: 10, weight: 20, block: 'mobility', warmupSets: 2 },
      { id: BENCH, sets: 3, reps: 5, weight: 60 },
    ],
  }
  const done = day('2026-11-01', [
    { id: SQUAT, rid: 'r1', block: 'mobility', target: { ...routine.ex[0] }, sets: [work(20, 10), work(20, 10)] },
    { id: BENCH, rid: 'r1', target: { id: BENCH, sets: 3, reps: 5, weight: 60 }, sets: [work(60, 5), work(60, 5), work(60, 5)] },
  ], { routineIds: ['r1'], routineId: 'r1' })

  it('carries the block onto the entry, at the routine’s own numbers: no prescription, no warm-ups', () => {
    const [mob, bench] = buildSessionEntries(state([done], [routine]), routine, { day: '2026-11-03' })
    expect(mob.block).toBe('mobility')
    expect(mob.plan.kind).toBe('off')
    expect(mob.sets.every(s => s.w === 20 && s.r === 10 && !s.warmup && s.phase !== 'warmup')).toBe(true)
    expect(mob.sets).toHaveLength(2)
    expect(bench.block).toBeUndefined()
    expect(bench.target.weight).toBeGreaterThan(60)
  })
  it('an exercise swapped into the block stays in it, with or without its routine', () => {
    const S = state([done], [routine])
    expect(buildSessionEntry(S, BENCH, { id: BENCH, sets: 1, reps: 10, block: 'mobility' }, routine, null).block).toBe('mobility')
    expect(buildSessionEntry(S, BENCH, { id: BENCH, sets: 1, reps: 10, block: 'cooldown' }, null, null).block).toBe('cooldown')
  })
  it('has no progression to preview', () => {
    const S = state([done], [routine])
    expect(previewRule(S, routine.ex[0], routine, { today: '2026-11-03' })).toEqual([])
    expect(previewRule(S, routine.ex[1], routine, { today: '2026-11-03' }).length).toBeGreaterThan(0)
  })
  it('keeps it when the workout is saved', () => {
    const active = { id: 'w', d: '2026-11-03', start: 1, routineIds: ['r1'], entries: [
      { id: SQUAT, block: 'mobility', target: { id: SQUAT }, sets: [work(20, 10)] },
      { id: BENCH, target: { id: BENCH }, sets: [work(60, 5)] },
    ] }
    const saved = buildCompletedWorkout(active, { end: 2 })
    expect(saved.entries[0].block).toBe('mobility')
    expect('block' in saved.entries[1]).toBe(false)
  })
})

describe('kept out of training, the way warm-ups are', () => {
  const mob = (sets, extra = {}) => ({ id: BENCH, block: 'mobility', sets, ...extra })
  const real = sets => ({ id: BENCH, sets })

  it('volume', () => {
    expect(workoutVolume(day('2026-11-01', [mob([work(100, 10)]), real([work(50, 2)])]))).toBe(100)
  })
  it('progression and last time', () => {
    const w1 = day('2026-11-01', [real([work(60, 5)])])
    const w2 = day('2026-11-03', [mob([work(100, 5)])])
    expect(entryExcluded(w2, w2.entries[0])).toBe(true)
    const S = state([w1, w2])
    expect(lastEntryFor(S, BENCH).d).toBe('2026-11-01')
    expect(sessionsFor(S, BENCH, { id: BENCH, sets: 1, reps: 5 }).map(s => s.d)).toEqual(['2026-11-01'])
  })
  it('the statistics, even in a deload routine’s workout', () => {
    const ws = [day('2026-11-01', [{ ...mob([work(20, 10)]), rid: 'r1', noProg: true }, { ...real([work(60, 5)]), rid: 'r1', noProg: true }])]
    const out = countedWorkouts(ws, [{ id: 'r1', excludeFromProgression: true }])
    expect(out[0].entries).toHaveLength(1)
    expect(out[0].entries[0].block).toBeUndefined()
  })
  it('records, PRs and 1RM', () => {
    const H = state([day('2026-11-01', [real([work(60, 5)])]), day('2026-11-02', [mob([work(200, 5)])])])
    expect(bestWeightFor(H, BENCH)).toBe(60)
    expect(best1RM(H, BENCH, 'epley').w).toBe(60)
    expect(e1rmSeries(H, BENCH, 'epley')).toHaveLength(1)
    const base = recordBaseline(H, BENCH, { formula: 'epley' })
    expect(base.points.map(p => [p.w, p.r])).toEqual([[60, 5]])
    expect(sessionPrs(H, [mob([work(300, 5)])]).prs).toEqual([])
    expect(sessionPrs(H, [real([work(300, 5)])]).prs).toEqual([BENCH])
    expect(entryRecords(mob([work(300, 5)]), base, 'epley')).toEqual([[]])
    expect(entryRecords(real([work(300, 5)]), base, 'epley')[0].length).toBeGreaterThan(0)
  })
  it('the exercise’s history lists the session, but its best, curve and volume are training only', () => {
    const S = state([day('2026-11-01', [real([work(60, 5)])]), day('2026-11-03', [mob([work(80, 5)])])])
    const h = exerciseHistory(S, BENCH)
    expect(h.total).toBe(2)
    expect(h.best).toBe(60)
    expect(h.prId).toBe('2026-11-01')
    expect(h.points.map(p => p.d)).toEqual(['2026-11-01'])
    expect(h.sessions[0]).toMatchObject({ d: '2026-11-03', block: 'mobility', volume: null })
    expect(bestSetFor(S, BENCH).d).toBe('2026-11-01')
  })
  it('the performance trend a deload is offered on', () => {
    const today = '2026-11-28'
    const ws = [
      day('2026-11-05', [real([work(100, 5)]), { id: SQUAT, sets: [work(100, 5)] }]),
      day('2026-11-20', [mob([work(140, 5)]), real([work(90, 5)]), { id: SQUAT, sets: [work(90, 5)] }]),
    ]
    expect(performanceTrend({ workouts: ws }, today).down).toBe(2)
  })
  it('muscle balance, weekly sets and the routine’s planned load', () => {
    const ws = [day('2026-11-01', [mob([work(20, 10), work(20, 10)])])]
    expect(loadOfWorkouts(ws)).toEqual({})
    expect(sessionLoad(ws[0].entries)).toEqual({ done: {}, planned: {} })
    expect(loadOfRoutine({ ex: [{ id: BENCH, sets: 3, block: 'cooldown' }] })).toEqual({})
    const r = { id: 'r', ex: [{ id: BENCH, sets: 3, block: 'cooldown' }] }
    expect(plannedWeeklySets({ routines: [r], week: { 1: ['r'] }, quiz: { goal: 'muscle' } }).every(x => x.sets === 0)).toBe(true)
  })
  it('recovery: not a trained day, and fatigue only at the warm-up floor', () => {
    const now = Date.parse('2026-11-02T10:00:00')
    const ws = [day('2026-11-01', [mob([work(60, 10)])])]
    expect(Object.values(strengthOf(ws, now)).every(v => v === 0.5)).toBe(true)
    const asWarmup = [day('2026-11-01', [{ id: BENCH, sets: [{ ...work(60, 10), phase: 'warmup' }] }])]
    expect(fatigueOf(ws, now)).toEqual(fatigueOf(asWarmup, now))
    expect(FATIGUE_RIR_FLOOR_WEIGHT).toBeLessThan(1)
  })
  it('plateaus: a slot in a block is never listed', () => {
    const routine = { id: 'r1', prog: 'linear', ex: [{ id: BENCH, sets: 1, reps: 5, weight: 60, block: 'cooldown' }] }
    const miss = d => day(d, [{ id: BENCH, rid: 'r1', target: { sets: 1, reps: 5, weight: 60 }, sets: [work(60, 3)] }])
    const S = state([miss('2026-11-01'), miss('2026-11-03'), miss('2026-11-05'), miss('2026-11-07')], [routine])
    expect(plateausOf(S)).toEqual([])
    expect(plateausOf({ ...S, routines: [{ ...routine, ex: [{ ...routine.ex[0], block: undefined }] }] }).length).toBe(1)
  })
  it('the CSV export writes its sets as warm-ups, so other apps keep them out too', () => {
    const S = state([day('2026-11-01', [mob([work(20, 10)]), real([work(60, 5)])])])
    const col = WORKOUT_COLUMNS.indexOf('set_type')
    expect(workoutRows(S).map(r => r[col])).toEqual(['warmup', 'normal'])
  })
})

describe('sharing a routine', () => {
  const routine = { id: 'r1', name: 'Push', ex: [{ id: BENCH, sets: 2, reps: 10, block: 'mobility' }, { id: SQUAT, sets: 3, reps: 5 }] }
  it('a plan file keeps the block and drops a value it does not know', () => {
    const file = buildPlanBundle(state([], [routine]), 'p')
    expect(file.routines[0].ex.map(e => e.block)).toEqual(['mobility', undefined])
    const back = parsePlan(file, 'kg')
    expect(back.routines[0].ex.map(e => e.block)).toEqual(['mobility', undefined])
    const odd = parsePlan({ ...file, routines: [{ ...file.routines[0], ex: [{ ...file.routines[0].ex[0], block: 'yoga' }] }] }, 'kg')
    expect('block' in odd.routines[0].ex[0]).toBe(false)
  })
  it('a routine link keeps it too', () => {
    const bundle = routineLinkBundle(state([], [routine]), routine)
    expect(readRoutineBundle(bundle, 'kg').routines[0].ex[0].block).toBe('mobility')
  })
})
