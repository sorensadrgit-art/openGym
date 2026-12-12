import { describe, it, expect } from 'vitest'
import { previewRule, previewText, previewLine } from './rule-preview.js'
import { EXDB, isAssisted } from './exercises.js'
import { weekKey } from './format.js'
import { withExUnit } from './ex-unit.js'

// N10: what a progression rule does over the next sessions if every rep is done, built the way the
// app builds a session, so each rule reads back what it stamped.
const LIFT = EXDB.find(e => e.bp !== 'cardio' && !['upper legs', 'lower legs', 'back', 'hips', 'glutes'].includes(e.bp) && !['body weight', 'band', 'resistance band'].includes(e.eq) && !isAssisted(e.id)).id
const base = { id: LIFT, sets: 3, reps: 5, weight: 100, inc: 2.5, mode: 'reps' }
const S = () => ({ unit: 'kg', workouts: [], exWeights: {}, routines: [] })
const today = '2026-03-02'
const line = out => out.map(s => `${s.weight}:${s.aims.join(',')}`)

describe('previewRule', () => {
  it('walks linear progression up one step a session from the plan', () => {
    const cfg = { ...base, prog: 'linear' }
    const out = previewRule(S(), cfg, { id: 'r', ex: [cfg] }, { today })
    expect(line(out)).toEqual(['100:5,5,5', '102.5:5,5,5', '105:5,5,5', '107.5:5,5,5'])
    expect(out[1].kind).toBe('up')
  })

  it('climbs the reps before the weight under double progression', () => {
    const cfg = { ...base, prog: 'double', reps: 10, repsMin: 8, weight: 60 }
    const out = previewRule(S(), cfg, { id: 'r', ex: [cfg] }, { today, sessions: 5 })
    expect(line(out)).toEqual(['60:10,10,10', '62.5:8,8,8', '62.5:9,9,9', '62.5:10,10,10', '65:8,8,8'])
  })

  it('starts from the lifter’s own history, not the plan', () => {
    const cfg = { ...base, prog: 'linear' }
    const st = S()
    st.workouts = [{ d: '2026-02-27', routineId: 'r', entries: [{ id: LIFT, rid: 'r', target: { sets: 3, reps: 5, weight: 110 }, sets: [5, 5, 5].map(r => ({ w: 110, r, done: true })) }] }]
    const out = previewRule(st, cfg, { id: 'r', ex: [cfg] }, { today, sessions: 2 })
    expect(line(out)).toEqual(['112.5:5,5,5', '115:5,5,5'])
    // Nothing of the preview is written back.
    expect(st.workouts).toHaveLength(1)
  })

  it('previews nothing for a rule that does not move the plan, or for work that is not reps', () => {
    expect(previewRule(S(), { ...base, prog: 'off' }, { id: 'r' }, { today })).toEqual([])
    expect(previewRule(S(), { ...base, mode: 'time', sec: 30, prog: 'time' }, { id: 'r' }, { today })).toEqual([])
  })

  it('meets a sum-of-reps total above sets × reps, so the forecast never deloads', () => {
    const cfg = { ...base, prog: 'sum', reps: 10, weight: 60, sumReps: 36 }
    const out = previewRule(S(), cfg, { id: 'r', ex: [cfg] }, { today, sessions: 4 })
    expect(out.map(s => s.kind)).not.toContain('deload')
    expect(out.at(-1).weight).toBeGreaterThan(60)
  })

  it('keeps climbing an unloaded bodyweight sum: the total rises with the reps it asks', () => {
    const PUSH = EXDB.find(e => e.eq === 'body weight' && !isAssisted(e.id) && e.bp !== 'cardio').id
    const cfg = { id: PUSH, sets: 3, reps: 10, weight: 0, mode: 'reps', prog: 'sum', bodyweight: true, sumReps: 36 }
    const out = previewRule(S(), cfg, { id: 'r', ex: [cfg] }, { today, sessions: 4 })
    expect(line(out)).toEqual(['0:10,10,10', '0:11,11,11', '0:12,12,12', '0:13,13,13'])
  })

  it('meets the total on a per-side lift too, both sides counted done', () => {
    const cfg = { ...base, prog: 'sum', reps: 10, weight: 60, sumReps: 36, side: true }
    const out = previewRule(S(), cfg, { id: 'r', ex: [cfg] }, { today, sessions: 4 })
    expect(out.map(s => s.weight)).toEqual([60, 62.5, 65, 67.5])
  })

  it('reads each simulated session on its own day: a deload week ahead shows as one', () => {
    const cfg = { ...base, prog: 'linear' }
    // Sessions on 2, 4, 6, 8 and 10 March; the week of 9 March is a deload week of your own.
    const st = { ...S(), deloadCycle: { extra: [weekKey('2026-03-09')] } }
    const out = previewRule(st, cfg, { id: 'r', ex: [cfg] }, { today, sessions: 5 })
    expect(out.slice(0, 4).map(s => s.kind)).not.toContain('deloadweek')
    expect(out[4].kind).toBe('deloadweek')
    expect(out[4].aims.length).toBeLessThan(3)
  })

  it('follows the gym of an exercise kept per gym, the simulated sessions included', () => {
    const cfg = { ...base, prog: 'linear' }
    const at = (gym, w, d) => ({ d, gym: { id: gym, name: gym }, routineId: 'r', entries: [{ id: LIFT, rid: 'r', target: { sets: 3, reps: 5, weight: w }, sets: [5, 5, 5].map(r => ({ w, r, done: true })) }] })
    const st = { ...S(), activeEquipId: 'home', exGym: { [LIFT]: { split: true } },
      workouts: [at('big', 110, '2026-02-26'), at('home', 50, '2026-02-27')] }
    const out = previewRule(st, cfg, { id: 'r', ex: [cfg] }, { today, sessions: 3 })
    expect(line(out)).toEqual(['52.5:5,5,5', '55:5,5,5', '57.5:5,5,5'])
  })

  it('writes each session as weight and reps, sets × reps when they are all the same', () => {
    expect(previewText([{ weight: 100, aims: [5, 5, 5] }, { weight: 102.5, aims: [8, 8, 8, 6] }], 'kg'))
      .toBe('3 × 5 @ 100 → 8/8/8/6 @ 102.5 kg')
    expect(previewText([{ weight: 0, aims: [10, 10] }], 'kg')).toBe('2 × 10')
    expect(previewText([], 'kg')).toBe('')
  })
})

describe('previewLine', () => {
  it('reads a draft typed in the exercise’s own unit and shows the sessions in it', () => {
    // Profile in kg, this lift pinned to pounds: the sheet's draft says 225 lb, a 5 lb step.
    const st = { ...S(), exUnit: withExUnit({}, LIFT, 'lb', 1) }
    const draft = { ...base, prog: 'linear', weight: 225, inc: 5 }
    const text = previewLine(st, draft, { id: 'r', ex: [draft] }, { today, sessions: 3 })
    expect(text).toBe('3 × 5 @ 225 → 3 × 5 @ 230 → 3 × 5 @ 235 lb')
  })

  it('is the plain preview when the exercise reads in the profile’s unit', () => {
    const cfg = { ...base, prog: 'linear' }
    expect(previewLine(S(), cfg, { id: 'r', ex: [cfg] }, { today, sessions: 2 })).toBe('3 × 5 @ 100 → 3 × 5 @ 102.5 kg')
  })
})
