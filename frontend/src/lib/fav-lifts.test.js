import { describe, expect, it } from 'vitest'
import { favLiftRows, FAV_LIFTS_MAX } from './fav-lifts.js'
import { withExGoal } from './ex-goals.js'

// N5: the favourite lifts on Home, each with its best estimated 1RM, what it gained over the last
// 8 weeks, and its goal.
const SQUAT = '0043', BENCH = '0025', DEADLIFT = '0032'
const ASSISTED = '0017'
const DAY = 86400000
const now = new Date('2026-12-08T09:00:00').getTime()
const done = (w, r) => ({ w, r, done: true })
const iso = t => new Date(t).toISOString().slice(0, 10)
const wo = (id, daysAgo, exId, sets) => {
  const start = now - daysAgo * DAY
  return { id, d: iso(start), start, entries: [{ id: exId, target: { mode: 'reps' }, sets }] }
}

describe('favourite lifts on Home', () => {
  it('lists the favourites with an estimated 1RM, in the order they were starred', () => {
    const S = {
      unit: 'kg', favEx: [BENCH, ASSISTED, SQUAT, DEADLIFT],
      workouts: [wo('a', 3, SQUAT, [done(100, 1)]), wo('b', 2, BENCH, [done(80, 1)]), wo('c', 1, ASSISTED, [done(20, 5)])],
    }
    // Deadlift has never been logged; the assistance machine has no 1RM.
    expect(favLiftRows(S, { now }).map(r => [r.id, r.best])).toEqual([[BENCH, 80], [SQUAT, 100]])
  })

  it('gives what the best gained over the last 8 weeks, once there is a best from before them', () => {
    const S = { unit: 'kg', favEx: [SQUAT, BENCH], workouts: [wo('a', 70, SQUAT, [done(100, 1)]), wo('b', 7, SQUAT, [done(110, 1)]), wo('c', 7, BENCH, [done(80, 1)])] }
    const [squat, bench] = favLiftRows(S, { now })
    expect(squat).toMatchObject({ id: SQUAT, best: 110, gain: 10 })
    expect(bench).toMatchObject({ id: BENCH, best: 80, gain: null })
  })

  it('carries the goal progress, and stops at a handful of lifts', () => {
    const ids = Array.from({ length: FAV_LIFTS_MAX + 2 }, (_, i) => String(25 + i).padStart(4, '0'))
    const S = {
      unit: 'kg', favEx: [SQUAT, ...ids],
      workouts: [wo('a', 3, SQUAT, [done(90, 5)]), ...ids.map((id, i) => wo('w' + i, 2, id, [done(50, 5)]))],
      exGoals: withExGoal({}, SQUAT, { w: 100, r: 5 }, 1),
    }
    const rows = favLiftRows(S, { now })
    expect(rows.length).toBeLessThanOrEqual(FAV_LIFTS_MAX)
    expect(rows[0].goal).toMatchObject({ goal: { w: 100, r: 5 }, done: false })
    expect(favLiftRows({ unit: 'kg', workouts: [] }, { now })).toEqual([])
  })
})
