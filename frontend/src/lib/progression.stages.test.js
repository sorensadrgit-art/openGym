import { describe, it, expect } from 'vitest'
import { nextPrescription, stagesOf, stageSettingsOf, STAGE_SCHEMES, POLICIES, POLICIES_FOR, POLICY_NAME, POLICY_DESC, DELOAD_AFTER, deloadTo } from './progression.js'
import { buildSessionEntries } from './session-start.js'
import { previewRule } from './rule-preview.js'
import { isWarmupRow } from './workout-model.js'
import { EXDB, isAssisted } from './exercises.js'

// Set-scheme stages on a miss (N14, the GZCLP idea): the weight climbs while every rep is done; a
// missed session keeps the weight and moves to the next scheme (5 × 3, then 6 × 2, then 10 × 1);
// a miss on the last one starts the first scheme again, lighter. Where the lift stands is stamped
// on each session's target (`target.stage`), like undulating's day, so nothing is stored anywhere.
const LIFT = EXDB.find(e => e.bp !== 'cardio' && !['upper legs', 'lower legs', 'back', 'hips', 'glutes'].includes(e.bp) && !['body weight', 'band', 'resistance band'].includes(e.eq) && !isAssisted(e.id)).id
const cfg = { id: LIFT, sets: 5, reps: 3, weight: 100, inc: 2.5, mode: 'reps', prog: 'stages' }
const routine = { id: 'r', name: 'A', ex: [cfg] }
const work = rows => rows.filter(s => !isWarmupRow(s))

let day = 0
// One session built from the routine; `reps` per work set (missing ones keep their aim), all done.
function train(st, reps = [], r = routine) {
  const [entry] = buildSessionEntries(st, r)
  let k = -1
  const done = entry.sets.map(s => { if (isWarmupRow(s)) return { ...s, done: true }; k++; return { ...s, r: reps[k] ?? s.r, done: true } })
  day++
  const w = { d: `2026-02-${String(day).padStart(2, '0')}`, routineId: r.id, entries: [{ ...entry, rid: r.id, sets: done }] }
  return { st: { ...st, workouts: [...st.workouts, w] }, entry }
}
const fresh = (r = routine) => { day = 0; return { unit: 'kg', workouts: [], exWeights: {}, routines: [r] } }
const shape = entry => ({ weight: work(entry.sets)[0].w, reps: work(entry.sets).map(s => s.r) })
const next = (st, r = routine) => buildSessionEntries(st, r)[0]
const miss = n => [...Array(n - 1).fill(99), 0]

describe('stages is a policy like the others', () => {
  it('is offered for rep work, with a name and an explanation, and no stall deload', () => {
    expect(POLICIES).toContain('stages')
    expect(POLICIES_FOR.reps).toContain('stages')
    expect(POLICIES_FOR.time).not.toContain('stages')
    expect(POLICY_NAME.stages).toBeTruthy()
    expect(POLICY_DESC.stages).toMatch(/stage/)
    // A miss is a planned move to the next stage, not a stall to count toward a deload.
    expect(DELOAD_AFTER.stages).toBeUndefined()
  })

  it('runs the GZCLP T1 schemes unless the slot has its own', () => {
    expect(stagesOf(cfg)).toEqual([{ sets: 5, reps: 3 }, { sets: 6, reps: 2 }, { sets: 10, reps: 1 }])
    expect(STAGE_SCHEMES.t2).toEqual([{ sets: 3, reps: 10 }, { sets: 3, reps: 8 }, { sets: 3, reps: 6 }])
    expect(stagesOf({ ...cfg, stages: STAGE_SCHEMES.t2 })).toEqual(STAGE_SCHEMES.t2)
    // Anything that does not read as a list of schemes falls back to the default.
    expect(stagesOf({ ...cfg, stages: [{ sets: 5, reps: 3 }] })).toEqual(STAGE_SCHEMES.t1)
    expect(stagesOf({ ...cfg, stages: [{ sets: 0, reps: 3 }, { sets: 6, reps: 2 }] })).toEqual(STAGE_SCHEMES.t1)
    expect(stagesOf({ ...cfg, stages: 'x' })).toEqual(STAGE_SCHEMES.t1)
  })

  it('keeps a slot’s own schemes worth saving, and nothing for the default', () => {
    expect(stageSettingsOf(cfg)).toBeNull()
    expect(stageSettingsOf({ ...cfg, stages: STAGE_SCHEMES.t1 })).toBeNull()
    expect(stageSettingsOf({ ...cfg, stages: STAGE_SCHEMES.t2 })).toEqual(STAGE_SCHEMES.t2)
    expect(stageSettingsOf({ ...cfg, stages: [{ sets: 0, reps: 1 }] })).toBeNull()
  })
})

describe('the stages of one lift', () => {
  it('starts at the first stage, and stamps it on the session', () => {
    const { entry } = train(fresh())
    expect(shape(entry)).toEqual({ weight: 100, reps: [3, 3, 3, 3, 3] })
    expect(entry.target).toMatchObject({ sets: 5, reps: 3, stage: 0 })
  })

  it('builds the stage’s sets and reps, whatever sets and reps the slot was written with', () => {
    // Picked for the whole routine, on a slot written as 3 × 8.
    const plain = { ...cfg, sets: 3, reps: 8, prog: undefined }
    const r = { ...routine, prog: 'stages', ex: [plain] }
    let { st, entry } = train(fresh(r), [], r)
    expect(shape(entry)).toEqual({ weight: 100, reps: [3, 3, 3, 3, 3] })
    ;({ st } = train(st, miss(5), r))
    expect(shape(next(st, r))).toEqual({ weight: 102.5, reps: [2, 2, 2, 2, 2, 2] })
  })

  it('adds weight at the same stage while every rep is done', () => {
    let { st } = train(fresh())
    const p = nextPrescription(st, cfg, routine)
    expect(p).toMatchObject({ policy: 'stages', kind: 'up', weight: 102.5, stage: 0, sets: 5, reps: 3 })
    expect(p.why).toEqual(['Every rep last time. {0} {1} more.', 2.5, 'kg'])
    expect(shape(next(st))).toEqual({ weight: 102.5, reps: [3, 3, 3, 3, 3] })
  })

  it('moves to the next stage at the same weight after a miss, and on to the last', () => {
    let { st } = train(fresh(), miss(5))
    const p = nextPrescription(st, cfg, routine)
    expect(p).toMatchObject({ kind: 'hold', weight: 100, stage: 1, sets: 6, reps: 2 })
    expect(p.why).toEqual(['Missed reps. Same weight, next stage: {0} × {1}.', 6, 2])
    const second = next(st)
    expect(shape(second)).toEqual({ weight: 100, reps: [2, 2, 2, 2, 2, 2] })
    expect(second.target).toMatchObject({ sets: 6, reps: 2, stage: 1 })
    ;({ st } = train(st, miss(6)))
    expect(shape(next(st))).toEqual({ weight: 100, reps: Array(10).fill(1) })
  })

  it('adds weight at a later stage too, and stays there', () => {
    let { st } = train(fresh(), miss(5))
    ;({ st } = train(st))
    expect(nextPrescription(st, cfg, routine)).toMatchObject({ kind: 'up', weight: 102.5, stage: 1 })
    expect(shape(next(st))).toEqual({ weight: 102.5, reps: [2, 2, 2, 2, 2, 2] })
  })

  it('a miss on the last stage starts the first one again, lighter', () => {
    let { st } = train(fresh(), miss(5))
    ;({ st } = train(st, miss(6)))
    ;({ st } = train(st, miss(10)))
    const p = nextPrescription(st, cfg, routine)
    const lighter = deloadTo(100, 2.5)
    expect(lighter).toBeLessThan(100)
    expect(p).toMatchObject({ kind: 'deload', weight: lighter, stage: 0, sets: 5, reps: 3 })
    expect(p.why).toEqual(['Missed reps on the last stage. Back to {0} × {1} at {2} {3}.', 5, 3, lighter, 'kg'])
    const back = next(st)
    expect(shape(back)).toEqual({ weight: lighter, reps: [3, 3, 3, 3, 3] })
    expect(back.target.stage).toBe(0)
  })

  it('runs the slot’s own schemes: the T2 defaults', () => {
    const t2 = { ...cfg, sets: 3, reps: 10, weight: 60, stages: STAGE_SCHEMES.t2 }
    const r = { ...routine, ex: [t2] }
    let { st, entry } = train(fresh(r), [10, 10, 9], r)
    expect(shape(entry)).toEqual({ weight: 60, reps: [10, 10, 10] })
    expect(shape(next(st, r))).toEqual({ weight: 60, reps: [8, 8, 8] })
    ;({ st } = train(st, [8, 8, 7], r))
    expect(shape(next(st, r))).toEqual({ weight: 60, reps: [6, 6, 6] })
    ;({ st } = train(st, [], r))
    expect(shape(next(st, r))).toEqual({ weight: 62.5, reps: [6, 6, 6] })
  })

  it('reads a session from before the switch to this rule as the first stage', () => {
    const st = fresh()
    st.workouts = [{ d: '2026-01-30', routineId: 'r', entries: [{ id: LIFT, rid: 'r', target: { sets: 5, reps: 3, weight: 100 }, planned: { sets: 5, reps: 3, weight: 100 }, sets: [3, 3, 3, 3, 2].map(r => ({ w: 100, r, done: true })) }] }]
    expect(nextPrescription(st, cfg, routine)).toMatchObject({ kind: 'hold', weight: 100, stage: 1, sets: 6, reps: 2 })
  })

  it('starts again at the first stage when the plan changed', () => {
    let { st } = train(fresh(), miss(5))
    const edited = { ...cfg, sets: 4 }
    const p = nextPrescription(st, edited, { ...routine, ex: [edited] })
    expect(p).toMatchObject({ kind: 'hold', weight: 100, stage: 0, sets: 5, reps: 3 })
  })

  it('an RPE cap holds a raise at the same stage, and never blocks the move to the next stage', () => {
    const capped = { ...cfg, maxRpe: 8 }
    const r = { ...routine, ex: [capped] }
    const hard = st => {
      const w = st.workouts.at(-1)
      const e = w.entries[0]
      return { ...st, workouts: [...st.workouts.slice(0, -1), { ...w, entries: [{ ...e, sets: e.sets.map(s => (isWarmupRow(s) ? s : { ...s, rpe: 9.5 })) }] }] }
    }
    let st = hard(train(fresh(r), [], r).st)
    expect(nextPrescription(st, capped, r)).toMatchObject({ kind: 'hold', weight: 100, stage: 0 })
    expect(next(st, r).target.stage).toBe(0)
    st = hard(train(fresh(r), miss(5), r).st)
    expect(nextPrescription(st, capped, r)).toMatchObject({ kind: 'hold', weight: 100, stage: 1, sets: 6, reps: 2 })
  })

  it('previews the climb at the first stage when every rep is done', () => {
    const out = previewRule({ unit: 'kg', workouts: [], exWeights: {}, routines: [] }, cfg, routine, { today: '2026-03-02', sessions: 3 })
    expect(out.map(s => `${s.weight}:${s.aims.join(',')}`)).toEqual(['100:3,3,3,3,3', '102.5:3,3,3,3,3', '105:3,3,3,3,3'])
  })
})

describe('stages and an intensifier', () => {
  it('a rest-pause or drop-set plan leaves the stage\'s sets as they are, so doing them all is a hit', () => {
    const rp = { ...cfg, intensifier: { type: 'restpause', totalReps: 8, restSec: 15 } }
    const r = { id: 'r', name: 'A', ex: [rp] }
    let st = fresh(r)
    const first = next(st, r)
    expect(work(first.sets).map(s => s.r)).toEqual([3, 3, 3, 3, 3])
    st = train(st, [], r).st
    // Every row done: the weight goes up at the same stage.
    expect(shape(next(st, r))).toEqual({ weight: 102.5, reps: [3, 3, 3, 3, 3] })
  })
})
