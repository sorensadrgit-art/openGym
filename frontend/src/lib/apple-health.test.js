// N23 step 4: an Apple Health export.xml as health records (lib/apple-health.js). Synthetic exports
// in the shape the Health app writes (iOS 15 workouts with totals on the tag, iOS 16 and later with
// WorkoutStatistics); a real export is the acceptance test (D17).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { appleRecords, appleScanner, isAppleExport } from './apple-health.js'
import { activitiesFromHealthExport } from './activities.js'
import { importRecords, previewRecords } from './health-records.js'

const TZ = process.env.TZ
beforeEach(() => { process.env.TZ = 'UTC' })
afterEach(() => { process.env.TZ = TZ })

const head = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary|ClinicalRecord)*)>\n]>\n<HealthData locale="en_CH">\n <ExportDate value="2026-11-20 08:00:00 +0000"/>\n <Me HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexNotSet"/>\n'
const doc = body => head + body + '\n</HealthData>\n'
const rec = (type, start, end, value, { unit = 'count', source = 'Apple Watch' } = {}) =>
  ` <Record type="HKQuantityTypeIdentifier${type}" sourceName="${source}" sourceVersion="11.0" unit="${unit}" creationDate="${end}" startDate="${start}" endDate="${end}" value="${value}"/>\n`
const sleep = (value, start, end, source = 'Apple Watch') =>
  ` <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="${source}" sourceVersion="11.0" creationDate="${end}" startDate="${start}" endDate="${end}" value="HKCategoryValueSleepAnalysis${value}"/>\n`

// iOS 15: totals on the tag. The shape lib/activities.js activitiesFromHealthExport always read.
const oldRun = ` <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30.5" durationUnit="min" totalDistance="5.2" totalDistanceUnit="km" totalEnergyBurned="320" totalEnergyBurnedUnit="kcal" sourceName="Apple Watch" sourceVersion="8.0" creationDate="2026-11-10 07:31:00 +0000" startDate="2026-11-10 07:00:00 +0000" endDate="2026-11-10 07:30:30 +0000">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <WorkoutEvent type="HKWorkoutEventTypeSegment" date="2026-11-10 07:00:00 +0000" duration="5" durationUnit="min"/>
 </Workout>\n`
// iOS 16 and later: the totals in WorkoutStatistics, twice for a ride (the workout and its activity).
const newRide = ` <Workout workoutActivityType="HKWorkoutActivityTypeCycling" duration="62" durationUnit="min" sourceName="Apple Watch" sourceVersion="10.1" creationDate="2026-11-11 18:03:00 +0000" startDate="2026-11-11 17:00:00 +0000" endDate="2026-11-11 18:02:00 +0000">
  <WorkoutActivity uuid="A" startDate="2026-11-11 17:00:00 +0000" endDate="2026-11-11 18:02:00 +0000" duration="62" durationUnit="min">
   <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceCycling" startDate="2026-11-11 17:00:00 +0000" endDate="2026-11-11 18:02:00 +0000" sum="24.6" unit="km"/>
   <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="2026-11-11 17:00:00 +0000" endDate="2026-11-11 18:02:00 +0000" average="141.6" minimum="98" maximum="171" unit="count/min"/>
  </WorkoutActivity>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-11-11 17:00:00 +0000" endDate="2026-11-11 18:02:00 +0000" sum="2510" unit="kJ"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceCycling" startDate="2026-11-11 17:00:00 +0000" endDate="2026-11-11 18:02:00 +0000" sum="24.6" unit="km"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="2026-11-11 17:00:00 +0000" endDate="2026-11-11 18:02:00 +0000" average="141.6" minimum="98" maximum="171" unit="count/min"/>
 </Workout>\n`

const sessions = r => r.records.filter(x => x.kind === 'session')
const vitalsOf = r => Object.fromEntries(r.records.filter(x => x.kind === 'vital').map(({ d, kind, source, ...v }) => [d, v]))

describe('isAppleExport', () => {
  it('knows an export by its HealthData root, and nothing else', () => {
    expect(isAppleExport(doc(''))).toBe(true)
    expect(isAppleExport('<?xml version="1.0"?><gpx></gpx>')).toBe(false)
    expect(isAppleExport('Date,Weight\n2026-11-10,80')).toBe(false)
  })
  it('an unrelated file is unrecognised, not an empty import', () => {
    expect(appleRecords('<gpx></gpx>')).toMatchObject({ error: 'unrecognised', records: [] })
  })
})

describe('workouts', () => {
  it('a run with its totals on the tag keeps the id the old export import gave it', () => {
    const text = doc(oldRun)
    const [s] = sessions(appleRecords(text))
    expect(s).toMatchObject({ kind: 'session', source: 'apple', sport: 'run', start: Date.UTC(2026, 10, 10, 7), min: 31, km: 5.2, kcal: 320 })
    const [before] = activitiesFromHealthExport(text)
    expect(s.id).toBe(before.id)
  })

  it('a ride with WorkoutStatistics: distance, energy in kJ and heart rate, each counted once', () => {
    const [s] = sessions(appleRecords(doc(newRide)))
    expect(s).toMatchObject({ sport: 'ride', min: 62, km: 24.6, kcal: 600, hr: { avg: 142, max: 171 } })
  })

  it('miles and seconds are converted', () => {
    const run = oldRun.replace('duration="30.5" durationUnit="min"', 'duration="1830" durationUnit="s"').replace('totalDistance="5.2" totalDistanceUnit="km"', 'totalDistance="3.1" totalDistanceUnit="mi"')
    const [s] = sessions(appleRecords(doc(run)))
    expect(s.min).toBe(31)
    expect(s.km).toBeCloseTo(4.99, 2)
  })

  it('without heart rate statistics, the heart rate samples over the workout give it one', () => {
    const hr = ['2026-11-10 06:50:00', '2026-11-10 07:05:00', '2026-11-10 07:20:00', '2026-11-10 07:40:00']
      .map((t, i) => rec('HeartRate', t + ' +0000', t + ' +0000', [90, 140, 160, 100][i], { unit: 'count/min' })).join('')
    const [s] = sessions(appleRecords(doc(hr + oldRun)))
    expect(s.hr).toEqual({ avg: 150, max: 160 })
  })

  it('leaves out strength, gym cardio, walks, openGym’s own and anything under five minutes, and counts them', () => {
    const like = (type, extra = '') => oldRun.replace('HKWorkoutActivityTypeRunning', type).replace('sourceName="Apple Watch"', `sourceName="${extra || 'Apple Watch'}"`)
    const short = oldRun.replace('duration="30.5"', 'duration="4"').replace('HKWorkoutActivityTypeRunning', 'HKWorkoutActivityTypeSoccer')
    const r = appleRecords(doc([
      like('HKWorkoutActivityTypeTraditionalStrengthTraining'), like('HKWorkoutActivityTypeElliptical'),
      like('HKWorkoutActivityTypeWalking'), like('HKWorkoutActivityTypeRunning', 'openGym'), short, newRide,
    ].join('')))
    expect(sessions(r).map(s => s.sport)).toEqual(['ride'])
    expect(r.skipped).toBe(5)
  })

  it('an unknown activity type is other, never a guess', () => {
    const [s] = sessions(appleRecords(doc(oldRun.replace('HKWorkoutActivityTypeRunning', 'HKWorkoutActivityTypeCurling'))))
    expect(s.sport).toBe('other')
  })
})

// R12: laps. The Health app marks them with WorkoutEvent children of the workout (and, from iOS 16,
// of its WorkoutActivity as well, the same events twice): a start and a duration, no distance.
const ev = (type, date, dur, unit = 'min') => `  <WorkoutEvent type="HKWorkoutEventType${type}" date="${date}" duration="${dur}" durationUnit="${unit}"/>\n`
const lapped = events => ` <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="20" durationUnit="min" sourceName="Apple Watch" startDate="2026-11-12 07:00:00 +0000" endDate="2026-11-12 07:20:00 +0000">
${events} </Workout>\n`

describe('laps (R12)', () => {
  it('two lap events are two laps: each its start after the workout\'s and its length in seconds', () => {
    const [s] = sessions(appleRecords(doc(lapped(
      ev('Lap', '2026-11-12 07:00:00 +0000', 9.5) + ev('Lap', '2026-11-12 07:09:30 +0000', 630, 's')))))
    expect(s.laps).toEqual([{ o: 0, s: 570 }, { o: 570, s: 630 }])
  })

  it('lap events win over segments; the same events under the WorkoutActivity count once', () => {
    const events = ev('Segment', '2026-11-12 07:00:00 +0000', 10) + ev('Segment', '2026-11-12 07:10:00 +0000', 10) +
      ev('Lap', '2026-11-12 07:00:00 +0000', 5) + ev('Lap', '2026-11-12 07:05:00 +0000', 15) + ev('Pause', '2026-11-12 07:12:00 +0000', 0)
    const nested = `  <WorkoutActivity uuid="A" startDate="2026-11-12 07:00:00 +0000" endDate="2026-11-12 07:20:00 +0000" duration="20" durationUnit="min">\n${events}  </WorkoutActivity>\n`
    const [s] = sessions(appleRecords(doc(lapped(events + nested))))
    expect(s.laps).toEqual([{ o: 0, s: 300 }, { o: 300, s: 900 }])
  })

  it('a lap event with metadata inside it (not self-closing) is read the same', () => {
    const open = (date, dur) => `  <WorkoutEvent type="HKWorkoutEventTypeLap" date="${date}" duration="${dur}" durationUnit="min">\n   <MetadataEntry key="HKSwimmingStrokeStyle" value="2"/>\n  </WorkoutEvent>\n`
    const [s] = sessions(appleRecords(doc(lapped(open('2026-11-12 07:00:00 +0000', 10) + open('2026-11-12 07:10:00 +0000', 10)))))
    expect(s.laps).toEqual([{ o: 0, s: 600 }, { o: 600, s: 600 }])
  })

  it('with no lap events, segments that follow one another are the laps', () => {
    const [s] = sessions(appleRecords(doc(lapped(
      ev('Segment', '2026-11-12 07:00:00 +0000', 6) + ev('Segment', '2026-11-12 07:06:00 +0000', 6) + ev('Segment', '2026-11-12 07:12:00 +0000', 8)))))
    expect(s.laps).toEqual([{ o: 0, s: 360 }, { o: 360, s: 360 }, { o: 720, s: 480 }])
  })

  it('segments that overlap (kilometre and mile splits together) are no laps', () => {
    const [s] = sessions(appleRecords(doc(lapped(
      ev('Segment', '2026-11-12 07:00:00 +0000', 6) + ev('Segment', '2026-11-12 07:00:00 +0000', 9.6) +
      ev('Segment', '2026-11-12 07:06:00 +0000', 6) + ev('Segment', '2026-11-12 07:09:36 +0000', 9.6)))))
    expect(s.laps).toBeUndefined()
  })

  it('a lap outside the workout is left out; one lap left is no laps', () => {
    const [a] = sessions(appleRecords(doc(lapped(
      ev('Lap', '2026-11-12 06:50:00 +0000', 5) + ev('Lap', '2026-11-12 07:00:00 +0000', 10) + ev('Lap', '2026-11-12 07:10:00 +0000', 10) + ev('Lap', '2026-11-12 07:25:00 +0000', 5)))))
    expect(a.laps).toEqual([{ o: 0, s: 600 }, { o: 600, s: 600 }])
    const [b] = sessions(appleRecords(doc(lapped(ev('Lap', '2026-11-12 06:50:00 +0000', 5) + ev('Lap', '2026-11-12 07:00:00 +0000', 10)))))
    expect(b.laps).toBeUndefined()
  })

  it('a workout without laps is read as before', () => {
    const [s] = sessions(appleRecords(doc(oldRun)))
    expect(Object.keys(s)).not.toContain('laps')
  })

  it('the laps reach the activity, where the laps table reads them', () => {
    const S = { unit: 'kg' }
    importRecords(S, appleRecords(doc(lapped(ev('Lap', '2026-11-12 07:00:00 +0000', 10) + ev('Lap', '2026-11-12 07:10:00 +0000', 10)))).records, { now: 1 })
    expect(Object.values(S.activities).map(a => a.laps)).toEqual([[{ o: 0, s: 600 }, { o: 600, s: 600 }]])
  })
})

describe('daily vitals', () => {
  it('resting heart rate: the last of the day; HRV: the mean, as SDNN', () => {
    const r = appleRecords(doc(
      rec('RestingHeartRate', '2026-11-10 06:00:00 +0000', '2026-11-10 06:00:00 +0000', 54, { unit: 'count/min' }) +
      rec('RestingHeartRate', '2026-11-10 22:00:00 +0000', '2026-11-10 22:00:00 +0000', 51, { unit: 'count/min' }) +
      rec('HeartRateVariabilitySDNN', '2026-11-10 03:00:00 +0000', '2026-11-10 03:01:00 +0000', 40, { unit: 'ms' }) +
      rec('HeartRateVariabilitySDNN', '2026-11-10 09:00:00 +0000', '2026-11-10 09:01:00 +0000', 50, { unit: 'ms' })))
    expect(vitalsOf(r)['2026-11-10']).toEqual({ rhr: 51, hrv: 45, hrvKind: 'sdnn' })
  })

  it('a day is the day the Health app recorded it on, whatever this device’s time zone', () => {
    process.env.TZ = 'America/Los_Angeles'
    const r = appleRecords(doc(rec('RestingHeartRate', '2026-11-10 06:00:00 +0100', '2026-11-10 06:00:00 +0100', 55, { unit: 'count/min' })))
    expect(Object.keys(vitalsOf(r))).toEqual(['2026-11-10'])
  })

  it('steps: a day’s total from each source, the phone and the watch not added together', () => {
    const r = appleRecords(doc(
      rec('StepCount', '2026-11-10 08:00:00 +0000', '2026-11-10 08:10:00 +0000', 5000, { source: 'iPhone' }) +
      rec('StepCount', '2026-11-10 12:00:00 +0000', '2026-11-10 12:10:00 +0000', 3000, { source: 'iPhone' }) +
      rec('StepCount', '2026-11-10 08:00:00 +0000', '2026-11-10 12:10:00 +0000', 7000, { source: 'Apple Watch' }) +
      rec('StepCount', '2026-11-11 08:00:00 +0000', '2026-11-11 08:10:00 +0000', 900, { source: 'Apple Watch' })))
    expect(vitalsOf(r)['2026-11-10'].steps).toBe(8000)
    expect(vitalsOf(r)['2026-11-11'].steps).toBe(900)
  })

  it('sleep: the stages asleep, less the awake stretches, on the day the night ends', () => {
    const r = appleRecords(doc(
      sleep('InBed', '2026-11-09 22:30:00 +0000', '2026-11-10 06:45:00 +0000', 'iPhone') +
      sleep('AsleepCore', '2026-11-09 23:00:00 +0000', '2026-11-10 02:00:00 +0000') +
      sleep('AsleepDeep', '2026-11-10 02:00:00 +0000', '2026-11-10 03:00:00 +0000') +
      sleep('Awake', '2026-11-10 03:00:00 +0000', '2026-11-10 03:20:00 +0000') +
      sleep('AsleepREM', '2026-11-10 03:20:00 +0000', '2026-11-10 06:20:00 +0000')))
    expect(vitalsOf(r)['2026-11-10'].sleepMin).toBe(7 * 60)
  })

  it('an older tracker with only "in bed" and "asleep" is read the same way', () => {
    const r = appleRecords(doc(sleep('Asleep', '2026-11-09 23:00:00 +0000', '2026-11-10 06:30:00 +0000', 'AutoSleep')))
    expect(vitalsOf(r)['2026-11-10'].sleepMin).toBe(450)
  })

  it('sleep is read on the clock it was recorded on, not this device\'s', () => {
    process.env.TZ = 'UTC'
    const r = appleRecords(doc(sleep('Asleep', '2026-11-09 23:00:00 +0900', '2026-11-10 07:00:00 +0900')))
    expect(vitalsOf(r)['2026-11-10']?.sleepMin).toBe(8 * 60)
  })

  it('implausible readings are dropped, not stored', () => {
    const r = appleRecords(doc(rec('RestingHeartRate', '2026-11-10 06:00:00 +0000', '2026-11-10 06:00:00 +0000', 4, { unit: 'count/min' })))
    expect(vitalsOf(r)).toEqual({})
  })
})

describe('body', () => {
  it('weight in pounds or kilograms as kilograms; body fat from the fraction Health stores', () => {
    const r = appleRecords(doc(
      rec('BodyMass', '2026-11-10 07:00:00 +0000', '2026-11-10 07:00:00 +0000', 176.4, { unit: 'lb', source: 'Withings' }) +
      rec('BodyMass', '2026-11-11 07:05:00 +0000', '2026-11-11 07:05:00 +0000', 79.6, { unit: 'kg', source: 'Withings' }) +
      rec('BodyFatPercentage', '2026-11-10 07:00:00 +0000', '2026-11-10 07:00:00 +0000', 0.182, { unit: '%', source: 'Withings' })))
    const w = r.records.filter(x => x.kind === 'weight')
    expect(w).toHaveLength(2)
    expect(w[0]).toMatchObject({ d: '2026-11-10', at: '07:00' })
    expect(w[0].kg).toBeCloseTo(80.01, 2)
    expect(w[1]).toMatchObject({ d: '2026-11-11', at: '07:05', kg: 79.6 })
    expect(r.records.filter(x => x.kind === 'bodyFat')).toEqual([{ kind: 'bodyFat', source: 'apple', d: '2026-11-10', pct: 18.2 }])
  })
})

describe('reading in pieces', () => {
  const all = doc(
    rec('HeartRate', '2026-11-10 07:05:00 +0000', '2026-11-10 07:05:00 +0000', 150, { unit: 'count/min' }) + oldRun + newRide +
    lapped(ev('Lap', '2026-11-12 07:00:00 +0000', 10) + ev('Lap', '2026-11-12 07:10:00 +0000', 10)) +
    rec('StepCount', '2026-11-10 08:00:00 +0000', '2026-11-10 08:10:00 +0000', 5000) +
    sleep('AsleepCore', '2026-11-09 23:00:00 +0000', '2026-11-10 06:00:00 +0000') +
    rec('BodyMass', '2026-11-10 07:00:00 +0000', '2026-11-10 07:00:00 +0000', 80, { unit: 'kg' }))

  it.each([1, 7, 64, 4096])('fed %i characters at a time, reads what the whole file gives', size => {
    const scan = appleScanner()
    for (let i = 0; i < all.length; i += size) scan.push(all.slice(i, i + size))
    expect(scan.finish()).toEqual(appleRecords(all))
  })
})

describe('into the app', () => {
  it('imports once: the same export again adds nothing, and the preview says so', () => {
    const { records } = appleRecords(doc(oldRun + rec('RestingHeartRate', '2026-11-10 06:00:00 +0000', '2026-11-10 06:00:00 +0000', 52, { unit: 'count/min' })))
    const S = { unit: 'kg' }
    const first = importRecords(S, records, { now: 1 })
    expect(first.activities).toBe(1)
    expect(first.vitals).toBe(1)
    expect(previewRecords(S, records).kinds.session).toEqual({ total: 1, fresh: 0 })
    expect(importRecords(S, records, { now: 2 })).toMatchObject({ activities: 0, vitals: 0 })
  })

  it('a workout keeps the day the Health app recorded it on, wherever it is imported', () => {
    process.env.TZ = 'UTC'
    const late = ' <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="Apple Watch" startDate="2026-11-10 00:30:00 +0900" endDate="2026-11-10 01:00:00 +0900"></Workout>\n'
    const S = { unit: 'kg' }
    importRecords(S, appleRecords(doc(late)).records, { now: 1 })
    expect(Object.values(S.activities).map(a => a.d)).toEqual(['2026-11-10'])
    expect(Object.values(S.activities).map(a => a.d)).toEqual(activitiesFromHealthExport(doc(late)).map(a => a.d))
  })

  it('a run imported before N23 through Data & backup is not imported again', () => {
    const text = doc(oldRun)
    const S = { activities: Object.fromEntries(activitiesFromHealthExport(text).map(({ id, ...a }) => [id, { ...a, _ts: 1 }])) }
    expect(importRecords(S, appleRecords(text).records, { now: 2 }).activities).toBe(0)
  })
})
