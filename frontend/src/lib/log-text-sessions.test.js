import { describe, expect, it } from 'vitest'
import { buildLogTextSession, finishLogTextSession, saveLogTextSessions } from './log-text-sessions.js'
import { readLogText, logTextEntries } from './log-text.js'
import { backfillStart, historyAsOf } from './backfill.js'

const profile = (over = {}) => ({ unit: 'kg', workouts: [], routines: [], customEx: [], exWeights: {}, exAliases: {}, ...over })
const TODAY = '2026-12-31'
const NOW = 1780000000000
const choices = { time: '18:00', durationMin: 45, replaceId: null }

// One reviewed session read from text, with the day it logs on resolved the way the review tab
// resolves it: the day the text names once confirmed, or the day picked.
const reviewed = (S, text, iso, over = {}) => {
  const s = readLogText(S, text, { today: TODAY }).sessions[0]
  return { iso, name: s.name, note: s.note, items: s.items, ...over }
}
// Every session of one submission, each on the day its own text names.
const submissionOf = (S, text) => readLogText(S, text, { today: TODAY }).sessions
  .map(s => ({ iso: s.proposedDate, name: s.name, note: s.note, items: s.items }))

// A past squat day: one set of 80x5, the bar a later session is held against.
const squatDay = (over = {}) => ({
  id: 'w0', d: '2026-09-01', start: backfillStart('2026-09-01', '18:00'), end: backfillStart('2026-09-01', '19:00'),
  name: 'Legs', vol: 400, prs: [],
  entries: [{ id: '0043', target: { id: '0043', mode: 'reps', sets: 5, reps: 5 }, sets: [{ w: 80, r: 5, done: true }] }],
  ...over,
})

describe('buildLogTextSession', () => {
  it('builds the same active shape beginBackfill builds for a reviewed session', () => {
    const S = profile({ workouts: [squatDay()] })
    const session = reviewed(S, 'Push day\n\nSquat 100x5x3', '2026-09-03')
    const before = JSON.stringify({ S, session })
    const active = buildLogTextSession(S, session, { time: '07:30', durationMin: 45, replaceId: null })
    const start = backfillStart('2026-09-03', '07:30')
    expect(active).toMatchObject({
      d: '2026-09-03', start, routineIds: [], name: 'Push day', customName: true,
      bw: null, cur: 0, backfill: { durationMin: 45, replaceId: null }, workoutView: 'cards',
    })
    expect(typeof active.id).toBe('string')
    expect(active.id.length).toBeGreaterThan(0)
    // The entries a from-text backfill opens with: the understood items against the history
    // before that day.
    expect(active.entries).toEqual(logTextEntries(historyAsOf(S, { d: '2026-09-03', start, replaceId: null }), session.items))
    expect(active.entries.map(e => e.id)).toEqual(['0043'])
    // Nothing given is touched.
    expect(JSON.stringify({ S, session })).toBe(before)
  })

  it('falls back to Freestyle with no name, and passes a note and a given id through', () => {
    const S = profile()
    const named = buildLogTextSession(S, reviewed(S, 'Push day\n\nSquat 100x5', '2026-09-03', { note: 'felt good' }), choices)
    expect(named.name).toBe('Push day')
    expect(named.note).toBe('felt good')
    const anon = buildLogTextSession(S, reviewed(S, 'Squat 100x5', '2026-09-03'), choices)
    expect(anon.name).toBe('Freestyle')
    expect('customName' in anon).toBe(false)
    expect('note' in anon).toBe(false)
    const fixed = buildLogTextSession(S, reviewed(S, 'Squat 100x5', '2026-09-03', { id: 'fixed-id' }), choices)
    expect(fixed.id).toBe('fixed-id')
    // Two builds mint two ids.
    const other = buildLogTextSession(S, reviewed(S, 'Squat 100x5', '2026-09-03'), choices)
    expect(other.id).not.toBe(fixed.id)
    const listed = buildLogTextSession(profile({ workoutView: 'list' }), reviewed(S, 'Squat 100x5', '2026-09-03'), choices)
    expect(listed.workoutView).toBe('list')
  })

  it('holds the session against the history before its day, no later', () => {
    const past = squatDay()
    const future = squatDay({
      id: 'w9', d: '2026-09-10', start: backfillStart('2026-09-10', '18:00'),
      entries: [{ id: '0043', target: { id: '0043', mode: 'reps', sets: 9, reps: 1 }, sets: Array.from({ length: 9 }, () => ({ w: 200, r: 1, done: true })) }],
    })
    const S = profile({ workouts: [past, future] })
    const session = reviewed(S, 'Squat 100x5x3', '2026-09-03')
    const active = buildLogTextSession(S, session, choices)
    // Last time's shape is the past day's one set, not the future day's nine.
    expect(active.entries[0].target.sets).toBe(1)
    // Exactly what the history before that day builds, and nothing the future adds.
    const pastOnly = profile({ workouts: [past] })
    expect(active.entries).toEqual(buildLogTextSession(pastOnly, session, choices).entries)
    expect(active.entries).not.toEqual(buildLogTextSession(profile(), session, choices).entries)
  })

  it('leaves the workout it replaces out of the history', () => {
    const replaced = squatDay({
      id: 'wR', d: '2026-09-03', start: backfillStart('2026-09-03', '07:00'),
      entries: [{ id: '0043', target: { id: '0043', mode: 'reps', sets: 5, reps: 5 }, sets: Array.from({ length: 5 }, () => ({ w: 90, r: 5, done: true })) }],
    })
    const S = profile({ workouts: [squatDay(), replaced] })
    const session = reviewed(S, 'Squat 100x5x3', '2026-09-03')
    const again = buildLogTextSession(S, session, { ...choices, replaceId: 'wR' })
    expect(again.entries[0].target.sets).toBe(1)
    const second = buildLogTextSession(S, session, choices)
    expect(second.entries[0].target.sets).toBe(5)
  })

  it('refuses a session with no day, nothing understood, or nothing at all', () => {
    const S = profile()
    const good = reviewed(S, 'Squat 100x5', '2026-09-03')
    expect(() => buildLogTextSession(S, { ...good, iso: undefined }, choices)).toThrow()
    expect(() => buildLogTextSession(S, { ...good, iso: '' }, choices)).toThrow()
    expect(() => buildLogTextSession(S, { iso: '2026-09-03', name: null, note: '', items: [] }, choices)).toThrow(/understood/)
    expect(() => buildLogTextSession(S, { iso: '2026-09-03', name: null, note: '', items: [{ at: 0, text: 'blah', kind: 'unknown' }] }, choices)).toThrow()
    expect(() => buildLogTextSession(S, null, choices)).toThrow()
  })
})

describe('finishLogTextSession', () => {
  const benchDay = { id: 'wL', d: '2026-09-09', start: backfillStart('2026-09-09', '18:00'), end: backfillStart('2026-09-09', '19:00'), name: 'Push', vol: 480, prs: [], entries: [{ id: '0025', target: { id: '0025', mode: 'reps' }, sets: [{ w: 60, r: 8, done: true }] }] }

  it('files the workout chronologically, stamped, with its volume and length', () => {
    const S = profile({ workouts: [squatDay(), benchDay] })
    const before = JSON.stringify(S)
    const session = reviewed(S, 'Squat 100x5x3', '2026-09-05')
    const active = buildLogTextSession(S, session, choices)
    const { state, workout, prs } = finishLogTextSession(S, active, { now: NOW })
    expect(state).not.toBe(S)
    expect(state.workouts.map(w => w.id)).toEqual(['w0', active.id, 'wL'])
    expect(workout).toBe(state.workouts[1])
    expect(workout).toMatchObject({ id: active.id, d: '2026-09-05', _ts: NOW, vol: 1500 })
    expect(workout.end - workout.start).toBe(45 * 60000)
    expect(workout.prs).toEqual(['0043'])
    expect(prs).toEqual(['0043'])
    expect(JSON.stringify(S)).toBe(before)
    expect(S.workouts).toHaveLength(2)
  })

  it('rebuilds the badges: a heavier backfill takes the later session\'s badge', () => {
    const later = squatDay({ id: 'wL', d: '2026-09-09', start: backfillStart('2026-09-09', '18:00'), prs: ['0043'], entries: [{ id: '0043', target: { id: '0043', mode: 'reps' }, sets: [{ w: 100, r: 5, done: true }] }] })
    const S = profile({ workouts: [squatDay(), later] })
    const active = buildLogTextSession(S, reviewed(S, 'Squat 120x5', '2026-09-05'), choices)
    const { state, workout, prs } = finishLogTextSession(S, active, { now: NOW })
    expect(workout.prs).toEqual(['0043'])
    expect(prs).toEqual(['0043'])
    expect(state.workouts.find(w => w.id === 'wL').prs).toEqual([])
  })

  it('replaces the chosen workout and carries its note, still stamped', () => {
    const replaced = squatDay({ id: 'wR', d: '2026-09-03', start: backfillStart('2026-09-03', '07:00'), note: 'knee felt off', entries: [{ id: '0043', target: { id: '0043', mode: 'reps' }, sets: [{ w: 90, r: 5, done: true }] }] })
    const S = profile({ workouts: [squatDay(), replaced] })
    const active = buildLogTextSession(S, reviewed(S, 'Squat 100x5', '2026-09-03'), { ...choices, replaceId: 'wR' })
    const { state, workout } = finishLogTextSession(S, active, { now: NOW })
    expect(state.workouts.map(w => w.id)).toEqual(['w0', active.id])
    expect(workout.note).toBe('knee felt off')
    expect(workout._ts).toBe(NOW)
  })

  it('only finishes a backfilled session', () => {
    const S = profile()
    expect(() => finishLogTextSession(S, { id: 'x', entries: [] }, { now: NOW })).toThrow()
    expect(() => finishLogTextSession(S, null, { now: NOW })).toThrow()
  })
})

describe('saveLogTextSessions', () => {
  const twoDays = '2026-09-03\n\nSquat 100x5x3\n\n2026-09-05\n\nSquat 100x5'

  it('saves two sessions in order, the second seeing the first\'s saved workout', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const [A, B] = submissionOf(S0, twoDays)
    const { state, results } = saveLogTextSessions(S0, [A, B], choices, { now: NOW })
    expect(results.map(r => r.status)).toEqual(['saved', 'saved'])
    expect(results).toHaveLength(2)
    const [idA, idB] = results.map(r => r.id)
    expect(typeof idA).toBe('string')
    expect(idA).not.toBe(idB)
    const [, wA, wB] = state.workouts
    expect(state.workouts.map(w => w.id)).toEqual(['w0', idA, idB])
    // The first sets the bar at 100, so the second's 100 is no record.
    expect(wA.prs).toEqual(['0043'])
    expect(wB.prs).toEqual([])
    expect(results[0].prs).toEqual(['0043'])
    expect(results[1].prs).toEqual([])
    // Its entries opened against the first's saved workout, not the original history.
    const alone = buildLogTextSession(S0, B, choices)
    expect(wB.entries[0].target).not.toEqual(alone.entries[0].target)
    expect(wB.entries[0].target.sets).toBe(3)
    // On its own it would have been a record.
    const solo = finishLogTextSession(S0, buildLogTextSession(S0, { ...B, id: 'solo-b' }, choices), { now: NOW })
    expect(solo.prs).toEqual(['0043'])
  })

  it('writes nothing a second time when retried with the same ids', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const [A, B] = submissionOf(S0, twoDays)
    const first = saveLogTextSessions(S0, [A, B], choices, { now: NOW })
    const ids = first.results.map(r => r.id)
    const retry = saveLogTextSessions(first.state, [{ ...A, id: ids[0] }, { ...B, id: ids[1] }], choices, { now: NOW })
    expect(retry.results.map(r => r.status)).toEqual(['skipped', 'skipped'])
    expect(retry.state.workouts).toEqual(first.state.workouts)
    expect(retry.state.workouts).toHaveLength(3)
  })

  it('skips the ids on the explicit already-saved list', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const [A, B] = submissionOf(S0, twoDays)
    const { state, results } = saveLogTextSessions(S0, [{ ...A, id: 'id-a' }, { ...B, id: 'id-b' }], choices, { savedIds: ['id-a', 'never-seen'], now: NOW })
    expect(results.map(r => r.status)).toEqual(['skipped', 'saved'])
    expect(results[0].reason).toBeTruthy()
    expect(state.workouts.map(w => w.id)).toEqual(['w0', 'id-b'])
  })

  it('keeps going when one session fails, and reports it', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const [A, B] = submissionOf(S0, twoDays)
    const C = reviewed(S0, 'Bench 60x8', '2026-09-07')
    const bad = { ...B, iso: undefined }
    const snap = JSON.stringify([A, bad, C])
    const { state, results } = saveLogTextSessions(S0, [A, bad, C], choices, { now: NOW })
    // Nothing lost: every session has exactly one report.
    expect(results.map(r => r.status)).toEqual(['saved', 'failed', 'saved'])
    expect(results.map(r => r.index)).toEqual([0, 1, 2])
    expect(typeof results[1].reason).toBe('string')
    expect(results[1].reason).toMatch(/day/)
    expect(typeof results[1].id).toBe('string')
    expect(state.workouts.map(w => w.id)).toEqual(['w0', results[0].id, results[2].id])
    expect(JSON.stringify([A, bad, C])).toBe(snap)
  })

  it('reports a missing session and one with nothing understood, saving the rest', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const A = reviewed(S0, 'Squat 100x5', '2026-09-03')
    const empty = { iso: '2026-09-05', name: null, note: '', items: [] }
    const { state, results } = saveLogTextSessions(S0, [null, empty, A], choices, { now: NOW })
    expect(results.map(r => r.status)).toEqual(['failed', 'failed', 'saved'])
    expect(results[0].reason).toBeTruthy()
    expect(results[1].reason).toMatch(/understood/)
    expect(state.workouts.map(w => w.id)).toEqual(['w0', results[2].id])
  })

  it('never merges two sessions into one workout', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const [P, Q] = submissionOf(S0, '2026-09-03\n\nSquat 100x5\n\n2026-09-05\n\nBench 80x8')
    const { state, results } = saveLogTextSessions(S0, [P, Q], choices, { now: NOW })
    expect(results.map(r => r.status)).toEqual(['saved', 'saved'])
    expect(results[0].id).not.toBe(results[1].id)
    const [, wP, wQ] = state.workouts
    expect(wP.entries.map(e => e.id)).toEqual(['0043'])
    expect(wQ.entries.map(e => e.id)).toEqual(['0025'])
  })

  it('saves two identical sessions as two workouts, on the same day too', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const [P, Q] = submissionOf(S0, '2026-09-03\n\nSquat 100x5\n\n2026-09-03\n\nSquat 100x5')
    expect(P.iso).toBe('2026-09-03')
    expect(Q.iso).toBe('2026-09-03')
    const { state, results } = saveLogTextSessions(S0, [P, Q], choices, { now: NOW })
    expect(results.map(r => r.status)).toEqual(['saved', 'saved'])
    expect(state.workouts).toHaveLength(3)
    expect(state.workouts[1].entries.map(e => e.id)).toEqual(['0043'])
    expect(state.workouts[2].entries.map(e => e.id)).toEqual(['0043'])
  })

  it('never writes the same id twice in one submission', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const [A, B] = submissionOf(S0, twoDays)
    const { state, results } = saveLogTextSessions(S0, [{ ...A, id: 'dup' }, { ...B, id: 'dup' }], choices, { now: NOW })
    expect(results.map(r => r.status)).toEqual(['saved', 'skipped'])
    expect(state.workouts.filter(w => w.id === 'dup')).toHaveLength(1)
  })

  it('leaves the state it is given alone, and saves nothing for no sessions', () => {
    const S0 = profile({ workouts: [squatDay()] })
    const before = JSON.stringify(S0)
    const [A, B] = submissionOf(S0, twoDays)
    saveLogTextSessions(S0, [A, B], choices, { now: NOW })
    expect(JSON.stringify(S0)).toBe(before)
    expect(S0.workouts).toHaveLength(1)
    const empty = saveLogTextSessions(S0, [], choices, { now: NOW })
    expect(empty.results).toEqual([])
    expect(empty.state.workouts).toEqual(S0.workouts)
  })
})

describe('finishLogTextSession rotation, targets and dayPlan', () => {
  const RTODAY = '2026-09-12'
  const RNOW = Date.parse(RTODAY + 'T10:00:00')
  const R_SINCE = Date.parse('2026-09-09T10:00:00')
  const rotRoutines = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
  // A finished workout on routine `id`, dated `d`, started just before RNOW so the time
  // clause counts it whatever its date (rotation.test.js).
  const qw = (id, d) => ({ id: 'w-' + id + d, d, start: RNOW - 1000, routineIds: [id], routineId: id, name: id === 'a' ? 'A' : 'B', entries: [] })

  it('marks the session target the entries used with the new workout id', () => {
    const S = profile({ workouts: [squatDay()], sessionTargets: { t1: { rid: 'r1', d: '2026-09-05', unit: 'kg', by: 'Coach Ana', _ts: 5, ex: [{ id: '0043', rows: [{ w: 100, r: 5 }] }] } } })
    const session = reviewed(S, 'Squat 100x5', '2026-09-05')
    const active = buildLogTextSession(S, session, choices)
    // A log from text never opens a target itself; the finish only marks what the entries say was used.
    active.entries[0].sessionTarget = { id: 't1' }
    const before = JSON.stringify(S.sessionTargets)
    const { state, workout } = finishLogTextSession(S, active, { now: NOW, today: TODAY })
    expect(state.sessionTargets.t1).toMatchObject({ used: workout.id, _ts: NOW })
    expect(workout.id).toBe(active.id)
    // The map given is untouched; the mark is on the copy.
    expect(JSON.stringify(S.sessionTargets)).toBe(before)
    expect(S.sessionTargets.t1.used).toBeUndefined()
  })

  it('refills a completed managed rotation pass, moving queue and rotation', () => {
    // A loop with a rest day: the pass at `at` is [a], already done, so the finish rolls it to [b].
    const S = profile({
      routines: rotRoutines,
      workouts: [qw('a', '2026-09-11')],
      rotation: { id: 'r1', sequence: ['a', 'rest', 'b'], label: 'My split', at: 0 },
      queue: { ids: ['a'], since: R_SINCE, startsOn: '2026-09-10', label: 'My split', rotationId: 'r1' },
      dayPlan: {},
    })
    const session = reviewed(S, 'Squat 100x5', '2026-09-05')
    const active = buildLogTextSession(S, session, choices)
    const { state } = finishLogTextSession(S, active, { now: RNOW, today: RTODAY })
    // The next segment, starting after the rest day past the closing workout.
    expect(state.queue.ids).toEqual(['b'])
    expect(state.queue.rotationId).toBe('r1')
    expect(state.queue.startsOn).toBe('2026-09-13')
    expect(state.rotation.at).toBe(2)
    expect(state.rotation.id).toBe('r1')
    // The pass given is untouched.
    expect(S.queue.ids).toEqual(['a'])
    expect(S.rotation.at).toBe(0)
  })

  it('sweeps future dayPlan pins of the pass it refills', () => {
    const S = profile({
      routines: rotRoutines,
      workouts: [qw('a', '2026-09-10'), qw('b', '2026-09-11')],
      rotation: { id: 'r1', sequence: ['a', 'b'], label: 'My split' },
      queue: { ids: ['a', 'b'], since: R_SINCE, startsOn: '2026-09-10', label: 'My split', rotationId: 'r1' },
      dayPlan: { '2026-09-13': 'a', '2026-09-14': 'b', '2026-09-09': 'a' },
    })
    const session = reviewed(S, 'Squat 100x5', '2026-09-05')
    const active = buildLogTextSession(S, session, choices)
    const { state } = finishLogTextSession(S, active, { now: RNOW, today: RTODAY })
    // The pass refilled (same ids, new dates, since the freestyle close credits none of them).
    expect(state.queue.ids).toEqual(['a', 'b'])
    expect(state.queue.startsOn).toBe('2026-09-12')
    // Future pins of the closing pass are gone; a past pin was never its business.
    expect(state.dayPlan).toEqual({ '2026-09-09': 'a' })
    expect(S.dayPlan).toEqual({ '2026-09-13': 'a', '2026-09-14': 'b', '2026-09-09': 'a' })
  })

  it('leaves the state it was given unmutated, including queue, rotation and dayPlan', () => {
    const S = profile({
      routines: rotRoutines,
      workouts: [qw('a', '2026-09-10'), qw('b', '2026-09-11')],
      rotation: { id: 'r1', sequence: ['a', 'b'], label: 'My split' },
      queue: { ids: ['a', 'b'], since: R_SINCE, startsOn: '2026-09-10', label: 'My split', rotationId: 'r1' },
      dayPlan: { '2026-09-13': 'a' },
      sessionTargets: { t1: { rid: 'r1', d: '2026-09-05', unit: 'kg', _ts: 5, ex: [{ id: '0043', rows: [{ w: 100, r: 5 }] }] } },
    })
    const before = JSON.stringify(S)
    const session = reviewed(S, 'Squat 100x5', '2026-09-05')
    const active = buildLogTextSession(S, session, choices)
    active.entries[0].sessionTarget = { id: 't1' }
    const { state } = finishLogTextSession(S, active, { now: RNOW, today: RTODAY })
    expect(JSON.stringify(S)).toBe(before)
    // And the copy did move: a refill, a sweep and a used mark.
    expect(state.queue.startsOn).toBe('2026-09-12')
    expect(state.dayPlan).toEqual({})
    expect(state.sessionTargets.t1.used).toBe(active.id)
  })
})
