import { describe, it, expect } from 'vitest'
import { previewRule, previewText } from './rule-preview.js'
import { EXDB, isAssisted } from './exercises.js'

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

  it('writes each session as weight and reps, sets × reps when they are all the same', () => {
    expect(previewText([{ weight: 100, aims: [5, 5, 5] }, { weight: 102.5, aims: [8, 8, 8, 6] }], 'kg'))
      .toBe('3 × 5 @ 100 → 8/8/8/6 @ 102.5 kg')
    expect(previewText([{ weight: 0, aims: [10, 10] }], 'kg')).toBe('2 × 10')
    expect(previewText([], 'kg')).toBe('')
  })
})
