import { describe, it, expect } from 'vitest'
import { weeklyTarget, consistencyGrades, gradeOf, GRADE_WINDOWS } from './consistency-grade.js'

// N12 (the Strength Journeys idea): a grade per window, against one stated target.
const routines = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
// 2026-03-02 is a Monday. Weeks start on Monday by default.
const today = '2026-03-04'
const mondayBack = n => new Date(Date.parse('2026-03-02T12:00:00Z') - n * 7 * 86400000).toISOString().slice(0, 10)
const plusDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
// `perWeek[k]` workouts in the week k weeks before this one (k = 1 is last week).
const history = perWeek => perWeek.flatMap((n, i) => Array.from({ length: n }, (_, j) => ({ d: plusDays(mondayBack(i + 1), j), entries: [] })))

describe('weeklyTarget', () => {
  it('is the number of days the week plan trains, counting only routines that exist', () => {
    expect(weeklyTarget({ routines, week: { 1: ['a'], 3: ['b'], 5: ['c', 'a'], 6: ['gone'] } })).toEqual({ n: 3, from: 'plan' })
  })
  it('counts a rotation by its sessions a week, not by the weekdays its routines used to have', () => {
    // 'a' sat on five weekdays before it moved into a one-session rotation; 'c' keeps Saturday.
    const queue = { ids: ['a'], since: 1, startsOn: '2026-03-02' }
    expect(weeklyTarget({ routines, week: { 1: ['a'], 2: ['a'], 3: ['a'], 4: ['a'], 5: ['a'] }, queue })).toEqual({ n: 1, from: 'plan' })
    expect(weeklyTarget({ routines, week: { 1: ['a'], 6: ['c'] }, queue: { ...queue, ids: ['a', 'b'] } })).toEqual({ n: 3, from: 'plan' })
    expect(weeklyTarget({ routines, week: {}, queue })).toEqual({ n: 1, from: 'plan' })
  })
  it('is one workout a week without a plan, the way the streak counts', () => {
    expect(weeklyTarget({ routines, week: {} })).toEqual({ n: 1, from: 'default' })
    expect(weeklyTarget({})).toEqual({ n: 1, from: 'default' })
  })
})

describe('gradeOf', () => {
  it('maps a share of the target to a letter', () => {
    expect([1, 0.9, 0.89, 0.75, 0.6, 0.4, 0.39, 0].map(gradeOf)).toEqual(['A', 'A', 'B', 'B', 'C', 'D', 'F', 'F'])
  })
})

describe('consistencyGrades', () => {
  const S = (perWeek, extra = {}) => ({ routines, week: { 1: ['a'], 3: ['b'], 5: ['c'] }, workouts: history(perWeek), ...extra })

  it('grades the last 4, 13, 26 and 52 finished weeks, each covered by the history', () => {
    expect(GRADE_WINDOWS).toEqual([4, 13, 26, 52])
    const out = consistencyGrades(S(Array(13).fill(3)), today)
    expect(out.map(w => w.weeks)).toEqual([4, 13])
    expect(out[0]).toMatchObject({ weeks: 4, share: 1, grade: 'A', counted: 4 })
  })

  it('gives partial credit for a week short of the target, and none over it', () => {
    // Last week 5 of 3 (counts 1), then 2 of 3, none, and 1 of 3.
    const [four] = consistencyGrades(S([5, 2, 0, 1]), today)
    expect(four.share).toBeCloseTo((1 + 2 / 3 + 0 + 1 / 3) / 4, 5)
    expect(four.grade).toBe('D')
  })

  it('leaves out a week that fell short with a sick, travel or injured note, but not a rest note', () => {
    const notes = { [plusDays(mondayBack(2), 1)]: { tag: 'sick' }, [plusDays(mondayBack(3), 1)]: { tag: 'rest' } }
    const [four] = consistencyGrades(S([3, 0, 0, 3], { dayNotes: notes }), today)
    expect(four.counted).toBe(3)
    expect(four.share).toBeCloseTo(2 / 3, 5)
  })

  it('does not count this week, still open, nor grade a history shorter than four weeks', () => {
    const st = S([3, 3, 3])
    st.workouts.push({ d: today, entries: [] })
    expect(consistencyGrades(st, today)).toEqual([])
    expect(consistencyGrades({ workouts: [] }, today)).toEqual([])
  })

  it('follows a week that starts on Sunday', () => {
    // Saturday 2026-02-28 and Sunday 2026-03-01: one week starting Monday, two starting Sunday.
    const st = { routines, week: {}, weekStart: 0, workouts: ['2026-02-01', '2026-02-08', '2026-02-15', '2026-02-22', '2026-03-01'].map(d => ({ d, entries: [] })) }
    const [four] = consistencyGrades(st, today)
    expect(four).toMatchObject({ weeks: 4, share: 1, grade: 'A' })
  })
})
