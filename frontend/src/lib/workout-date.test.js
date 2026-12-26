import { describe, expect, it } from 'vitest'
import { legacySyncKey, startTimeOf, sameWorkout, retimeWorkout, rebuildPrHistory, recalcBellRecords, moveWorkout, durationMinOf, setWorkoutDuration } from './workout-date.js'
import { backfillStart } from './backfill.js'
import { buildCompletedWorkout, sessionPrs } from './finish-workout.js'
import { bellsIn } from './dumbbells.js'

const set = w => ({ w, r: 5, done: true })
const entry = (id, w) => ({ id, sets: [set(w)] })
// A session on `d` starting at `time`, lasting `min` minutes.
const w = (id, d, time, min, entries = [], prs = []) => {
  const start = backfillStart(d, time)
  return { id, d, start, end: start + min * 60000, name: id, entries, prs }
}

describe('startTimeOf', () => {
  it('reads back the wall-clock time backfillStart wrote', () => {
    expect(startTimeOf({ start: backfillStart('2026-03-10', '07:45') })).toBe('07:45')
    expect(startTimeOf({ start: backfillStart('2026-03-10', '18:00') })).toBe('18:00')
  })
  it('pads and survives a missing start', () => {
    expect(startTimeOf({ start: backfillStart('2026-03-10', '06:05') })).toBe('06:05')
    expect(startTimeOf({})).toMatch(/^\d\d:\d\d$/)
  })
})

describe('sameWorkout / legacySyncKey', () => {
  it('matches on id when either side has one', () => {
    expect(sameWorkout({ id: 'a' }, { id: 'a' })).toBe(true)
    expect(sameWorkout({ id: 'a' }, { id: 'b' })).toBe(false)
    expect(sameWorkout({ id: 'a', d: '2026-01-01', start: 1 }, { d: '2026-01-01', start: 1 })).toBe(false)
  })
  it('falls back to day and start for records written before ids', () => {
    expect(sameWorkout({ d: '2026-01-01', start: 5 }, { d: '2026-01-01', start: 5 })).toBe(true)
    expect(sameWorkout({ d: '2026-01-01', start: 5 }, { d: '2026-01-02', start: 5 })).toBe(false)
    expect(legacySyncKey({ d: '2026-01-01', start: 5 })).toBe('2026-01-01|5')
  })
  it('recognises a record from before ids once a move or an edit froze its old key as its id', () => {
    const before = { d: '2026-01-01', start: 5 }
    expect(sameWorkout(before, { id: '2026-01-01|5', d: '2026-01-03', start: 9 })).toBe(true)
    expect(sameWorkout({ id: '2026-01-01|5', d: '2026-01-03', start: 9 }, before)).toBe(true)
    expect(sameWorkout({ d: '2026-01-03', start: 9 }, { id: '2026-01-01|5', d: '2026-01-03', start: 9 })).toBe(false)
  })
})

describe('retimeWorkout', () => {
  it('moves the session and keeps the length it had', () => {
    const moved = retimeWorkout(w('a', '2026-03-10', '18:00', 47), '2026-02-01', '07:30')
    expect(moved.d).toBe('2026-02-01')
    expect(startTimeOf(moved)).toBe('07:30')
    expect(moved.end - moved.start).toBe(47 * 60000)
  })
  it('leaves everything else alone and does not mutate the input', () => {
    const before = w('a', '2026-03-10', '18:00', 60, [entry('bench', 100)], ['bench'])
    const copy = JSON.parse(JSON.stringify(before))
    const moved = retimeWorkout(before, '2026-02-01', '07:30')
    expect(before).toEqual(copy)
    expect(moved.entries).toBe(before.entries)
    expect(moved.prs).toEqual(['bench'])
    expect(moved.name).toBe('a')
  })
  it('an import’s made-up start (noClock) becomes real once another time is set, not by a date alone', () => {
    const imported = { ...w('a', '2026-03-10', '18:00', 60), noClock: true }
    expect(retimeWorkout(imported, '2026-03-12', '18:00').noClock).toBe(true)
    expect('noClock' in retimeWorkout(imported, '2026-03-12', '07:15')).toBe(false)
  })
  it('a zero-length record stays zero-length', () => {
    const moved = retimeWorkout({ id: 'a', d: '2026-03-10', start: 10, end: 10 }, '2026-02-01', '07:30')
    expect(moved.end).toBe(moved.start)
  })
  it('an end before the start cannot make the session run backwards', () => {
    const moved = retimeWorkout({ id: 'a', d: '2026-03-10', start: 100, end: 50 }, '2026-02-01', '07:30')
    expect(moved.end).toBe(moved.start)
  })
  it('a record with no end keeps a zero length rather than NaN', () => {
    const moved = retimeWorkout({ id: 'a', d: '2026-03-10', start: 100 }, '2026-02-01', '07:30')
    expect(moved.end).toBe(moved.start)
  })
  // The sync key of a legacy record is its day and start time, which is what this edit
  // changes. Freezing the old key as the id is what stops the merge duplicating it.
  it('gives a legacy record the old day-and-start as its id', () => {
    const moved = retimeWorkout({ d: '2026-03-10', start: 1741626000000, end: 1741626000000, entries: [] }, '2026-02-01', '07:30')
    expect(moved.id).toBe('2026-03-10|1741626000000')
  })
  it('never rewrites an id it already has', () => {
    expect(retimeWorkout(w('keep', '2026-03-10', '18:00', 60), '2026-02-01', '07:30').id).toBe('keep')
  })
})

describe('rebuildPrHistory', () => {
  it('gives the moved session the badge when it is now the first to hit a weight', () => {
    // Logged heavy-first, so the 90 kg session never claimed a record.
    const heavy = w('heavy', '2026-01-05', '18:00', 60, [entry('bench', 100)], ['bench'])
    const light = w('light', '2026-01-09', '18:00', 60, [entry('bench', 90)], [])
    // The light one is moved to before the heavy one; it is now the first 90 kg ever.
    const out = rebuildPrHistory([light, heavy], ['bench'], light)
    expect(out.map(x => x.prs)).toEqual([['bench'], ['bench']])
  })
  it('takes the badge away from a session that no longer leads', () => {
    const stale = w('b', '2026-01-05', '18:00', 60, [entry('bench', 90)], ['bench'])
    const out = rebuildPrHistory([
      w('a', '2026-01-01', '18:00', 60, [entry('bench', 100)], ['bench']),
      stale,
    ], ['bench'])
    expect(out.map(x => x.prs)).toEqual([['bench'], []])
  })
  it('takes it away from the moved session too when it no longer leads', () => {
    const moved = w('moved', '2026-01-05', '18:00', 60, [entry('bench', 80)], ['bench'])
    const out = rebuildPrHistory([
      w('a', '2026-01-01', '18:00', 60, [entry('bench', 100)], ['bench']),
      moved,
    ], ['bench'], moved)
    expect(out.map(x => x.prs)).toEqual([['bench'], []])
  })
  // Imports and backfilled sessions are filed with no badges on purpose. Rebuilding by pure
  // chronology would hand a year of imported history trophies it never had.
  it('never hands a badge to a session that did not move', () => {
    const moved = w('mine', '2026-02-01', '18:00', 60, [entry('bench', 120)], ['bench'])
    const out = rebuildPrHistory([
      w('imported-1', '2026-01-01', '18:00', 60, [entry('bench', 70)], []),
      w('imported-2', '2026-01-08', '18:00', 60, [entry('bench', 80)], []),
      moved,
    ], ['bench'], moved)
    expect(out.map(x => [x.id, x.prs])).toEqual([['imported-1', []], ['imported-2', []], ['mine', ['bench']]])
  })
  it('a moved session does not gain a badge on an exercise it does not lead', () => {
    const moved = w('moved', '2026-01-08', '18:00', 60, [entry('bench', 60)], [])
    const out = rebuildPrHistory([
      w('imported', '2026-01-01', '18:00', 60, [entry('bench', 80)], []),
      moved,
    ], ['bench'], moved)
    expect(out.map(x => x.prs)).toEqual([[], []])
  })
  it('keeps the badges of exercises it was not asked about', () => {
    const later = w('b', '2026-01-05', '18:00', 60, [entry('bench', 90), entry('squat', 150)], ['squat'])
    const out = rebuildPrHistory([
      w('a', '2026-01-01', '18:00', 60, [entry('bench', 100), entry('squat', 140)], ['bench', 'squat']),
      later,
    ], ['bench'], later)
    expect(out[0].prs).toEqual(['squat', 'bench'])
    expect(out[1].prs).toEqual(['squat'])
  })
  it('leaves a session that does not train the exercise untouched', () => {
    const moved = w('b', '2026-01-05', '18:00', 60, [entry('bench', 90)], [])
    const list = [w('a', '2026-01-01', '18:00', 60, [entry('squat', 140)], ['squat']), moved]
    const out = rebuildPrHistory(list, ['bench'], moved)
    expect(out[0]).toBe(list[0])
    expect(out[1].prs).toEqual(['bench'])
  })
  it('an unloaded or cardio entry is never a record', () => {
    const moved = w('b', '2026-01-05', '18:00', 60, [entry('pullup', 0)], [])
    const out = rebuildPrHistory([
      w('a', '2026-01-01', '18:00', 60, [entry('pullup', 0)], []),
      moved,
    ], ['pullup'], moved)
    expect(out.map(x => x.prs)).toEqual([[], []])
  })
  it('equalling a weight is not a new record', () => {
    const moved = w('b', '2026-01-05', '18:00', 60, [entry('bench', 100)], [])
    const out = rebuildPrHistory([
      w('a', '2026-01-01', '18:00', 60, [entry('bench', 100)], ['bench']),
      moved,
    ], ['bench'], moved)
    expect(out.map(x => x.prs)).toEqual([['bench'], []])
  })
  it('a session that cannot gain a badge still raises the bar for the next', () => {
    // The imported 100 kg carries no badge, and must still stop the mover claiming 90 kg.
    const moved = w('moved', '2026-01-08', '18:00', 60, [entry('bench', 90)], [])
    const out = rebuildPrHistory([
      w('imported', '2026-01-01', '18:00', 60, [entry('bench', 100)], []),
      moved,
    ], ['bench'], moved)
    expect(out.map(x => x.prs)).toEqual([[], []])
  })
  // Less help is the record on an assistance machine (issue #232): the finish sheet awards the
  // badge that way, and a move must judge it the same way round.
  it('on an assistance machine the session with less help leads', () => {
    const assisted = '0017'
    const moved = w('moved', '2026-01-01', '18:00', 60, [entry(assisted, 20)], [])
    const out = rebuildPrHistory([
      moved,
      w('later', '2026-01-08', '18:00', 60, [entry(assisted, 30)], [assisted]),
    ], [assisted], moved)
    expect(out.map(x => x.prs)).toEqual([[assisted], []])
  })
  it('does nothing without exercises and never mutates the input', () => {
    const list = [w('a', '2026-01-01', '18:00', 60, [entry('bench', 100)], ['bench'])]
    expect(rebuildPrHistory(list, [])).toBe(list)
    const copy = JSON.parse(JSON.stringify(list))
    rebuildPrHistory(list, ['bench'], list[0])
    expect(list).toEqual(copy)
  })
})

// A dumbbell bench press, and what its number means: one bell ('each'), both ('total'), or as entered.
const DB = '0289', ASSISTED = '0017'
const bell = (kg, dbLoad, extra = {}) => ({ id: DB, sets: [set(kg)], target: { mode: 'reps', ...(dbLoad ? { dbLoad } : {}) }, ...extra })
const prsOf = list => list.map(x => x.prs)

describe('rebuildPrHistory on dumbbells', () => {
  it('compares both bells with both bells: 40 in total does not take the record from 25 each', () => {
    const a = w('a', '2026-01-01', '18:00', 30, [bell(25, 'each')], [DB])       // 50 kg
    const b = w('b', '2026-01-08', '18:00', 30, [bell(40, 'total')], [])        // 40 kg
    expect(prsOf(rebuildPrHistory([a, b], [DB], b))).toEqual([[DB], []])
  })
  it('keeps a true record that is the smaller number: 25 each after 40 in total', () => {
    const a = w('a', '2026-01-01', '18:00', 30, [bell(40, 'total')], [DB])
    const b = w('b', '2026-01-08', '18:00', 30, [bell(25, 'each')], [DB])
    expect(prsOf(rebuildPrHistory([a, b], [DB], a))).toEqual([[DB], [DB]])
  })
  it('takes a weight as entered at face value, as the finish does', () => {
    const a = w('a', '2026-01-01', '18:00', 30, [bell(30)], [DB])
    const b = w('b', '2026-01-08', '18:00', 30, [bell(25, 'each')], [])
    const c = w('c', '2026-01-15', '18:00', 30, [bell(32, 'each')], [DB])
    expect(prsOf(rebuildPrHistory([a, b, c], [DB], b))).toEqual([[DB], [], [DB]])
  })
  it('a cool-down block neither sets a record nor raises the bar', () => {
    const a = w('a', '2026-01-01', '18:00', 30, [bell(30, 'each', { block: 'cooldown' })], [])
    const b = w('b', '2026-01-08', '18:00', 30, [bell(25, 'each')], [DB])
    expect(prsOf(rebuildPrHistory([a, b], [DB], a))).toEqual([[], [DB]])
  })
})

describe('recalcBellRecords', () => {
  const mixed = () => [
    w('a', '2026-01-01', '18:00', 30, [bell(25, 'each')], [DB]),               // 50: a record
    w('b', '2026-01-08', '18:00', 30, [bell(40, 'total')], [DB]),              // 40: a false one
    w('c', '2026-01-15', '18:00', 30, [bell(27, 'each'), entry('squat', 90)], ['squat']),   // 54: a lost one
  ]
  it('takes the false record away and gives the lost one back', () => {
    expect(prsOf(recalcBellRecords(mixed()))).toEqual([[DB], [], ['squat', DB]])
  })
  it('gives the same answer again, and then the very same list', () => {
    const once = recalcBellRecords(mixed())
    expect(recalcBellRecords(once)).toBe(once)
  })
  it('changes the badges only: no set, no edit stamp, not the list it was given', () => {
    const list = mixed().map((x, i) => (i === 1 ? { ...x, _ts: 7 } : x))
    const before = JSON.stringify(list)
    const next = recalcBellRecords(list)
    expect(JSON.stringify(list)).toBe(before)
    next.forEach((x, i) => {
      expect(x.entries).toBe(list[i].entries)
      expect(x._ts).toBe(list[i]._ts)
    })
  })
  it('leaves an exercise alone that was only ever logged one way', () => {
    const list = [
      w('a', '2026-01-01', '18:00', 30, [bell(25, 'each')], []),
      w('b', '2026-01-08', '18:00', 30, [bell(20, 'each')], [DB]),
      w('c', '2026-01-15', '18:00', 30, [bell(60)], []),
    ]
    expect(recalcBellRecords(list)).toBe(list)
  })
  it('an imported session raises the bar but is given no badge', () => {
    const list = [
      w('x', '2026-01-01', '18:00', 30, [bell(30)], []),                       // an import: as entered
      w('b', '2026-01-08', '18:00', 30, [bell(25, 'each')], [DB]),              // 25 < 30
      w('c', '2026-01-15', '18:00', 30, [bell(62, 'total')], []),               // 62
    ]
    expect(prsOf(recalcBellRecords(list))).toEqual([[], [], [DB]])
  })
  it('reads the history by date, whatever order it is saved in, and keeps that order', () => {
    const [a, b, c] = mixed()
    const next = recalcBellRecords([c, a, b])
    expect(next.map(x => x.id)).toEqual(['c', 'a', 'b'])
    expect(prsOf(next)).toEqual([['squat', DB], [DB], []])
  })
  it('keeps a badge set by a weighted hold beside lighter reps, as the finish gives it', () => {
    const hold = { mode: 'time', sec: 30, w: 25, done: true }
    const a = w('a', '2026-01-01', '18:00', 30, [bell(40, 'total')], [DB])
    const entries = [{ ...bell(15, 'each'), sets: [set(15), hold] }]
    const { prs } = sessionPrs({ workouts: [a] }, entries)
    expect(prs).toEqual([DB])
    const list = [a, w('b', '2026-01-08', '18:00', 30, entries, prs)]
    expect(recalcBellRecords(list)).toBe(list)
    expect(rebuildPrHistory(list, [DB])).toEqual(list)
  })
  it('leaves one-armed work alone: each and in total are the same number there', () => {
    const one = (kg, dbLoad) => ({ id: '0292', sets: [set(kg)], target: { mode: 'reps', dbLoad } })
    const list = [w('a', '2026-01-01', '18:00', 30, [one(20, 'each')], []), w('b', '2026-01-08', '18:00', 30, [one(30, 'total')], [])]
    expect(bellsIn({ id: '0292', dbLoad: 'each' })).toBe(1)
    expect(recalcBellRecords(list)).toBe(list)
  })
  it('gives no badge for a row with only one side ticked, as the finish does not', () => {
    const half = { side: true, sides: { L: { w: 40, r: 5, done: true }, R: { w: 40, r: 5, done: false } }, w: 40, r: 5, done: false }
    const list = [
      w('a', '2026-01-01', '18:00', 30, [bell(40, 'total')], [DB]),
      w('b', '2026-01-08', '18:00', 30, [{ ...bell(25, 'each'), sets: [half] }], []),
    ]
    expect(sessionPrs({ workouts: [list[0]] }, list[1].entries).prs).toEqual([])
    expect(recalcBellRecords(list)).toBe(list)
  })
  it('holds an exercise done twice in one workout against the workouts before it, not against itself', () => {
    const half = { side: true, sides: { L: { w: 30, r: 5, done: true }, R: { w: 30, r: 5, done: false } }, w: 30, r: 5, done: false }
    const a = w('a', '2026-01-01', '18:00', 30, [bell(40, 'total')], [DB])
    const entries = [{ ...bell(30, 'each'), sets: [half] }, bell(25, 'each')]      // 25 each beats 40 in total
    const { prs } = sessionPrs({ workouts: [a] }, entries)
    expect(prs).toEqual([DB])
    const list = [a, w('b', '2026-01-08', '18:00', 30, entries, prs)]
    expect(recalcBellRecords(list)).toBe(list)
    expect(rebuildPrHistory(list, [DB])).toEqual(list)
  })
  it('takes no history, or a broken one, as it is', () => {
    for (const v of [undefined, null, [], [null, { id: 'q' }]]) expect(recalcBellRecords(v)).toBe(v)
  })
})

// The finish decides what is a record. A rebuild and the recalculation read it back later, and must
// agree with it for whatever a workout can hold: every kind of row, twice the same exercise, both
// meanings of a dumbbell weight, one-armed work, a barbell, an assistance machine.
describe('records read back agree with the finish', () => {
  const histories = 400
  it('over ' + histories + ' random histories', () => {
    let seed = 7
    const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n }
    const row = kg => {
      const base = { w: kg, r: 1 + rnd(9), done: true }
      switch (rnd(9)) {
        case 0: return { ...base, phase: 'warmup' }
        case 1: return { ...base, r: 0 }                                              // a missed attempt
        case 2: return { ...base, done: false }
        case 3: return { mode: 'time', sec: 30, w: kg, done: true }
        case 4: {
          const L = { w: kg, r: 5, done: true }, R = { w: Math.max(1, kg - rnd(8)), r: rnd(6), done: rnd(3) > 0 }
          return { side: true, sides: { L, R }, w: kg, r: L.r + R.r, done: R.done }
        }
        case 5: return { ...base, drops: [{ w: kg + 5, r: 3 }] }
        default: return base
      }
    }
    const entryOf = id => ({
      id, sets: Array.from({ length: 1 + rnd(3) }, () => row(10 + rnd(30))),
      target: { mode: 'reps', ...(id === DB || id === '0292' ? [{}, { dbLoad: 'each' }, { dbLoad: 'total' }][rnd(3)] : {}) },
      ...(rnd(9) ? {} : { block: 'cooldown' }),
    })
    const IDS = [DB, '0292', '0043', ASSISTED]
    let badges = 0
    for (let run = 0; run < histories; run++) {
      const workouts = []
      for (let i = 0; i < 10; i++) {
        const active = { entries: Array.from({ length: 1 + rnd(3) }, () => entryOf(IDS[rnd(3) ? 0 : rnd(4)])) }
        const prs = [...new Set(sessionPrs({ workouts }, active.entries).prs)]
        badges += prs.length
        const { entries } = buildCompletedWorkout(active, { prs })
        workouts.push(w('s' + i, `2026-01-${i + 10}`, '18:00', 30, entries, prs))
      }
      expect(recalcBellRecords(workouts), 'recalculated, run ' + run).toBe(workouts)
      expect(rebuildPrHistory(workouts, IDS), 'rebuilt, run ' + run).toEqual(workouts)
      const last = { ...workouts[9], prs: [] }
      expect(new Set(rebuildPrHistory([...workouts.slice(0, 9), last], IDS, last)[9].prs), 'filed later, run ' + run).toEqual(new Set(workouts[9].prs))
    }
    expect(badges).toBeGreaterThan(histories)      // the histories do hold records
  })
})

describe('moveWorkout', () => {
  const list = () => [
    w('a', '2026-01-01', '18:00', 60, [entry('bench', 80)], ['bench']),
    w('b', '2026-01-05', '18:00', 60, [entry('bench', 100)], ['bench']),
    w('c', '2026-01-09', '18:00', 60, [entry('bench', 90)], []),
  ]
  it('re-files the session in date order', () => {
    const out = moveWorkout(list(), { id: 'c' }, '2026-01-03', '07:00')
    expect(out.map(x => x.id)).toEqual(['a', 'c', 'b'])
  })
  it('rebuilds the badges of every exercise the session trained', () => {
    // 90 kg on 2026-01-03 beats the 80 kg before it, and the 100 kg session still leads.
    const out = moveWorkout(list(), { id: 'c' }, '2026-01-03', '07:00')
    expect(out.map(x => [x.id, x.prs])).toEqual([['a', ['bench']], ['c', ['bench']], ['b', ['bench']]])
  })
  it('a session left where it is never gains a badge from someone else moving', () => {
    // 'c' (90 kg, no badge) moves to the front. 'a' (80 kg) now trails it and loses its badge;
    // nothing that stayed put is handed one.
    const out = moveWorkout(list(), { id: 'c' }, '2025-12-31', '07:00')
    expect(out.map(x => [x.id, x.prs])).toEqual([['c', ['bench']], ['a', []], ['b', ['bench']]])
  })
  it('a session moved after a heavier one loses its badge', () => {
    const out = moveWorkout(list(), { id: 'a' }, '2026-01-07', '07:00')
    expect(out.map(x => [x.id, x.prs])).toEqual([['b', ['bench']], ['a', []], ['c', []]])
  })
  it('places the session by start time within the day it lands on', () => {
    const out = moveWorkout(list(), { id: 'c' }, '2026-01-05', '07:00')
    expect(out.map(x => x.id)).toEqual(['a', 'c', 'b'])
    expect(moveWorkout(list(), { id: 'c' }, '2026-01-05', '21:00').map(x => x.id)).toEqual(['a', 'b', 'c'])
  })
  it('stamps the moved workout with the time of the move, and only that one', () => {
    const list = [w('a', '2026-01-01', '18:00', 60), w('b', '2026-01-05', '18:00', 60)]
    const out = moveWorkout(list, list[1], '2025-12-20', '07:00', 4242)
    expect(out.find(x => x.id === 'b')._ts).toBe(4242)
    expect(out.find(x => x.id === 'a')).not.toHaveProperty('_ts')
  })
  it('returns null when the workout is not there', () => {
    expect(moveWorkout(list(), { id: 'zz' }, '2026-01-03', '07:00')).toBe(null)
    expect(moveWorkout(undefined, { id: 'a' }, '2026-01-03', '07:00')).toBe(null)
  })
  it('does not mutate the history it was given', () => {
    const before = list()
    const copy = JSON.parse(JSON.stringify(before))
    moveWorkout(before, { id: 'c' }, '2026-01-03', '07:00')
    expect(before).toEqual(copy)
  })
  it('moves a legacy record and leaves its twin no way to come back', () => {
    const legacy = { d: '2026-01-05', start: 1767636000000, end: 1767639600000, name: 'Old', entries: [], prs: [] }
    const out = moveWorkout([legacy], legacy, '2026-01-03', '07:00')
    expect(out).toHaveLength(1)
    expect(out[0].id).toBe('2026-01-05|1767636000000')
    expect(out[0].d).toBe('2026-01-03')
  })
})

// The workout nobody ended until they got home: its length is corrected, nothing else moves.
describe('setWorkoutDuration', () => {
  it('reads a saved length in whole minutes, at least one', () => {
    expect(durationMinOf(w('a', '2026-01-01', '18:00', 47))).toBe(47)
    expect(durationMinOf({ start: 1000, end: 1000 })).toBe(1)
    expect(durationMinOf({ start: 1000 })).toBe(1)
  })
  it('moves the end, keeps the start, the day, the order and the badges, and stamps the edit', () => {
    const list = [w('a', '2026-01-01', '18:00', 300, [entry('bench', 100)], ['bench']), w('b', '2026-01-05', '18:00', 60)]
    const out = setWorkoutDuration(list, list[0], 75, 4242)
    expect(out.map(x => x.id)).toEqual(['a', 'b'])
    expect(out[0]).toEqual({ ...list[0], end: list[0].start + 75 * 60000, _ts: 4242 })
    expect(out[1]).toBe(list[1])
    expect(list[0].end - list[0].start).toBe(300 * 60000)   // the input is left alone
  })
  it('never makes a session shorter than a minute', () => {
    const list = [w('a', '2026-01-01', '18:00', 30)]
    expect(setWorkoutDuration(list, list[0], 0)[0].end - list[0].start).toBe(60000)
  })
  it('returns null for no change, and for a workout that is gone', () => {
    const list = [w('a', '2026-01-01', '18:00', 30)]
    expect(setWorkoutDuration(list, list[0], 30)).toBeNull()
    expect(setWorkoutDuration(list, { id: 'gone' }, 45)).toBeNull()
  })
  it('a record from before ids keeps the key the sync knows it by', () => {
    const legacy = { d: '2026-01-01', start: 5000, end: 5000 + 600000, entries: [], prs: [] }
    const out = setWorkoutDuration([legacy], legacy, 20)
    expect(out[0]).not.toHaveProperty('id')
    expect(legacySyncKey(out[0])).toBe(legacySyncKey(legacy))
    expect(out[0].end).toBe(5000 + 20 * 60000)
  })
})
