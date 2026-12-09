// N23 step 7: an Android Health Connect export (Settings, Health Connect, Export data: a zip with
// health_connect_export.db, a copy of the phone's Health Connect database) as health records.
// The database here is built by real SQLite with the table layout of AOSP
// packages/modules/HealthFitness (service/.../storage/datatypehelpers/*Helper.java): synthetic
// until a real export is at hand (decision D17).
import { describe, it, expect, afterAll } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openSqlite } from './sqlite-read.js'
import { isHealthConnectDb, healthConnectRecords } from './health-connect.js'
import { healthActivityId } from './activities.js'
import { importRecords } from './health-records.js'

const dir = mkdtempSync(join(tmpdir(), 'og-hc-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let n = 0

const BASE = 'row_id INTEGER PRIMARY KEY AUTOINCREMENT, uuid BLOB NOT NULL UNIQUE, last_modified_time INTEGER, client_record_id TEXT, client_record_version TEXT, device_info_id INTEGER, app_info_id INTEGER, recording_method INTEGER, dedupe_hash BLOB UNIQUE'
const INTERVAL = 'start_time INTEGER, start_zone_offset INTEGER, end_time INTEGER, end_zone_offset INTEGER, local_date INTEGER'
const INSTANT = 'time INTEGER, zone_offset INTEGER, local_date INTEGER'
const SCHEMA = `
  CREATE TABLE application_info_table (row_id INTEGER PRIMARY KEY AUTOINCREMENT, package_name TEXT NOT NULL UNIQUE, app_name TEXT, app_icon BLOB, color_hash INTEGER);
  CREATE TABLE exercise_session_record_table (${BASE}, ${INTERVAL}, notes TEXT, exercise_type INTEGER NOT NULL, title TEXT, has_route INTEGER, planned_exercise_session_id BLOB);
  CREATE TABLE exercise_laps_table (parent_key INTEGER NOT NULL, lap_start_time INTEGER NOT NULL, lap_end_time INTEGER NOT NULL, lap_length REAL, FOREIGN KEY (parent_key) REFERENCES exercise_session_record_table(row_id) ON DELETE CASCADE);
  CREATE TABLE heart_rate_record_table (${BASE}, ${INTERVAL});
  CREATE TABLE heart_rate_record_series_table (parent_key INTEGER NOT NULL, beats_per_minute INTEGER NOT NULL, epoch_millis INTEGER NOT NULL, FOREIGN KEY (parent_key) REFERENCES heart_rate_record_table(row_id) ON DELETE CASCADE);
  CREATE TABLE steps_record_table (${BASE}, ${INTERVAL}, count INTEGER NOT NULL);
  CREATE TABLE distance_record_table (${BASE}, ${INTERVAL}, distance REAL NOT NULL);
  CREATE TABLE active_calories_burned_record_table (${BASE}, ${INTERVAL}, energy REAL NOT NULL);
  CREATE TABLE total_calories_burned_record_table (${BASE}, ${INTERVAL}, energy REAL NOT NULL);
  CREATE TABLE resting_heart_rate_record_table (${BASE}, ${INSTANT}, beats_per_minute INTEGER NOT NULL);
  CREATE TABLE heart_rate_variability_rmssd_record_table (${BASE}, ${INSTANT}, heart_rate_variability_millis REAL NOT NULL);
  CREATE TABLE sleep_session_record_table (${BASE}, ${INTERVAL}, notes TEXT, title TEXT);
  CREATE TABLE sleep_stages_table (parent_key INTEGER NOT NULL, stage_start_time INTEGER NOT NULL, stage_end_time INTEGER NOT NULL, stage_type INTEGER NOT NULL, FOREIGN KEY (parent_key) REFERENCES sleep_session_record_table(row_id) ON DELETE CASCADE);
  CREATE TABLE weight_record_table (${BASE}, ${INSTANT}, weight REAL NOT NULL);
  CREATE TABLE body_fat_record_table (${BASE}, ${INSTANT}, percentage REAL NOT NULL);`

const T = s => Date.parse(s) // an instant, written in UTC
const H = 3600, CEST = 2 * H // zone offsets are in seconds
const uuidOf = i => Uint8Array.from({ length: 16 }, (_, k) => (k === 15 ? i : (k * 17 + i) & 255))
const uuidText = u => {
  const h = Array.from(u, b => b.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// A Health Connect database with `fill(add)`: add(table, values) inserts a row, giving it a uuid
// and the app it came from ('watch' or 'phone' or a package name).
function hcDb(fill, schema = SCHEMA) {
  const path = join(dir, `hc${n++}.db`)
  const db = new DatabaseSync(path)
  db.exec(schema)
  const apps = {}
  const app = pkg => {
    if (!apps[pkg]) { db.prepare('insert into application_info_table (package_name, app_name) values (?, ?)').run(pkg, pkg); apps[pkg] = Object.keys(apps).length + 1 }
    return apps[pkg]
  }
  let u = 0
  const add = (table, v) => {
    const row = { uuid: uuidOf(++u), ...v }
    if (v.app !== undefined) { delete row.app; row.app_info_id = app(v.app) }
    const cols = Object.keys(row)
    const res = db.prepare(`insert into ${table} (${cols.join(',')}) values (${cols.map(() => '?').join(',')})`).run(...cols.map(c => row[c]))
    return { id: Number(res.lastInsertRowid), uuid: row.uuid }
  }
  const series = (table, cols, rows) => { const st = db.prepare(`insert into ${table} (${cols.join(',')}) values (${cols.map(() => '?').join(',')})`); for (const r of rows) st.run(...r) }
  fill(add, series)
  db.close()
  return openSqlite(new Uint8Array(readFileSync(path)))
}

const byKind = (records, kind) => records.filter(r => r.kind === kind)

describe('isHealthConnectDb', () => {
  it('knows a Health Connect database by its tables', () => {
    expect(isHealthConnectDb(hcDb(() => {}))).toBe(true)
    expect(isHealthConnectDb(hcDb(() => {}, 'create table weight_record_table (x); create table notes (y);'))).toBe(false)
  })
})

describe('healthConnectRecords', () => {
  it('reads a run with its distance, calories and heart rate, under the id the phone sync gave it', () => {
    let uuid
    const db = hcDb((add, series) => {
      const start = T('2026-11-10T06:00:00Z'), end = T('2026-11-10T06:42:00Z')
      ;({ uuid } = add('exercise_session_record_table', { app: 'com.strava', start_time: start, end_time: end, start_zone_offset: CEST, end_zone_offset: CEST, exercise_type: 33, title: 'Morning run' }))
      // Distance and calories split in pieces, written by the watch and again by the phone app:
      // one app's pieces are added, two apps are not.
      add('distance_record_table', { app: 'com.watch', start_time: start, end_time: start + 21 * 60000, distance: 4000 })
      add('distance_record_table', { app: 'com.watch', start_time: start + 21 * 60000, end_time: end, distance: 4250.5 })
      add('distance_record_table', { app: 'com.strava', start_time: start, end_time: end, distance: 8100 })
      add('distance_record_table', { app: 'com.watch', start_time: end + 3600e3, end_time: end + 7200e3, distance: 999 }) // later, not this run
      add('active_calories_burned_record_table', { app: 'com.watch', start_time: start, end_time: end, energy: 512400 })
      const hr = add('heart_rate_record_table', { app: 'com.watch', start_time: start - 600e3, end_time: end + 600e3 })
      series('heart_rate_record_series_table', ['parent_key', 'beats_per_minute', 'epoch_millis'], [
        [hr.id, 70, start - 300e3], // before the run
        [hr.id, 140, start + 60e3], [hr.id, 150, start + 600e3], [hr.id, 172, start + 1800e3],
        [hr.id, 90, end + 300e3], // after
      ])
    })
    const { records, skipped } = healthConnectRecords(db)
    expect(skipped).toBe(0)
    const [run] = byKind(records, 'session')
    expect(run).toEqual({
      kind: 'session', source: 'healthconnect', id: healthActivityId({ id: uuidText(uuid) }, 'hc'),
      start: T('2026-11-10T06:00:00Z'), d: '2026-11-10', min: 42, sport: 'run', km: 8.251, kcal: 512, hr: { avg: 154, max: 172 }, title: 'Morning run',
    })
  })

  // R12: an ExerciseSessionRecord's laps (ExerciseLap: start, end, an optional length in metres),
  // stored beside the session like sleep stages beside a night.
  it('reads a session\'s laps: start after the session\'s, length in seconds, distance in metres where given', () => {
    const db = hcDb((add, series) => {
      const s = T('2026-11-12T06:00:00Z'), m = min => s + min * 60000
      const run = add('exercise_session_record_table', { app: 'com.watch', start_time: s, end_time: m(30), start_zone_offset: 0, end_zone_offset: 0, exercise_type: 33 })
      const ride = add('exercise_session_record_table', { app: 'com.watch', start_time: m(120), end_time: m(180), start_zone_offset: 0, end_zone_offset: 0, exercise_type: 4 })
      series('exercise_laps_table', ['parent_key', 'lap_start_time', 'lap_end_time', 'lap_length'], [
        [run.id, m(10), m(20), 2000.4], // out of order: read by start
        [run.id, m(0), m(10), 1999.6],
        [run.id, m(20), m(29.5), null], // no length given
        [run.id, m(25), m(35), 500], // runs past the session's end: left out
        [run.id, m(-5), m(1), 300], // starts before it: left out
        [ride.id, m(120), m(150), 15000], // the ride's one lap: no laps for it
      ])
    })
    const [run, ride] = byKind(healthConnectRecords(db).records, 'session')
    expect(run.laps).toEqual([{ o: 0, s: 600, m: 2000 }, { o: 600, s: 600, m: 2000 }, { o: 1200, s: 570 }])
    expect(Object.keys(ride)).not.toContain('laps')
  })

  it('the laps reach the activity, where the laps table reads them', () => {
    const db = hcDb((add, series) => {
      const s = T('2026-11-12T06:00:00Z')
      const run = add('exercise_session_record_table', { app: 'com.watch', start_time: s, end_time: s + 20 * 60000, start_zone_offset: 0, end_zone_offset: 0, exercise_type: 33 })
      series('exercise_laps_table', ['parent_key', 'lap_start_time', 'lap_end_time', 'lap_length'], [[run.id, s, s + 600e3, 2000], [run.id, s + 600e3, s + 1200e3, 2100]])
    })
    const S = { unit: 'kg' }
    importRecords(S, healthConnectRecords(db).records, { now: 1 })
    expect(Object.values(S.activities).map(a => a.laps)).toEqual([[{ o: 0, s: 600, m: 2000 }, { o: 600, s: 600, m: 2100 }]])
  })

  it('leaves out strength, gym machines, walks, short sessions and openGym\'s own, and counts them', () => {
    const db = hcDb(add => {
      const s = T('2026-11-11T17:00:00Z')
      const at = (type, min, extra = {}) => add('exercise_session_record_table', { app: 'com.watch', start_time: s, end_time: s + min * 60000, start_zone_offset: 0, end_zone_offset: 0, exercise_type: type, ...extra })
      at(45, 60) // strength training
      at(55, 60) // weightlifting
      at(34, 30) // treadmill: gym cardio
      at(53, 40) // walking
      at(4, 3) // a three-minute ride
      at(4, 50, { app: 'ch.duartesantos.opengym' })
      at(4, 50, { client_record_id: 'opengym-w-123' })
      at(4, 50) // a ride
      at(41, 90) // football
      at(16, 120) // golf: not one of the sports, so 'other'
    })
    const { records, skipped } = healthConnectRecords(db)
    expect(byKind(records, 'session').map(r => [r.sport, r.min])).toEqual([['ride', 50], ['football', 90], ['other', 120]])
    expect(skipped).toBe(7)
  })

  it('falls back to total calories run by run, not for the whole export at once', () => {
    const db = hcDb(add => {
      const a = T('2026-11-10T06:00:00Z'), b = T('2026-11-11T06:00:00Z'), len = 40 * 60000
      add('exercise_session_record_table', { app: 'com.watch', start_time: a, end_time: a + len, start_zone_offset: CEST, end_zone_offset: CEST, exercise_type: 33 })
      add('exercise_session_record_table', { app: 'com.watch', start_time: b, end_time: b + len, start_zone_offset: CEST, end_zone_offset: CEST, exercise_type: 33 })
      add('active_calories_burned_record_table', { app: 'com.watch', start_time: a, end_time: a + len, energy: 300000 })
      add('total_calories_burned_record_table', { app: 'com.watch', start_time: a, end_time: a + len, energy: 380000 })
      add('total_calories_burned_record_table', { app: 'com.watch', start_time: b, end_time: b + len, energy: 400000 })
    })
    expect(byKind(healthConnectRecords(db).records, 'session').map(r => r.kcal)).toEqual([300, 400])
  })

  it('reads a day of vitals on the day it was where it was recorded', () => {
    const db = hcDb((add, series) => {
      // Steps from the phone and the watch over the same day: the larger count, never the sum.
      // 22:30 UTC with +2h is already 12 November there.
      add('steps_record_table', { app: 'com.phone', start_time: T('2026-11-11T07:00:00Z'), end_time: T('2026-11-11T08:00:00Z'), start_zone_offset: CEST, end_zone_offset: CEST, count: 4000 })
      add('steps_record_table', { app: 'com.phone', start_time: T('2026-11-11T12:00:00Z'), end_time: T('2026-11-11T13:00:00Z'), start_zone_offset: CEST, end_zone_offset: CEST, count: 3000 })
      add('steps_record_table', { app: 'com.watch', start_time: T('2026-11-11T07:00:00Z'), end_time: T('2026-11-11T13:00:00Z'), start_zone_offset: CEST, end_zone_offset: CEST, count: 7600 })
      add('steps_record_table', { app: 'com.watch', start_time: T('2026-11-11T22:30:00Z'), end_time: T('2026-11-11T23:00:00Z'), start_zone_offset: CEST, end_zone_offset: CEST, count: 500 })
      add('resting_heart_rate_record_table', { app: 'com.watch', time: T('2026-11-11T05:00:00Z'), zone_offset: CEST, beats_per_minute: 55 })
      add('resting_heart_rate_record_table', { app: 'com.watch', time: T('2026-11-11T20:00:00Z'), zone_offset: CEST, beats_per_minute: 52 })
      add('heart_rate_variability_rmssd_record_table', { app: 'com.watch', time: T('2026-11-11T03:00:00Z'), zone_offset: CEST, heart_rate_variability_millis: 40 })
      add('heart_rate_variability_rmssd_record_table', { app: 'com.watch', time: T('2026-11-11T04:00:00Z'), zone_offset: CEST, heart_rate_variability_millis: 51 })
      // The night to the 11th, 23:00 to 07:00 there: light, deep, 20 minutes awake, REM.
      const sl = add('sleep_session_record_table', { app: 'com.watch', start_time: T('2026-11-10T21:00:00Z'), end_time: T('2026-11-11T05:00:00Z'), start_zone_offset: CEST, end_zone_offset: CEST })
      const m = (h, min) => T('2026-11-10T21:00:00Z') + (h * 60 + min) * 60000
      series('sleep_stages_table', ['parent_key', 'stage_start_time', 'stage_end_time', 'stage_type'], [
        [sl.id, m(0, 0), m(0, 15), 7], // awake in bed, falling asleep
        [sl.id, m(0, 15), m(3, 0), 4],
        [sl.id, m(3, 0), m(4, 30), 5],
        [sl.id, m(4, 30), m(4, 50), 1],
        [sl.id, m(4, 50), m(7, 40), 6],
        [sl.id, m(7, 40), m(8, 0), 3], // out of bed
      ])
      // A night with no stages: only "in bed" to go by.
      add('sleep_session_record_table', { app: 'com.phone', start_time: T('2026-11-11T21:30:00Z'), end_time: T('2026-11-12T04:30:00Z'), start_zone_offset: CEST, end_zone_offset: CEST })
    })
    const vitals = Object.fromEntries(byKind(healthConnectRecords(db).records, 'vital').map(({ d, ...v }) => [d, v]))
    expect(vitals['2026-11-11']).toEqual({ kind: 'vital', source: 'healthconnect', steps: 7600, rhr: 52, hrv: 46, hrvKind: 'rmssd', sleepMin: 165 + 90 + 170 })
    expect(vitals['2026-11-12']).toEqual({ kind: 'vital', source: 'healthconnect', steps: 500, sleepMin: 420 })
  })

  it('dates a session by the clock it was recorded on, not this device\'s', () => {
    const tz = process.env.TZ
    process.env.TZ = 'UTC'
    try {
      // 15:30 UTC is 00:30 the next day in Tokyo, where the run was recorded.
      const db = hcDb(add => {
        const s = T('2026-11-09T15:30:00Z')
        add('exercise_session_record_table', { app: 'com.watch', start_time: s, end_time: s + 40 * 60000, start_zone_offset: 9 * H, end_zone_offset: 9 * H, exercise_type: 33 })
      })
      const [run] = byKind(healthConnectRecords(db).records, 'session')
      expect(run.d).toBe('2026-11-10')
    } finally { process.env.TZ = tz }
  })

  it('a night across the clock change here keeps its length', () => {
    const tz = process.env.TZ
    process.env.TZ = 'Europe/Zurich'
    try {
      // 23:00 CET to 07:00 CEST, the night the clocks go forward: 7 hours asleep.
      const db = hcDb(add => {
        add('sleep_session_record_table', { app: 'com.watch', start_time: T('2026-03-28T22:00:00Z'), end_time: T('2026-03-29T05:00:00Z'), start_zone_offset: H, end_zone_offset: CEST })
      })
      const [v] = byKind(healthConnectRecords(db).records, 'vital')
      expect(v).toMatchObject({ d: '2026-03-29', sleepMin: 420 })
    } finally { process.env.TZ = tz }
  })

  it('reads weigh-ins in kilograms at the time they were taken, and the day\'s body fat', () => {
    const db = hcDb(add => {
      add('weight_record_table', { app: 'com.scale', time: T('2026-11-12T05:31:00Z'), zone_offset: CEST, weight: 81234.5 })
      add('weight_record_table', { app: 'com.scale', time: T('2026-11-13T06:02:00Z'), zone_offset: -5 * H, weight: 80900 })
      add('body_fat_record_table', { app: 'com.scale', time: T('2026-11-12T05:31:00Z'), zone_offset: CEST, percentage: 18.44 })
      add('body_fat_record_table', { app: 'com.scale', time: T('2026-11-12T19:00:00Z'), zone_offset: CEST, percentage: 18.9 })
    })
    const { records } = healthConnectRecords(db)
    expect(byKind(records, 'weight')).toEqual([
      { kind: 'weight', source: 'healthconnect', d: '2026-11-12', at: '07:31', kg: 81.235 },
      { kind: 'weight', source: 'healthconnect', d: '2026-11-13', at: '01:02', kg: 80.9 },
    ])
    expect(byKind(records, 'bodyFat')).toEqual([{ kind: 'bodyFat', source: 'healthconnect', d: '2026-11-12', pct: 18.9 }])
  })

  it('reads an export that holds only some of the tables', () => {
    const db = hcDb(add => add('weight_record_table', { time: T('2026-11-12T05:31:00Z'), zone_offset: 0, weight: 70000 }),
      `CREATE TABLE weight_record_table (${BASE}, ${INSTANT}, weight REAL NOT NULL); CREATE TABLE application_info_table (row_id INTEGER PRIMARY KEY AUTOINCREMENT, package_name TEXT)`)
    expect(healthConnectRecords(db)).toEqual({ records: [{ kind: 'weight', source: 'healthconnect', d: '2026-11-12', at: '05:31', kg: 70 }], skipped: 0, source: 'healthconnect' })
  })
})
