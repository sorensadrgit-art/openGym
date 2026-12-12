// B11 (KEEP-LOCAL): the exclusion policy, stated once and pinned end to end.
//
// An exercise left out of statistics keeps its records as facts inside its own history, and
// reaches no global record, ranking, Coach insight, trainer projection or statistical summary.
// The policy has two halves and this file holds both: what stays (the exercise's own history) and
// what never sees it (everything else). `excludedTotals` is the shared read both this and the
// Stats explanation (B07) use, so the numbers shown always come from the one rule.
import { describe, expect, it } from 'vitest'
import { isStatsExcluded, statsPrs, statsS, statsExcludedIds, withStatsOff, excludedTotals } from './stats-exclude.js'
import { recordBaseline, sessionRank, repRecordTable } from './set-records.js'
import { motionRecordList } from './motion-records.js'
import { totalsOf } from './report.js'

const BENCH = '0025', SQUAT = '0043', PLANK = '0451'
const done = (w, r) => ({ w, r, done: true })
const at = d => new Date(d + 'T18:00:00').getTime()
const wo = (id, d, entries, extra = {}) => ({ id, d, start: at(d), end: at(d) + 3600000, entries, ...extra })
const en = (id, w, r = 5, n = 3) => ({ id, sets: Array.from({ length: n }, () => done(w, r)) })
const off = (S, id = BENCH) => ({ ...S, exStatsOff: withStatsOff({}, id, true, 1) })

const log = [
  wo('a', '2026-11-02', [en(BENCH, 100), en(SQUAT, 120)], { prs: [] }),
  wo('b', '2026-11-09', [en(BENCH, 110)], { prs: [BENCH] }),
  wo('c', '2026-11-16', [en(BENCH, 115), en(SQUAT, 125)], { prs: [BENCH, SQUAT] }),
]
const base = (extra = {}) => ({ unit: 'kg', bodyweight: [], routines: [], workouts: log, ...extra })

describe('the exercise’s own history keeps its records (KEEP-LOCAL)', () => {
  it('the rep-record table is still read from the log', () => {
    expect(repRecordTable(base(), BENCH).some(r => r.best)).toBe(true)
    expect(repRecordTable(off(base()), BENCH).some(r => r.best), 'left out, still its own history').toBe(true)
  })
  it('the hold, carry and cardio records are still read from the log', () => {
    const S = base({ workouts: [wo('p', '2026-11-02', [{ id: PLANK, target: { mode: 'time' }, sets: [{ sec: 60, done: true }] }])] })
    expect(motionRecordList(S, PLANK)).not.toEqual([])
    expect(motionRecordList(off(S, PLANK), PLANK), 'left out, still its own history').not.toEqual([])
  })
})

describe('no global record, ranking or summary sees it', () => {
  it('earns no live trophy, hint or session rank', () => {
    expect(recordBaseline(base(), BENCH).any).toBe(true)
    expect(recordBaseline(off(base()), BENCH).any).toBe(false)
    expect(sessionRank(off(base()), BENCH, { w: 120, r: 5 })).toBeNull()
  })
  it('is filtered out of the records a saved workout carries', () => {
    expect(statsPrs(off(base()), log[2])).toEqual([SQUAT])
    expect(statsPrs(base(), log[2])).toEqual([BENCH, SQUAT])
  })
  it('the statistics read the log without its sets, and still count the workout', () => {
    const counted = statsS(off(base()))
    expect(counted.workouts).toHaveLength(3)
    expect(counted.workouts.every(w => w.entries.every(e => e.id !== BENCH))).toBe(true)
    expect(totalsOf(counted.workouts, [], counted).sets).toBe(6)
    expect(totalsOf(base().workouts, [], base()).sets).toBe(15)
  })
})

describe('excludedTotals, the one read both B11 and B07 use', () => {
  it('is empty when nothing is left out', () => {
    expect(excludedTotals(base())).toEqual({ ids: [], sets: 0, setsAll: 0, volume: 0, workouts: 0 })
    expect(excludedTotals(null)).toEqual({ ids: [], sets: 0, setsAll: 0, volume: 0, workouts: 0 })
  })
  it('names the exercise and counts exactly what the statistics dropped', () => {
    const S = off(base())
    const t = excludedTotals(S)
    expect(t.ids).toEqual([BENCH])
    expect(t.workouts).toBe(3)
    // Nine done sets of the bench press, and the volume they carried.
    expect(t.sets).toBe(9)
    expect(t.volume).toBe(100 * 5 * 3 + 110 * 5 * 3 + 115 * 5 * 3)
  })
  // The difference this exclusion makes. It is the whole History-to-Stats gap only while no other
  // policy is at work: an entry kept out of progression (noProg, a mobility or cool-down block) is
  // dropped by the counted log without being one of these.
  it('is the difference this exclusion makes between the log and what the statistics count', () => {
    const S = off(base())
    const raw = totalsOf(S.workouts, [], S)
    const counted = totalsOf(statsS(S).workouts, [], statsS(S))
    const t = excludedTotals(S)
    expect(raw.sets - counted.sets).toBe(t.sets)
    expect(Math.round((raw.volume - counted.volume) * 10) / 10).toBe(t.volume)
  })
  it('counts a warm-up no more than the totals do', () => {
    const S = off(base({ workouts: [wo('w', '2026-11-02', [{ id: BENCH, sets: [{ w: 60, r: 5, done: true, phase: 'warmup' }, done(100, 5)] }])] }))
    expect(excludedTotals(S).sets).toBe(1)
  })
  it('follows the switch back on', () => {
    const S = { ...off(base()), exStatsOff: withStatsOff({}, BENCH, false, 2) }
    expect(isStatsExcluded(S, BENCH)).toBe(false)
    expect(excludedTotals(S)).toEqual({ ids: [], sets: 0, setsAll: 0, volume: 0, workouts: 0 })
  })
})

describe('what the explanation must not miss (B07)', () => {
  // The row a person reads in History counts every completed set (lib/history.js setsDone), so the
  // per-row note has to reconcile with that, while the lifetime totals stay work sets only
  // (lib/lifetime.js). Two counts, one helper.
  it('counts warm-ups in setsAll, the way the History row does', () => {
    const warm = { w: 60, r: 5, done: true, phase: 'warmup' }
    const S = off(base({ workouts: [wo('w', '2026-11-02', [{ id: BENCH, sets: [warm, done(100, 5)] }])] }))
    const t = excludedTotals(S)
    expect(t.sets, 'work sets only, as the lifetime totals count them').toBe(1)
    expect(t.setsAll, 'every completed set, as the History row counts them').toBe(2)
  })

  it('reports the volume of warm-up-only rows when the profile counts warm-ups', () => {
    const warm = { w: 60, r: 5, done: true, phase: 'warmup' }
    const S = off(base({ volumeWarmups: true, workouts: [wo('w', '2026-11-02', [{ id: BENCH, sets: [warm] }])] }))
    const t = excludedTotals(S)
    expect(t.sets, 'no work set was dropped').toBe(0)
    expect(t.volume, 'but its volume was').toBe(300)
  })
  it('reads one workout, for the per-row note', () => {
    const S = off(base())
    const t = excludedTotals(S, [S.workouts[2]])
    expect(t.ids).toEqual([BENCH])
    expect(t.sets).toBe(3)
    expect(t.workouts).toBe(1)
  })
  it('is empty for a workout that lost nothing', () => {
    const S = off(base())
    expect(excludedTotals(S, [wo('x', '2026-11-02', [en(SQUAT, 120)])])).toEqual({ ids: [], sets: 0, setsAll: 0, volume: 0, workouts: 0 })
  })
})

describe('the map itself', () => {
  it('reads nothing left out from a profile that never had the switch', () => {
    expect(statsExcludedIds({})).toBeNull()
    expect(isStatsExcluded({}, BENCH)).toBe(false)
  })
})
