// N23 step 7: a Gadgetbridge database export (Data management, Export DB) as health records.
// The database is built by real SQLite with the DDL greenDAO writes for Gadgetbridge's entities
// (GBDaoGenerator.java): sample tables keyed on (TIMESTAMP, DEVICE_ID) and WITHOUT ROWID.
// Synthetic until a real export is at hand (decision D17).
import { describe, it, expect, afterAll } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openSqlite } from './sqlite-read.js'
import { isGadgetbridgeDb, gadgetbridgeRecords } from './gadgetbridge.js'

const dir = mkdtempSync(join(tmpdir(), 'og-gb-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let n = 0

const sample = (name, extra) => `CREATE TABLE "${name}" ("TIMESTAMP" INTEGER NOT NULL ,"DEVICE_ID" INTEGER NOT NULL ,"USER_ID" INTEGER NOT NULL ${extra ? ',' + extra : ''},PRIMARY KEY ("TIMESTAMP" ,"DEVICE_ID" ) ON CONFLICT REPLACE) WITHOUT ROWID;`
const SCHEMA = [
  'CREATE TABLE "DEVICE" ("_id" INTEGER PRIMARY KEY AUTOINCREMENT ,"NAME" TEXT NOT NULL ,"MANUFACTURER" TEXT NOT NULL ,"IDENTIFIER" TEXT NOT NULL UNIQUE ,"TYPE" INTEGER NOT NULL ,"TYPE_NAME" TEXT ,"MODEL" TEXT ,"ALIAS" TEXT ,"PARENT_FOLDER" TEXT);',
  'CREATE TABLE "USER" ("_id" INTEGER PRIMARY KEY AUTOINCREMENT ,"NAME" TEXT NOT NULL ,"BIRTHDAY" INTEGER NOT NULL ,"GENDER" INTEGER NOT NULL);',
  'CREATE TABLE "BASE_ACTIVITY_SUMMARY" ("_id" INTEGER PRIMARY KEY AUTOINCREMENT ,"NAME" TEXT ,"START_TIME" INTEGER NOT NULL ,"END_TIME" INTEGER NOT NULL ,"OVERRIDE_ACTIVITY_KIND" INTEGER ,"ACTIVITY_KIND" INTEGER NOT NULL ,"BASE_LONGITUDE" INTEGER ,"BASE_LATITUDE" INTEGER ,"BASE_ALTITUDE" INTEGER ,"GPX_TRACK" TEXT ,"RAW_DETAILS_PATH" TEXT ,"HEADER_PHOTO" TEXT ,"DEVICE_ID" INTEGER NOT NULL ,"USER_ID" INTEGER NOT NULL ,"SUMMARY_DATA" TEXT ,"RAW_SUMMARY_DATA" BLOB);',
  sample('MI_BAND_ACTIVITY_SAMPLE', '"RAW_INTENSITY" INTEGER NOT NULL ,"STEPS" INTEGER NOT NULL ,"RAW_KIND" INTEGER NOT NULL ,"HEART_RATE" INTEGER NOT NULL '),
  sample('GARMIN_ACTIVITY_SAMPLE', '"RAW_INTENSITY" INTEGER NOT NULL ,"STEPS" INTEGER NOT NULL ,"RAW_KIND" INTEGER NOT NULL ,"HEART_RATE" INTEGER NOT NULL ,"DISTANCE_CM" INTEGER NOT NULL ,"ACTIVE_CALORIES" INTEGER NOT NULL '),
  sample('GARMIN_HEART_RATE_RESTING_SAMPLE', '"HEART_RATE" INTEGER NOT NULL '),
  sample('GARMIN_HRV_SUMMARY_SAMPLE', '"WEEKLY_AVERAGE" INTEGER ,"LAST_NIGHT_AVERAGE" INTEGER ,"LAST_NIGHT5_MIN_HIGH" INTEGER ,"BASELINE_LOW_UPPER" INTEGER ,"BASELINE_BALANCED_LOWER" INTEGER ,"BASELINE_BALANCED_UPPER" INTEGER ,"STATUS_NUM" INTEGER '),
  sample('GARMIN_SLEEP_STAGE_SAMPLE', '"STAGE" INTEGER NOT NULL '),
  sample('GENERIC_WEIGHT_SAMPLE', '"WEIGHT_KG" REAL NOT NULL ,"IMPEDANCE_OHM" INTEGER '),
].join('\n')

// Times on this device's clock, as Gadgetbridge stores instants without a zone.
const L = s => new Date(s).getTime() // "2026-11-10T07:00" is local time
const sec = s => Math.floor(L(s) / 1000)

function gbDb(fill, schema = SCHEMA) {
  const path = join(dir, `gb${n++}.db`)
  const db = new DatabaseSync(path)
  db.exec(schema)
  if (schema === SCHEMA) db.exec(`insert into DEVICE (NAME, MANUFACTURER, IDENTIFIER, TYPE) values ('Band', 'Xiaomi', 'AA:BB', 1), ('Forerunner', 'Garmin', 'CC:DD', 2)`)
  const add = (table, row) => {
    const cols = Object.keys(row)
    db.prepare(`insert into "${table}" (${cols.map(c => `"${c}"`).join(',')}) values (${cols.map(() => '?').join(',')})`).run(...cols.map(c => row[c]))
  }
  fill(add, db)
  db.close()
  return openSqlite(new Uint8Array(readFileSync(path)))
}
const byKind = (records, kind) => records.filter(r => r.kind === kind)

describe('isGadgetbridgeDb', () => {
  it('knows a Gadgetbridge database by its tables', () => {
    expect(isGadgetbridgeDb(gbDb(() => {}))).toBe(true)
    expect(isGadgetbridgeDb(gbDb(() => {}, 'create table DEVICE (x); create table notes (y);'))).toBe(false)
  })
})

describe('gadgetbridgeRecords', () => {
  it('reads activity summaries as sessions, with what the summary says', () => {
    const db = gbDb(add => {
      const sum = JSON.stringify({
        distanceMeters: { group: 'distance', value: 10025.4, unit: 'meters' },
        averageHR: { group: 'heartRate', value: 151.6, unit: 'bpm' },
        maxHR: { group: 'heartRate', value: 178, unit: 'bpm' },
        active_calories: { group: 'calories', value: 640, unit: 'calories_unit' },
      })
      add('BASE_ACTIVITY_SUMMARY', { NAME: 'Long run', START_TIME: L('2026-11-10T07:00'), END_TIME: L('2026-11-10T07:55'), ACTIVITY_KIND: 0x10, DEVICE_ID: 2, USER_ID: 1, SUMMARY_DATA: sum })
      // The user said this "unknown" one was a ride; no summary data at all.
      add('BASE_ACTIVITY_SUMMARY', { START_TIME: L('2026-11-11T18:00'), END_TIME: L('2026-11-11T18:40'), ACTIVITY_KIND: 0, OVERRIDE_ACTIVITY_KIND: 0x80, DEVICE_ID: 1, USER_ID: 1 })
      // A summary it cannot make sense of keeps the session, without the extras.
      add('BASE_ACTIVITY_SUMMARY', { START_TIME: L('2026-11-12T12:00'), END_TIME: L('2026-11-12T12:30'), ACTIVITY_KIND: 0x40, DEVICE_ID: 1, USER_ID: 1, SUMMARY_DATA: '{not json' })
    })
    const sessions = byKind(gadgetbridgeRecords(db).records, 'session')
    expect(sessions).toEqual([
      { kind: 'session', source: 'gadgetbridge', id: sessions[0].id, start: L('2026-11-10T07:00'), min: 55, sport: 'run', km: 10.025, hr: { avg: 152, max: 178 }, kcal: 640, title: 'Long run' },
      { kind: 'session', source: 'gadgetbridge', id: sessions[1].id, start: L('2026-11-11T18:00'), min: 40, sport: 'ride' },
      { kind: 'session', source: 'gadgetbridge', id: sessions[2].id, start: L('2026-11-12T12:00'), min: 30, sport: 'swim' },
    ])
    expect(new Set(sessions.map(s => s.id)).size).toBe(3)
    // The same export read again gives the same ids.
    expect(byKind(gadgetbridgeRecords(db).records, 'session').map(s => s.id)).toEqual(sessions.map(s => s.id))
  })

  it('leaves out strength, gym machines, walks, sleep and short ones, and counts them', () => {
    const db = gbDb(add => {
      const t = L('2026-11-10T07:00')
      for (const kind of [0x200000, 0x04000109, 0x100, 0x800, 0x10000, 0x04000045, 0x20, 0x4, 0x01000000])
        add('BASE_ACTIVITY_SUMMARY', { START_TIME: t + kind, END_TIME: t + kind + 3600e3, ACTIVITY_KIND: kind, DEVICE_ID: 1, USER_ID: 1 })
      add('BASE_ACTIVITY_SUMMARY', { START_TIME: t, END_TIME: t + 180e3, ACTIVITY_KIND: 0x10, DEVICE_ID: 1, USER_ID: 1 })
      add('BASE_ACTIVITY_SUMMARY', { START_TIME: t, END_TIME: t + 3600e3, ACTIVITY_KIND: 0x400000, DEVICE_ID: 1, USER_ID: 1 })
    })
    const { records, skipped } = gadgetbridgeRecords(db)
    expect(byKind(records, 'session').map(s => s.sport)).toEqual(['hike'])
    expect(skipped).toBe(10)
  })

  it('counts a day\'s steps per device, the device with the most, never two added up', () => {
    const db = gbDb(add => {
      for (let i = 0; i < 60; i++) add('MI_BAND_ACTIVITY_SAMPLE', { TIMESTAMP: sec('2026-11-10T08:00') + i * 60, DEVICE_ID: 1, USER_ID: 1, RAW_INTENSITY: 30, STEPS: 100, RAW_KIND: 1, HEART_RATE: 90 })
      for (let i = 0; i < 60; i++) add('GARMIN_ACTIVITY_SAMPLE', { TIMESTAMP: sec('2026-11-10T08:00') + i * 60, DEVICE_ID: 2, USER_ID: 1, RAW_INTENSITY: 30, STEPS: 90, RAW_KIND: 1, HEART_RATE: -1, DISTANCE_CM: 0, ACTIVE_CALORIES: 0 })
      add('GARMIN_ACTIVITY_SAMPLE', { TIMESTAMP: sec('2026-11-11T09:00'), DEVICE_ID: 2, USER_ID: 1, RAW_INTENSITY: 30, STEPS: 1234, RAW_KIND: 1, HEART_RATE: 80, DISTANCE_CM: 0, ACTIVE_CALORIES: 0 })
      add('GARMIN_ACTIVITY_SAMPLE', { TIMESTAMP: sec('2026-11-11T09:01'), DEVICE_ID: 2, USER_ID: 1, RAW_INTENSITY: 0, STEPS: -1, RAW_KIND: 1, HEART_RATE: 80, DISTANCE_CM: 0, ACTIVE_CALORIES: 0 })
    })
    const v = Object.fromEntries(byKind(gadgetbridgeRecords(db).records, 'vital').map(r => [r.d, r.steps]))
    expect(v).toEqual({ '2026-11-10': 6000, '2026-11-11': 1234 })
  })

  it('reads Garmin resting heart rate, HRV and sleep stages', () => {
    const db = gbDb(add => {
      add('GARMIN_HEART_RATE_RESTING_SAMPLE', { TIMESTAMP: L('2026-11-10T06:00'), DEVICE_ID: 2, USER_ID: 1, HEART_RATE: 51 })
      add('GARMIN_HRV_SUMMARY_SAMPLE', { TIMESTAMP: L('2026-11-10T06:00'), DEVICE_ID: 2, USER_ID: 1, WEEKLY_AVERAGE: 60, LAST_NIGHT_AVERAGE: 64 })
      // Each stage's timestamp is where it ends: in bed at 23:00, light to 01:00, deep to 02:30,
      // awake 15 minutes, REM to 06:45, awake at 07:00.
      const st = (at, stage) => add('GARMIN_SLEEP_STAGE_SAMPLE', { TIMESTAMP: L(at), DEVICE_ID: 2, USER_ID: 1, STAGE: stage })
      st('2026-11-09T23:00', 1)
      st('2026-11-10T01:00', 2)
      st('2026-11-10T02:30', 3)
      st('2026-11-10T02:45', 1)
      st('2026-11-10T06:45', 4)
      st('2026-11-10T07:00', 1)
      // The next night starts light sleep 16 hours later: the day between is not sleep.
      st('2026-11-10T23:00', 2)
      st('2026-11-11T05:00', 2)
      st('2026-11-11T06:00', 1)
    })
    const [v, next] = byKind(gadgetbridgeRecords(db).records, 'vital')
    expect(next).toMatchObject({ d: '2026-11-11', sleepMin: 360 })
    expect(v).toEqual({ kind: 'vital', source: 'gadgetbridge', d: '2026-11-10', rhr: 51, hrv: 64, hrvKind: 'rmssd', sleepMin: 120 + 90 + 240 })
  })

  it('reads weigh-ins from a connected scale', () => {
    const db = gbDb(add => {
      add('GENERIC_WEIGHT_SAMPLE', { TIMESTAMP: L('2026-11-12T07:31'), DEVICE_ID: 1, USER_ID: 1, WEIGHT_KG: 81.2345 })
      add('GENERIC_WEIGHT_SAMPLE', { TIMESTAMP: L('2026-11-13T07:02'), DEVICE_ID: 1, USER_ID: 1, WEIGHT_KG: 0 })
    })
    expect(byKind(gadgetbridgeRecords(db).records, 'weight')).toEqual([{ kind: 'weight', source: 'gadgetbridge', d: '2026-11-12', at: '07:31', kg: 81.235 }])
  })
})
