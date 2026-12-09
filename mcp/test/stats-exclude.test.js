// An exercise left out of statistics and records (R10, frontend/src/lib/stats-exclude.js). The
// server reads the same lib the app does, so the tools that compute a statistic, a record or a
// total skip it; the log itself (an exercise's own answer, a workout's sets) still shows it.
import { beforeEach, describe, expect, test } from 'vitest'
import { _seedStateForTests } from '../src/state.js'
import { TOOLS } from '../src/tools.js'
import { getTrainingSummaryTool } from '../src/assistant-tools.js'

const BENCH = '0025', SQUAT = '0043'
const byName = Object.fromEntries(TOOLS.map(t => [t.name, t.handler]))
const call = (name, params = {}) => byName[name](params)
const pad = n => String(n).padStart(2, '0')
const now = new Date()
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

const state = (off = {}) => ({
  unit: 'kg',
  routines: [],
  workouts: [{
    id: 'w1', d: today, name: 'Push', prs: [BENCH, SQUAT], entries: [
      { id: BENCH, sets: [{ w: 60, r: 8, done: true }, { w: 60, r: 8, done: true }] },
      { id: SQUAT, sets: [{ w: 100, r: 5, done: true }] },
    ],
  }],
  exStatsOff: off,
})
const OFF = { [BENCH]: { off: true, _ts: 2 } }

describe('MCP tools and an exercise left out of statistics (R10)', () => {
  beforeEach(() => _seedStateForTests(state()))

  test('estimate_1rm: the PR table skips it; asking for it by id still answers, and says so', () => {
    expect(call('estimate_1rm').pr_table.map(p => p.exId)).toContain(BENCH)
    expect(call('estimate_1rm', { exercise_id: BENCH }).exercise.left_out_of_statistics).toBeUndefined()
    _seedStateForTests(state(OFF))
    expect(call('estimate_1rm').pr_table.map(p => p.exId)).toEqual([SQUAT])
    const one = call('estimate_1rm', { exercise_id: BENCH })
    expect(one.best.w).toBe(60)
    expect(one.exercise.left_out_of_statistics).toBe(true)
  })

  test('muscle_balance: its sets leave the muscle picture; the workout still counts', () => {
    const chest = r => r.worked.find(m => m.slug === 'chest')
    expect(chest(call('muscle_balance', { period: 'all' }))).toBeTruthy()
    _seedStateForTests(state(OFF))
    const r = call('muscle_balance', { period: 'all' })
    expect(chest(r)).toBeUndefined()
    expect(r.workouts_in_period).toBe(1)
  })

  test('list_workouts and get_workout: PRs skip it, the sets stay, the entry is marked', () => {
    _seedStateForTests(state(OFF))
    const row = call('list_workouts').workouts[0]
    expect(row.prs).toBe(1)
    expect(row.sets_done).toBe(3)                 // the log: every set stays
    const w = call('get_workout', { workout_id: 'w1' })
    expect(w.prs).toHaveLength(1)
    expect(w.sets_done).toBe(3)
    const [bench, squat] = w.entries
    expect(bench.left_out_of_statistics).toBe(true)
    expect(bench.sets).toHaveLength(2)
    expect(squat.left_out_of_statistics).toBeUndefined()
  })

  test('get_training_summary: sets done skip it; sessions, days and the streak do not', () => {
    const before = getTrainingSummaryTool.handler({ weeks: 1 })
    expect(before.by_week[0].sets_done).toBe(3)
    _seedStateForTests(state(OFF))
    const s = getTrainingSummaryTool.handler({ weeks: 1 })
    const week = s.by_week[0]
    expect(week.sets_done).toBe(1)
    expect(s.totals.sets_done).toBe(1)
    expect(week.sessions).toBe(1)
    expect(week.days_trained).toEqual([today])
    expect(s.streak).toEqual(before.streak)
  })
})
