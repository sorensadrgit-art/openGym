// @vitest-environment happy-dom
// N23 step 6: one file from a watch or health app, read by the reader its kind needs
// (lib/health-import.js), and the device-only pieces the screen keeps: the vitals kept on this
// device, per account, and the remembered CSV mappings.
import { describe, it, expect, beforeEach } from 'vitest'
import {
  readHealthFile, HEALTH_SOURCES, loadLocalVitals, saveLocalVitals, loadCsvMappings, saveCsvMappings,
} from './health-import.js'
import { workoutFit } from './fit-export.js'
import { headerKey } from './health-csv.js'
const textFile = (name, text, { stream = true } = {}) => {
  const blob = new Blob([text])
  return Object.assign(blob, { name, ...(stream ? {} : { stream: undefined }) })
}
const T0 = Date.parse('2026-11-10T10:00:00Z')
const runFit = () => workoutFit({
  id: 'r', d: '2026-11-10', start: T0, end: T0 + 30 * 60000,
  entries: [{ id: 'run', target: { mode: 'cardio' }, sets: [{ min: 30, km: 5, done: true, at: T0 + 30 * 60000 }] }],
}, { unit: 'kg', version: '1.4.0', exOf: () => ({ n: 'Outdoor Run', bp: 'cardio', eq: '' }) })
const apple = '<?xml version="1.0"?>\n<HealthData locale="en">\n <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="Apple Watch" startDate="2026-11-10 07:00:00 +0000" endDate="2026-11-10 07:30:00 +0000"></Workout>\n</HealthData>\n'

describe('readHealthFile', () => {
  it('a FIT file through the FIT reader', async () => {
    const bytes = runFit()
    const r = await readHealthFile(Object.assign(new Blob([bytes]), { name: 'run.fit' }))
    expect(r).toMatchObject({ kind: 'records', source: 'fit' })
    expect(r.records.filter(x => x.kind === 'session')).toHaveLength(1)
  })

  it('GPX and TCX through the track reader', async () => {
    const gpx = '<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><type>running</type><trkseg><trkpt lat="47" lon="8"><time>2026-11-10T10:00:00Z</time></trkpt><trkpt lat="47.01" lon="8"><time>2026-11-10T10:10:00Z</time></trkpt></trkseg></trk></gpx>'
    expect(await readHealthFile(textFile('run.gpx', gpx))).toMatchObject({ kind: 'records', source: 'gpx' })
  })

  it('an Apple Health export, read in pieces, and with no stream to read from', async () => {
    const a = await readHealthFile(textFile('export.xml', apple))
    expect(a).toMatchObject({ kind: 'records', source: 'apple' })
    expect(a.records[0]).toMatchObject({ kind: 'session', sport: 'run' })
    const b = await readHealthFile(textFile('export.xml', apple, { stream: false }))
    expect(b.records).toEqual(a.records)
  })

  it('an XML file that is not an Apple Health export says so', async () => {
    expect(await readHealthFile(textFile('notes.xml', '<?xml version="1.0"?><notes/>'))).toEqual({ error: 'notApple' })
  })

  it('a CSV comes back with its table and a mapping: the remembered one for its header, else a guess', async () => {
    const csv = 'Date,Value\n2026-11-10,52'
    const guess = await readHealthFile(textFile('log.csv', csv))
    expect(guess).toMatchObject({ kind: 'csv', table: { header: ['Date', 'Value'] }, mapping: { columns: { date: 0 } } })
    const saved = { [headerKey(['Date', 'Value'])]: { columns: { date: 0, rhr: 1 }, units: {} } }
    expect((await readHealthFile(textFile('log.csv', csv), { saved })).mapping.columns).toEqual({ date: 0, rhr: 1 })
    expect(await readHealthFile(textFile('empty.csv', 'Date,Value'))).toEqual({ error: 'empty' })
  })

  it('a damaged zip, another kind of file, an empty file, a file too large: each its own answer', async () => {
    expect(await readHealthFile(textFile('export.zip', 'PK'))).toEqual({ error: 'unreadable' })
    expect(await readHealthFile(textFile('photo.jpg', 'x'))).toEqual({ error: 'type' })
    expect(await readHealthFile(textFile('run.fit', ''))).toEqual({ error: 'empty' })
    const big = Object.assign(new Blob(['x']), { name: 'big.fit' })
    Object.defineProperty(big, 'size', { value: 200 * 1024 * 1024 })
    expect(await readHealthFile(big)).toEqual({ error: 'size' })
  })

  it('a damaged FIT file is unreadable, not an empty import', async () => {
    const r = await readHealthFile(Object.assign(new Blob([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])]), { name: 'bad.fit' }))
    expect(r).toEqual({ error: 'unreadable' })
  })

  it('a FIT file cut off inside its records is unreadable, not a smaller import', async () => {
    const bytes = runFit()
    const r = await readHealthFile(Object.assign(new Blob([bytes.slice(0, bytes.length - 3)]), { name: 'run.fit' }))
    expect(r).toEqual({ error: 'unreadable' })
  })

  it('every source the screen lists has a how-to line and file kinds', () => {
    for (const s of HEALTH_SOURCES) {
      expect(s.how).toBeTruthy()
      // Gadgetbridge's database file has no extension, so its picker takes any file.
      if (s.id === 'gadgetbridge') expect(s.accept).toBe('')
      else expect(s.accept).toMatch(/^\.\w+(,\.\w+)*$/)
    }
    expect(HEALTH_SOURCES.map(s => s.id)).toEqual(['garmin', 'apple', 'healthconnect', 'gadgetbridge', 'watch', 'csv'])
  })
})

describe('device-only storage', () => {
  beforeEach(() => localStorage.clear())

  it('vitals kept on this device belong to the account that kept them', () => {
    localStorage.setItem('gym_owner', 'alice')
    saveLocalVitals({ '2026-11-10': { rhr: 52, _ts: 1 } })
    expect(loadLocalVitals()).toEqual({ '2026-11-10': { rhr: 52, _ts: 1 } })
    localStorage.setItem('gym_owner', 'bob')
    expect(loadLocalVitals()).toEqual({})
    localStorage.removeItem('gym_owner')
    expect(loadLocalVitals()).toEqual({})
    localStorage.setItem('gym_owner', 'alice')
    expect(loadLocalVitals()['2026-11-10'].rhr).toBe(52)
  })

  it('unreadable storage is nothing kept, not a crash', () => {
    localStorage.setItem('gym_owner', 'alice')
    localStorage.setItem('gym_vitals_local_v1.alice', '{not json')
    expect(loadLocalVitals()).toEqual({})
  })

  it('remembered CSV mappings round-trip', () => {
    saveCsvMappings({ k: { columns: { date: 0 }, units: {} } })
    expect(loadCsvMappings()).toEqual({ k: { columns: { date: 0 }, units: {} } })
  })
})
