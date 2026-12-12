import { describe, it, expect } from 'vitest'
import {
  readActivity, activitiesOf, withActivity, activityTotals, activityStimuli, activityFromHealth, mergeHealthActivities,
  sportOfName, activitiesFromHealthExport, splitSportWorkouts, mergeImportedActivities, isOwnRecord, hkSportName, activityLine,
  LAPS_MAX, fmtActivityDist,
} from './activities.js'
import { streakInfo } from './streak.js'
import { fatigueOf } from './recovery.js'
import { parseImport, mergeImport } from './import-csv.js'

const at = (iso, h = 18) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).getTime()

describe('activities: the stored entry', () => {
  it('reads a clean entry and drops broken ones', () => {
    expect(readActivity({ d: '2026-11-02', sport: 'run', min: 42.4, km: 8.123, src: 'hc' })).toEqual({ d: '2026-11-02', sport: 'run', min: 42, km: 8.12, src: 'hc' })
    expect(readActivity({ d: '2026-11-02', sport: 'quidditch', min: 30 }).sport).toBe('other')
    expect(readActivity({ d: '2026-11-02', sport: 'run', min: 0 })).toBe(null)
    expect(readActivity({ d: 'yesterday', sport: 'run', min: 30 })).toBe(null)
    expect(readActivity({ _ts: 5 })).toBe(null)
  })
  it('a removal is a stamped empty entry, so it syncs and stays gone', () => {
    let map = withActivity({}, 'a1', { d: '2026-11-02', sport: 'football', min: 90 }, 10)
    expect(activitiesOf({ activities: map })).toHaveLength(1)
    map = withActivity(map, 'a1', null, 20)
    expect(map.a1).toEqual({ _ts: 20 })
    expect(activitiesOf({ activities: map })).toEqual([])
  })
  it('adds up a month', () => {
    const S = { activities: {
      a: { d: '2026-10-03', sport: 'run', min: 40, km: 8 }, b: { d: '2026-10-10', sport: 'run', min: 50, km: 10.5 },
      c: { d: '2026-10-10', sport: 'racket', min: 60 }, d: { d: '2026-09-30', sport: 'run', min: 30 },
    } }
    const tot = activityTotals(S, '2026-10-01', '2026-10-31')
    expect(tot).toMatchObject({ n: 3, min: 150, km: 18.5, days: 2 })
    expect(tot.sports[0]).toMatchObject({ sport: 'run', n: 2, min: 90 })
    expect(activityLine({ sport: 'run', min: 42, km: 8.1 })).toBe('Run · {0} min · 8.1 km')
  })
})

describe('activities: the laps of an imported run or ride (R12)', () => {
  const run = laps => ({ d: '2026-11-02', sport: 'run', min: 10, at: 1, src: 'import', laps })
  const lap = (o, s, m, extra = {}) => ({ o, s, m, ...extra })

  it('keeps two or more laps, rounded to whole seconds and metres, with what each lap had', () => {
    const a = readActivity(run([lap(0, 299.6, 1000.4, { hr: 150.2, up: 12.4, kcal: 70.6 }), lap(299.6, 300.2, 1000, { hr: 158 })]))
    expect(a.laps).toEqual([{ o: 0, s: 300, m: 1000, hr: 150, up: 12, kcal: 71 }, { o: 300, s: 300, m: 1000, hr: 158 }])
  })

  it('an entry without laps reads exactly as before, and one lap is no table', () => {
    expect(readActivity({ d: '2026-11-02', sport: 'run', min: 42, src: 'hc' })).toEqual({ d: '2026-11-02', sport: 'run', min: 42, src: 'hc' })
    expect(readActivity(run([lap(0, 600, 2000)]))).not.toHaveProperty('laps')
    expect(readActivity(run([]))).not.toHaveProperty('laps')
    expect(readActivity(run('3 laps'))).not.toHaveProperty('laps')
  })

  it('drops a lap with no length and an implausible value, never the activity', () => {
    const a = readActivity(run([lap(0, 300, 1000, { hr: 400, up: -3, kcal: 'x' }), lap(300, 0, 5), null, lap(300, 300, -1), lap(600, 300, 1000)]))
    expect(a.min).toBe(10)
    expect(a.laps).toEqual([{ o: 0, s: 300, m: 1000 }, { o: 300, s: 300 }, { o: 600, s: 300, m: 1000 }])
    // What is left of a broken list is one lap: no laps at all.
    expect(readActivity(run([lap(0, 300, 1000), lap(300, 0, 1000)]))).not.toHaveProperty('laps')
  })

  it(`keeps at most ${LAPS_MAX}: a file with more keeps none, so a table never stops partway`, () => {
    const many = n => Array.from({ length: n }, (_, i) => lap(i * 60, 60, 200))
    expect(readActivity(run(many(LAPS_MAX))).laps).toHaveLength(LAPS_MAX)
    expect(readActivity(run(many(LAPS_MAX + 1)))).not.toHaveProperty('laps')
  })

  it('an edit (the note, the sport) keeps the laps; a removal takes them with it', () => {
    const laps = [lap(0, 300, 1000), lap(300, 280, 1000)]
    let map = withActivity({}, 'i1', run(laps), 10)
    const [a] = activitiesOf({ activities: map })
    map = withActivity(map, 'i1', { ...a, note: 'windy' }, 20)
    expect(map.i1).toMatchObject({ note: 'windy', laps, _ts: 20 })
    map = withActivity(map, 'i1', null, 30)
    expect(map.i1).toEqual({ _ts: 30 })
  })

  it('an imported list keeps the laps; the same id twice is still one entry with one set of laps', () => {
    const laps = [lap(0, 300, 1000), lap(300, 280, 1000)]
    const S = { activities: {} }
    expect(mergeImportedActivities(S, [{ id: 'i1', ...run(laps) }], 5)).toBe(1)
    expect(mergeImportedActivities(S, [{ id: 'i1', ...run([...laps, lap(580, 100, 300)]) }], 6)).toBe(0)
    expect(S.activities.i1.laps).toEqual(laps)
  })
})

describe('activities: the week streak', () => {
  const S = { workouts: [{ id: 'w', d: '2026-10-19', entries: [] }], activities: { a: { d: '2026-10-28', sport: 'football', min: 90 } } }
  it('counts only when the profile opted in', () => {
    expect(streakInfo(S, '2026-10-30').current).toBe(1)
    expect(streakInfo({ ...S, activityStreak: true }, '2026-10-30').current).toBe(2)
  })
  it('a removed activity counts for nothing', () => {
    expect(streakInfo({ ...S, activityStreak: true, activities: { a: { _ts: 3 } } }, '2026-10-30').current).toBe(1)
  })
})

describe('activities: the recovery model', () => {
  it('football tires the legs and leaves the arms alone', () => {
    const now = at('2026-11-02', 21)
    const S = { activities: { a: { d: '2026-11-02', sport: 'football', min: 90, at: at('2026-11-02', 18) } } }
    const f = fatigueOf([], now, { activities: activityStimuli(S, now) })
    expect(f.quadriceps).toBeGreaterThan(0.4)
    expect(f.hamstring).toBeGreaterThan(0.4)
    expect(f.biceps).toBe(0)
    // nothing without activities, and nothing once switched off
    expect(fatigueOf([], now).quadriceps).toBe(0)
    expect(activityStimuli({ ...S, activityRecovery: false }, now)).toEqual([])
  })
  it('fades with time and never counts the future', () => {
    const S = { activities: { a: { d: '2026-11-02', sport: 'run', min: 45, at: at('2026-11-02', 7) } } }
    const soon = at('2026-11-02', 9), later = at('2026-11-05', 9)
    const a = fatigueOf([], soon, { activities: activityStimuli(S, soon) }).calves
    const b = fatigueOf([], later, { activities: activityStimuli(S, later) }).calves
    expect(a).toBeGreaterThan(b)
    expect(activityStimuli(S, at('2026-11-01'))).toEqual([])
  })
})

describe('activities: from the health store', () => {
  const now = at('2026-11-03', 12)
  const rec = { id: 'hc-1', sport: 'run', start: at('2026-11-02', 7), end: at('2026-11-02', 7) + 42 * 60e3, origin: 'com.strava' }
  it('takes a run from Strava, with its day and minutes', () => {
    expect(activityFromHealth(rec, {}, 'hc', now)).toMatchObject({ d: '2026-11-02', sport: 'run', min: 42, src: 'hc' })
  })
  it('skips openGym\'s own, strength, gym cardio, walks, short ones and the future', () => {
    expect(isOwnRecord({ origin: 'ch.duartesantos.opengym' })).toBe(true)
    expect(isOwnRecord({ origin: 'ch.opengym.app.watchkitapp' })).toBe(true)
    expect(isOwnRecord({ clientId: 'opengym-w-1' })).toBe(true)
    expect(activityFromHealth({ ...rec, origin: 'ch.opengym.app' }, {}, 'ah', now)).toBe(null)
    for (const sport of ['strength', 'gym', 'walk']) expect(activityFromHealth({ ...rec, sport }, {}, 'hc', now)).toBe(null)
    expect(activityFromHealth({ ...rec, end: rec.start + 3 * 60e3 }, {}, 'hc', now)).toBe(null)
    expect(activityFromHealth(rec, {}, 'hc', at('2026-11-01'))).toBe(null)
  })
  it('skips one that lies over a workout logged here (the treadmill the watch also saved)', () => {
    const S = { workouts: [{ id: 'w', d: '2026-11-02', start: rec.start - 10 * 60e3, end: rec.end + 5 * 60e3 }] }
    expect(activityFromHealth(rec, S, 'hc', now)).toBe(null)
  })
  it('merges once, and never brings a removed one back', () => {
    const S = {}
    expect(mergeHealthActivities(S, [rec], { src: 'hc', now })).toHaveLength(1)
    expect(mergeHealthActivities(S, [rec], { src: 'hc', now })).toHaveLength(0)
    const id = Object.keys(S.activities)[0]
    S.activities = withActivity(S.activities, id, null, now)
    expect(mergeHealthActivities(S, [rec], { src: 'hc', now })).toHaveLength(0)
    expect(activitiesOf(S)).toEqual([])
  })
})

describe('activities: imports', () => {
  it('names a sport, and leaves gym cardio alone', () => {
    expect(sportOfName('Padel with Tom')).toBe('racket')
    expect(sportOfName('Fußball')).toBe('football')
    expect(sportOfName('Bouldering')).toBe('climb')
    expect(sportOfName('Running')).toBe('run')
    expect(sportOfName('Treadmill run')).toBe(null)
    expect(sportOfName('Rowing machine')).toBe(null)
    expect(sportOfName('Bench Press (Barbell)')).toBe(null)
    expect(hkSportName('HKWorkoutActivityTypeSoccer')).toBe('football')
    expect(hkSportName('HKWorkoutActivityTypeSomethingNew')).toBe('other')
  })
  it('reads the runs and matches of an Apple Health export, and skips openGym, strength and walks', () => {
    const xml = `<?xml version="1.0"?><HealthData>
      <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="42.5" durationUnit="min" totalDistance="8.2" totalDistanceUnit="km" sourceName="Strava" startDate="2026-10-05 07:00:00 +0200" endDate="2026-10-05 07:42:30 +0200"><MetadataEntry key="x" value="y"/></Workout>
      <Workout workoutActivityType="HKWorkoutActivityTypeTennis" duration="1.5" durationUnit="hr" sourceName="Watch" startDate="2026-10-06 18:00:00 +0200" endDate="2026-10-06 19:30:00 +0200"/>
      <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="60" durationUnit="min" sourceName="openGym" startDate="2026-10-07 18:00:00 +0200"/>
      <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="30" durationUnit="min" sourceName="Watch" startDate="2026-10-08 12:00:00 +0200"/>
      <Workout workoutActivityType="HKWorkoutActivityTypeSoccer" duration="90" durationUnit="min" sourceName="openGym" startDate="2026-10-09 12:00:00 +0200"/>
    </HealthData>`
    const list = activitiesFromHealthExport(xml)
    expect(list.map(a => [a.d, a.sport, a.min, a.km ?? null])).toEqual([['2026-10-05', 'run', 43, 8.2], ['2026-10-06', 'racket', 90, null]])
    // through the import itself: an export with no weigh-in is still something to import
    const parsed = parseImport(xml, { unit: 'kg' })
    expect(parsed.kind).toBe('bodyweight')
    expect(parsed.activities).toHaveLength(2)
    const S = { workouts: [], bodyweight: [], customEx: [], exWeights: {} }
    expect(mergeImport(S, parsed).activities).toBe(2)
    expect(mergeImport(S, parsed).activities).toBe(0)
    expect(activitiesOf(S)).toHaveLength(2)
  })
  it('turns a session that was only sport into an activity and keeps a real workout', () => {
    const nameOf = e => ({ c1: 'Padel', c2: 'Bench Press', c3: 'Football' })[e.id] || ''
    const workouts = [
      { d: '2026-10-01', start: at('2026-10-01'), name: 'Padel night', entries: [{ id: 'c1', sets: [{ min: 75, done: true }] }] },
      { d: '2026-10-02', name: 'Push', entries: [{ id: 'c2', sets: [{ w: 80, r: 5, done: true }] }, { id: 'c1', sets: [{ min: 10, done: true }] }] },
      { d: '2026-10-03', name: 'Imported', entries: [{ id: 'c3', sets: [{ min: 45, done: true }, { min: 45, done: true }] }] },
    ]
    const { workouts: kept, activities } = splitSportWorkouts(workouts, nameOf)
    expect(kept.map(w => w.d)).toEqual(['2026-10-02'])
    expect(activities.map(a => [a.d, a.sport, a.min, a.title])).toEqual([['2026-10-01', 'racket', 75, 'Padel night'], ['2026-10-03', 'football', 90, 'Football']])
    const S = {}
    expect(mergeImportedActivities(S, activities)).toBe(2)
    expect(mergeImportedActivities(S, activities)).toBe(0)
  })
})


describe('activities: a distance on screen', () => {
  const tr = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[i])
  it('follows the distance unit the pace helpers use, not the weight unit alone', () => {
    expect(fmtActivityDist(10, { unit: 'kg' }, tr)).toBe('10 km')
    expect(fmtActivityDist(10, { unit: 'lb' }, tr)).toBe('6.2 mi')
    // Pounds with km/h chosen: kilometres, as the laps table and the pace show.
    expect(fmtActivityDist(10, { unit: 'lb', speedUnit: 'kmh' }, tr)).toBe('10 km')
    expect(fmtActivityDist(10, { unit: 'kg', speedUnit: 'mph' }, tr)).toBe('6.2 mi')
    expect(fmtActivityDist(8.123, { unit: 'kg' }, tr)).toBe('8.1 km')
  })
})
