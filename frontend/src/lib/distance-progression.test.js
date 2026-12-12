// N18: distance steps for carries and sleds, and yards. A carry or a sled is planned in metres
// (`m` on a set and on a target); the "Add distance" rule raises the target by a step once every
// planned set covered it, and holds it when one fell short. Yards are a way of showing and typing
// the same metres, chosen per exercise (`mUnit: 'yd'`), so nothing stored before changes.
import { describe, expect, it } from 'vitest'
import { POLICIES, POLICIES_FOR, POLICY_NAME, POLICY_DESC, policyFor, nextPrescription, readSession, applyPrescription } from './progression.js'
import { buildSessionEntries, plannedConfigOf } from './session-start.js'
import { setLabel, setsRepsOf, exLine, fmtMetres } from './history.js'
import { M_PER_YD, mUnitOf, toLen, fromLen, lenLabel, distanceStepOf, DEFAULT_M_STEP } from './distance.js'
import { previewRule, previewLine } from './rule-preview.js'

const SLED = '4428' // power sled push
const CARRY = '2917' // dumbbell farmers carry

// One logged session per row of metres, each set done, against the target it was built with.
const hist = (rows, target) => ({
  unit: 'kg',
  workouts: rows.map((row, i) => ({
    id: 'w' + i,
    d: '2026-02-0' + (i + 1),
    entries: [{ id: CARRY, target, sets: row.map(m => (m == null ? { m: target.m, w: 32, done: false } : { m, w: 32, done: true })) }]
  }))
})

describe('the distance rule', () => {
  it('is a rule of its own, offered for distance work only', () => {
    expect(POLICIES).toContain('distance')
    expect(POLICIES_FOR.distance).toEqual(['off', 'distance'])
    expect(POLICIES_FOR.reps).not.toContain('distance')
    expect(POLICY_NAME.distance).toBe('Add distance')
    expect(POLICY_DESC.distance).toBeTruthy()
  })

  it('is off unless the exercise picks it, whatever the routine says', () => {
    expect(policyFor({ id: CARRY, mode: 'distance', m: 20 }, { prog: 'linear' })).toBe('off')
    expect(policyFor({ id: CARRY, mode: 'distance', m: 20, prog: 'distance' }, { prog: 'linear' })).toBe('distance')
    // A reps exercise cannot pick it.
    expect(policyFor({ id: CARRY, mode: 'reps', reps: 5, prog: 'distance' })).toBe('off')
  })

  it('reads a session as covered only when every planned set went the distance', () => {
    const target = { mode: 'distance', sets: 2, m: 40 }
    expect(readSession({ id: CARRY, target, sets: [{ m: 40, w: 32, done: true }, { m: 42, w: 32, done: true }] })).toMatchObject({ mode: 'distance', goal: 40, ok: true })
    expect(readSession({ id: CARRY, target, sets: [{ m: 40, w: 32, done: true }, { m: 30, w: 32, done: true }] }).ok).toBe(false)
    expect(readSession({ id: CARRY, target, sets: [{ m: 40, w: 32, done: true }, { m: 40, w: 32, done: false }] }).ok).toBe(false)
    expect(readSession({ id: CARRY, target, sets: [{ m: 40, w: 32, done: true }] }).ok).toBe(false)
  })

  const cfg = { id: CARRY, mode: 'distance', sets: 2, m: 40, weight: 32, prog: 'distance' }
  const T = { mode: 'distance', sets: 2, m: 40 }

  it('starts from the plan with nothing logged', () => {
    expect(nextPrescription({ unit: 'kg', workouts: [] }, cfg).kind).toBe('first')
  })

  it('adds 5 m when every set covered the distance', () => {
    const p = nextPrescription(hist([[40, 40]], T), cfg)
    expect(p).toMatchObject({ policy: 'distance', kind: 'up', m: 45 })
    expect(p.weight).toBeUndefined()
    expect(p.why[0]).toBe('Covered the full distance in every set. Target goes up by {0}.')
    expect(p.why[1]).toBe('5 m')
  })

  it('steps by the exercise’s own step', () => {
    expect(nextPrescription(hist([[40, 40]], T), { ...cfg, inc: 10 }).m).toBe(50)
  })

  it('holds the distance when a set fell short, and never backs off', () => {
    const p = nextPrescription(hist([[40, 30]], T), cfg)
    expect(p).toMatchObject({ kind: 'hold', m: 40 })
    expect(p.why[0]).toBe('A set fell short of the distance last time. Same distance again.')
    const many = nextPrescription(hist([[40, 30], [40, 30], [40, 30], [40, 30]], T), cfg)
    expect(many).toMatchObject({ kind: 'hold', m: 40 })
  })

  it('starts again from a plan whose distance was edited', () => {
    const S = hist([[40, 40]], T)
    S.workouts[0].entries[0].planned = { sets: 2, m: 40, weight: 32 }
    const p = nextPrescription(S, { ...cfg, m: 25 })
    expect(p).toMatchObject({ kind: 'hold', m: 25 })
  })

  it('moves only the metres of rows still to do, warm-ups included', () => {
    const rows = [{ m: 40, w: 16, done: false, warmup: true, phase: 'warmup' }, { m: 40, w: 32, done: true }, { m: 40, w: 32, done: false }]
    const out = applyPrescription(rows, { kind: 'up', m: 45 })
    expect(out.map(s => s.m)).toEqual([45, 40, 45])
    expect(out[2].w).toBe(32)
  })
})

describe('a distance session built and read back', () => {
  const routine = { id: 'r', name: 'Strongman', ex: [{ id: CARRY, mode: 'distance', sets: 2, m: 40, weight: 32, prog: 'distance' }] }
  const state = workouts => ({ unit: 'kg', exWeights: {}, routines: [routine], workouts })
  const logDone = (entry, d, covered) => ({ id: 'w' + d, d, routineId: 'r', entries: [{ ...entry, rid: 'r', sets: entry.sets.map(s => ({ ...s, m: covered ?? s.m, done: true })) }] })

  it('builds the rows and the target at the prescribed distance, and keeps the plan’s', () => {
    const first = buildSessionEntries(state([]), routine)[0]
    expect(first.sets.map(s => s.m)).toEqual([40, 40])
    const second = buildSessionEntries(state([logDone(first, '2026-03-01')]), routine)[0]
    expect(second.sets.map(s => s.m)).toEqual([45, 45])
    expect(second.sets.map(s => s.w)).toEqual([32, 32])
    expect(second.target.m).toBe(45)
    expect(second.planned.m).toBe(40)
    // The settings sheet opens on the plan's distance, not today's.
    expect(plannedConfigOf(second).m).toBe(40)
    const third = buildSessionEntries(state([logDone(first, '2026-03-01'), logDone(second, '2026-03-03')]), routine)[0]
    expect(third.sets.map(s => s.m)).toEqual([50, 50])
    // Short of the new 50: the next one holds there.
    const fourth = buildSessionEntries(state([logDone(first, '2026-03-01'), logDone(second, '2026-03-03'), logDone(third, '2026-03-05', 45)]), routine)[0]
    expect(fourth.sets.map(s => s.m)).toEqual([50, 50])
  })

  it('leaves a carry with no rule as it always was: last time’s metres', () => {
    const off = { ...routine, ex: [{ ...routine.ex[0], prog: undefined }] }
    const first = buildSessionEntries({ ...state([]), routines: [off] }, off)[0]
    const done = { id: 'w1', d: '2026-03-01', routineId: 'r', entries: [{ ...first, rid: 'r', sets: first.sets.map(s => ({ ...s, m: 60, done: true })) }] }
    const next = buildSessionEntries({ ...state([done]), routines: [off] }, off)[0]
    expect(next.sets.map(s => s.m)).toEqual([40, 40])
    expect(next.target.m).toBe(40)
  })
})

describe('yards', () => {
  it('converts metres to yards and back without drifting', () => {
    expect(M_PER_YD).toBe(0.9144)
    expect(toLen(18.288, 'yd')).toBe(20)
    expect(fromLen(20, 'yd')).toBe(18.288)
    expect(toLen(fromLen(25, 'yd'), 'yd')).toBe(25)
    expect(toLen(40, 'm')).toBe(40)
    expect(fromLen(40, 'm')).toBe(40)
    expect(lenLabel('yd')).toBe('yd')
    expect(lenLabel('m')).toBe('m')
  })

  it('is the exercise’s choice, metres when it made none', () => {
    expect(mUnitOf({ mUnit: 'yd' })).toBe('yd')
    expect(mUnitOf({})).toBe('m')
    expect(mUnitOf(null)).toBe('m')
    expect(mUnitOf({ mUnit: 'ft' })).toBe('m')
  })

  it('reads a carry in yards where the exercise says so, and in metres where it does not', () => {
    const cfg = { id: CARRY, mode: 'distance', sets: 3, m: 18.288, weight: 32, mUnit: 'yd' }
    expect(fmtMetres(18.288, 'yd')).toBe('20 yd')
    expect(fmtMetres(40)).toBe('40 m')
    expect(setsRepsOf(cfg)).toBe('3 × 20 yd')
    expect(exLine(cfg, 'lb')).toBe('3 × 20 yd · 32 lb')
    expect(setLabel(CARRY, { m: 22.86, w: 32, done: true }, cfg)).toBe('25 yd · 32')
    // Old data, no choice: metres exactly as before.
    expect(setLabel(CARRY, { m: 40, w: 32, done: true }, { id: CARRY, mode: 'distance', m: 40 })).toBe('40 m · 32')
  })

  it('steps 5 of the unit shown by default', () => {
    expect(DEFAULT_M_STEP).toBe(5)
    expect(distanceStepOf({})).toBe(5)
    expect(distanceStepOf({ mUnit: 'yd' })).toBe(4.572)
    expect(distanceStepOf({ mUnit: 'yd', inc: 9.144 })).toBe(9.144)
  })

  it('raises a carry planned in yards by 5 yards, stored in metres', () => {
    const cfg = { id: SLED, mode: 'distance', sets: 1, m: 18.288, weight: 90, prog: 'distance', mUnit: 'yd' }
    const S = { unit: 'lb', workouts: [{ id: 'a', d: '2026-02-01', entries: [{ id: SLED, target: { mode: 'distance', sets: 1, m: 18.288, mUnit: 'yd' }, sets: [{ m: 18.288, w: 90, done: true }] }] }] }
    const p = nextPrescription(S, cfg)
    expect(p).toMatchObject({ kind: 'up', m: 22.86 })
    expect(p.why[1]).toBe('5 yd')
  })
})

describe('the rule preview for distance work', () => {
  it('walks the distance up a step a session', () => {
    const cfg = { id: CARRY, mode: 'distance', sets: 2, m: 40, weight: 32, prog: 'distance' }
    const S = { unit: 'kg', workouts: [], exWeights: {}, routines: [] }
    const out = previewRule(S, cfg, { id: 'r', ex: [cfg] }, { today: '2026-03-02' })
    expect(out.map(s => s.m)).toEqual([40, 45, 50, 55])
    expect(previewLine(S, cfg, { id: 'r', ex: [cfg] }, { today: '2026-03-02' })).toBe('2 × 40 m → 2 × 45 m → 2 × 50 m → 2 × 55 m')
    expect(previewLine(S, { ...cfg, m: 18.288, mUnit: 'yd' }, { id: 'r', ex: [cfg] }, { today: '2026-03-02' })).toBe('2 × 20 yd → 2 × 25 yd → 2 × 30 yd → 2 × 35 yd')
  })

  it('shows nothing for a carry with no rule', () => {
    const cfg = { id: CARRY, mode: 'distance', sets: 2, m: 40, weight: 32 }
    expect(previewRule({ unit: 'kg', workouts: [] }, cfg, { id: 'r', ex: [cfg] })).toEqual([])
  })
})
