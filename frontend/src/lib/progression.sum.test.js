import { describe, it, expect } from 'vitest'
import { nextPrescription, sumTargetOf, plannedOf, planChanged, POLICIES, POLICIES_FOR, POLICY_NAME, POLICY_DESC, DELOAD_AFTER } from './progression.js'
import { buildSessionEntries } from './session-start.js'
import { isWarmupRow } from './workout-model.js'
import { EXDB, isAssisted } from './exercises.js'

// Sum of reps (round 2, N9): the reps of the work sets add up to one total, and the weight goes
// up once that total is reached, however the reps fall across the sets.
const LIFT = EXDB.find(e => e.bp !== 'cardio' && !['upper legs', 'lower legs', 'back', 'hips', 'glutes'].includes(e.bp) && !['body weight', 'band', 'resistance band'].includes(e.eq) && !isAssisted(e.id)).id
const cfg = { id: LIFT, sets: 3, reps: 10, weight: 60, inc: 2.5, mode: 'reps', prog: 'sum' }
const routine = { id: 'r', name: 'A', ex: [cfg] }
const work = rows => rows.filter(s => !isWarmupRow(s))

let day = 0
// One session built from the routine, the work sets lifted for `reps` (one number per set).
function train(st, reps, r = routine) {
  const [entry] = buildSessionEntries(st, r)
  let k = -1
  const done = entry.sets.map(s => { if (isWarmupRow(s)) return { ...s, done: true }; k++; return { ...s, r: reps[k] ?? s.r, done: true } })
  day++
  const w = { d: `2026-02-${String(day).padStart(2, '0')}`, routineId: r.id, entries: [{ ...entry, rid: r.id, sets: done }] }
  return { st: { ...st, workouts: [...st.workouts, w] }, entry }
}
const fresh = () => { day = 0; return { unit: 'kg', workouts: [], exWeights: {}, routines: [routine] } }
const weightOf = entry => work(entry.sets)[0].w

describe('sum of reps on bodyweight work with nothing added', () => {
  const PUSH = EXDB.find(e => e.eq === 'body weight' && !isAssisted(e.id) && e.bp !== 'cardio').id
  const bw = { id: PUSH, sets: 3, reps: 10, weight: 0, mode: 'reps', prog: 'sum', bodyweight: true }
  const bwRoutine = { id: 'b', name: 'B', ex: [bw] }
  const start = () => { day = 0; return { unit: 'kg', workouts: [], exWeights: {}, routines: [bwRoutine] } }
  const repsOf = entry => work(entry.sets).map(s => s.r)

  it('climbs only once the total is reached, however the reps fall', () => {
    const aimed = { ...bw, sumReps: 36 }
    const r = { ...bwRoutine, ex: [aimed] }
    let { st } = train({ ...start(), routines: [r] }, [10, 10, 10], r)
    // Every set hit 10, but 30 is short of 36: the same target again.
    const held = buildSessionEntries(st, r)[0]
    expect(repsOf(held)).toEqual([10, 10, 10])
    expect(held.plan.why).toEqual(['Bodyweight: your sets added up to {0} of {1} reps. Same target again.', 30, 36])
    ;({ st } = train(st, [14, 12, 10], r))
    expect(repsOf(buildSessionEntries(st, r)[0])).toEqual([11, 11, 11])
  })

  it('the total moves up with the prescription, so the same 36 reps do not climb it for ever', () => {
    const aimed = { ...bw, sumReps: 36 }
    const r = { ...bwRoutine, ex: [aimed] }
    let { st } = train({ ...start(), routines: [r] }, [12, 12, 12], r)
    expect(repsOf(buildSessionEntries(st, r)[0])).toEqual([11, 11, 11])
    // Now 3 x 11 with the same 6 reps over it: 39. Another 36 is short of that.
    ;({ st } = train(st, [12, 12, 12], r))
    const held = buildSessionEntries(st, r)[0]
    expect(repsOf(held)).toEqual([11, 11, 11])
    expect(held.plan.why).toEqual(['Bodyweight: your sets added up to {0} of {1} reps. Same target again.', 36, 39])
    ;({ st } = train(st, [13, 13, 13], r))
    expect(repsOf(buildSessionEntries(st, r)[0])).toEqual([12, 12, 12])
  })

  it('with no total set, the total is the prescription itself as it climbs', () => {
    let { st } = train(start(), [10, 10, 10], bwRoutine)
    expect(repsOf(buildSessionEntries(st, bwRoutine)[0])).toEqual([11, 11, 11])
    ;({ st } = train(st, [11, 11, 10], bwRoutine))
    expect(repsOf(buildSessionEntries(st, bwRoutine)[0])).toEqual([11, 11, 11])
  })

  it('counts an uneven session that reaches the total as done', () => {
    const { st } = train(start(), [12, 10, 8], bwRoutine)
    expect(repsOf(buildSessionEntries(st, bwRoutine)[0])).toEqual([11, 11, 11])
  })
})

describe('sum of reps is a policy like the others', () => {
  it('is offered for rep work with a name, an explanation and the usual deload', () => {
    expect(POLICIES).toContain('sum')
    expect(POLICIES_FOR.reps).toContain('sum')
    expect(POLICIES_FOR.time).not.toContain('sum')
    expect(POLICY_NAME.sum).toBe('Sum of reps')
    expect(POLICY_DESC.sum).toMatch(/total/)
    expect(DELOAD_AFTER.sum).toBe(3)
  })

  it('aims at the total it is given, or at sets × reps without one', () => {
    expect(sumTargetOf(cfg)).toBe(30)
    expect(sumTargetOf({ ...cfg, sumReps: 36 })).toBe(36)
    expect(sumTargetOf({ ...cfg, sumReps: 0 })).toBe(30)
    expect(sumTargetOf({ ...cfg, sumReps: 'x' })).toBe(30)
    expect(sumTargetOf({ sets: 0, reps: 0 })).toBe(1)
  })

  it('stamps the total as part of the plan, and only when one is set', () => {
    expect(plannedOf({ ...cfg, sumReps: 36 })).toMatchObject({ sets: 3, reps: 10, sumReps: 36 })
    expect('sumReps' in plannedOf(cfg)).toBe(false)
    expect(planChanged(plannedOf({ ...cfg, sumReps: 36 }), { ...cfg, sumReps: 40 })).toBe(true)
    expect(planChanged(plannedOf(cfg), cfg)).toBe(false)
  })
})

describe('the weight follows the total', () => {
  it('goes up once the sets add up to the total, even with a short last set', () => {
    let st = fresh()
    st = train(st, [12, 10, 8]).st
    const next = nextPrescription(st, cfg, routine)
    expect(next).toMatchObject({ policy: 'sum', kind: 'up', weight: 62.5 })
    expect(next.why).toEqual(['Your sets added up to {0} reps, the target was {1}. {2} {3} more.', 30, 30, 2.5, 'kg'])
    expect(weightOf(train(st, []).entry)).toBe(62.5)
  })

  it('holds the weight when the total falls short, and says how far', () => {
    let st = fresh()
    st = train(st, [10, 9, 8]).st
    const next = nextPrescription(st, cfg, routine)
    expect(next).toMatchObject({ kind: 'hold', weight: 60 })
    expect(next.why).toEqual(['Your sets added up to {0} of {1} reps. Same weight again ({2} of {3} to go).', 27, 30, 2, 3])
  })

  it('counts a bigger total at the same weight as progress, not a stall', () => {
    let st = fresh()
    st = train(st, [10, 9, 7]).st
    st = train(st, [10, 9, 8]).st
    st = train(st, [10, 10, 8]).st
    const next = nextPrescription(st, cfg, routine)
    expect(next).toMatchObject({ kind: 'hold', weight: 60 })
    expect(next.why).toEqual(['Your sets added up to {0} of {1} reps, more than before. Same weight again.', 28, 30])
  })

  it('deloads after three short sessions that did not grow the total', () => {
    let st = fresh()
    for (let i = 0; i < 3; i++) st = train(st, [10, 9, 8]).st
    const next = nextPrescription(st, cfg, routine)
    expect(next.kind).toBe('deload')
    expect(next.weight).toBeLessThan(60)
  })

  it('reads the total off the planned sets only, so an extra set does not buy the raise', () => {
    let st = fresh()
    const r = train(st, [10, 9, 8])
    // A fourth set added on the day, outside the plan.
    const w = r.st.workouts.at(-1)
    const e = w.entries[0]
    const extra = { ...work(e.sets)[0], r: 10, done: true }
    st = { ...r.st, workouts: [{ ...w, entries: [{ ...e, sets: [...e.sets, extra] }] }] }
    expect(nextPrescription(st, cfg, routine).kind).toBe('hold')
  })

  it('aims at a larger total when one is set', () => {
    const big = { ...cfg, sumReps: 36 }
    const rb = { ...routine, ex: [big] }
    let st = { ...fresh(), routines: [rb] }
    st = train(st, [12, 11, 10], rb).st
    expect(nextPrescription(st, big, rb)).toMatchObject({ kind: 'hold', weight: 60 })
    st = train(st, [13, 12, 11], rb).st
    expect(nextPrescription(st, big, rb)).toMatchObject({ kind: 'up', weight: 62.5 })
  })
})
