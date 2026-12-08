// N23 step 7: the files that hold a database (a Health Connect export zip, a Gadgetbridge
// database) and an Apple Health export.zip, through readHealthFile. Apart from health-import.test.js
// because node:sqlite, which builds the databases, does not load under happy-dom.
import { describe, it, expect, afterAll, vi } from 'vitest'
import { readHealthFile } from './health-import.js'
import { buildZip } from './__fixtures__/build-zip.js'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dir = mkdtempSync(join(tmpdir(), 'og-hi-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let dbN = 0
const sqliteBytes = sql => {
  const path = join(dir, `d${dbN++}.db`)
  const db = new DatabaseSync(path)
  db.exec(sql)
  db.close()
  return new Uint8Array(readFileSync(path))
}
// The least of a Health Connect and of a Gadgetbridge database the readers know them by.
const hcDb = () => sqliteBytes(`
  CREATE TABLE application_info_table (row_id INTEGER PRIMARY KEY AUTOINCREMENT, package_name TEXT);
  CREATE TABLE weight_record_table (row_id INTEGER PRIMARY KEY AUTOINCREMENT, uuid BLOB, app_info_id INTEGER, time INTEGER, zone_offset INTEGER, local_date INTEGER, weight REAL);
  INSERT INTO weight_record_table (uuid, time, zone_offset, weight) VALUES (x'00', ${Date.parse('2026-11-10T07:00:00Z')}, 0, 80500);`)
const gbDb = () => sqliteBytes(`
  CREATE TABLE "DEVICE" ("_id" INTEGER PRIMARY KEY AUTOINCREMENT ,"NAME" TEXT);
  CREATE TABLE "BASE_ACTIVITY_SUMMARY" ("_id" INTEGER PRIMARY KEY AUTOINCREMENT ,"NAME" TEXT ,"START_TIME" INTEGER NOT NULL ,"END_TIME" INTEGER NOT NULL ,"OVERRIDE_ACTIVITY_KIND" INTEGER ,"ACTIVITY_KIND" INTEGER NOT NULL ,"DEVICE_ID" INTEGER NOT NULL ,"USER_ID" INTEGER NOT NULL ,"SUMMARY_DATA" TEXT);
  INSERT INTO BASE_ACTIVITY_SUMMARY (START_TIME, END_TIME, ACTIVITY_KIND, DEVICE_ID, USER_ID) VALUES (${T0}, ${T0 + 1800e3}, 16, 1, 1);`)
const binFile = (name, bytes) => Object.assign(new Blob([bytes]), { name })

const T0 = Date.parse('2026-11-10T10:00:00Z')
const apple = '<?xml version="1.0"?>\n<HealthData locale="en">\n <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="Apple Watch" startDate="2026-11-10 07:00:00 +0000" endDate="2026-11-10 07:30:00 +0000"></Workout>\n</HealthData>\n'
const textFile = (name, text) => Object.assign(new Blob([text]), { name })

describe('readHealthFile: databases and zips', () => {
  it('a Health Connect export zip through the Health Connect reader', async () => {
    const zip = buildZip([{ name: 'health_connect_export.db', data: hcDb() }])
    const r = await readHealthFile(binFile('Health Connect.zip', zip))
    expect(r).toMatchObject({ kind: 'records', source: 'healthconnect' })
    expect(r.records).toEqual([{ kind: 'weight', source: 'healthconnect', d: '2026-11-10', at: '07:00', kg: 80.5 }])
  })

  it('an Apple Health export.zip, without unzipping it first', async () => {
    const zip = buildZip([{ name: 'apple_health_export/export_cda.xml', data: '<x/>' }, { name: 'apple_health_export/export.xml', data: apple }])
    const r = await readHealthFile(binFile('export.zip', zip))
    expect(r).toMatchObject({ kind: 'records', source: 'apple' })
    expect(r.records[0]).toMatchObject({ kind: 'session', sport: 'run' })
  })

  it('a Gadgetbridge database, whose file has no extension', async () => {
    const r = await readHealthFile(binFile('Gadgetbridge', gbDb()))
    expect(r).toMatchObject({ kind: 'records', source: 'gadgetbridge' })
    expect(r.records[0]).toMatchObject({ kind: 'session', sport: 'run', min: 30 })
    expect(await readHealthFile(binFile('gadgetbridge.db', gbDb()))).toMatchObject({ source: 'gadgetbridge' })
  })

  it('a zip or a database that holds none of this says so', async () => {
    expect(await readHealthFile(binFile('photos.zip', buildZip([{ name: 'a.jpg', data: 'x' }])))).toEqual({ error: 'notHealth' })
    expect(await readHealthFile(binFile('other.db', sqliteBytes('create table t (a)')))).toEqual({ error: 'notHealth' })
    expect(await readHealthFile(binFile('Gadgetbridge', new TextEncoder().encode('not a database')))).toEqual({ error: 'unreadable' })
  })

  it('a browser that cannot unzip asks for the unzipped file', async () => {
    vi.stubGlobal('DecompressionStream', undefined)
    try {
      const zip = buildZip([{ name: 'health_connect_export.db', data: hcDb() }])
      expect(await readHealthFile(binFile('export.zip', zip))).toEqual({ error: 'zip' })
    } finally { vi.unstubAllGlobals() }
  })

})
