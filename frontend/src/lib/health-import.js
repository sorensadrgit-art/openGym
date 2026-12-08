// "Connect a watch or app" (N23 steps 6 and 7): one file from a watch or a health app, read on this
// device by the reader its kind needs, never uploaded. FIT (lib/fit-health.js), GPX and TCX
// (lib/track-files.js), an Apple Health export.xml or export.zip (lib/apple-health.js, read in
// pieces: it can be gigabytes), a Health Connect export zip (lib/health-connect.js), a Gadgetbridge
// database (lib/gadgetbridge.js; its file has no extension) and CSV (lib/health-csv.js, which needs
// its columns confirmed first). Zips are opened with lib/unzip.js, databases with
// lib/sqlite-read.js. What the screen then imports goes through lib/health-records.js.
//
// Two things stay on this device: the vitals of an account that keeps them here (D13, "Keep vitals
// on this device only"), stored per account, and the CSV mappings the person confirmed.

/** The sources the screen lists, each with where its file comes from. The readers sniff the file
 *  itself, so a source only picks the help line and the kinds of file the picker offers. */
export const HEALTH_SOURCES = [
  { id: 'garmin', name: 'Garmin', translate: false, icon: 'watch', accept: '.fit,.gpx,.tcx', how: 'Garmin Connect on the web: open the activity, then the gear menu, Export Original. Sleep and steps: the FIT files in the Monitor folder on the watch.' },
  { id: 'apple', name: 'Apple Health', translate: false, icon: 'heart', accept: '.zip,.xml', how: 'Health app: your picture, Export All Health Data. Choose export.zip, or export.xml from inside it.' },
  { id: 'healthconnect', name: 'Health Connect', translate: false, icon: 'heart', accept: '.zip,.db', how: 'Android: open Health Connect in Settings and export your data, then choose the zip it saves.' },
  { id: 'gadgetbridge', name: 'Gadgetbridge', translate: false, icon: 'watch', accept: '', how: 'Gadgetbridge: Data management, Export DB, then choose the database file it saves.' },
  { id: 'watch', name: 'Other watch or bike computer', translate: true, icon: 'figureRun', accept: '.fit,.gpx,.tcx', how: 'Coros, Suunto, Polar, Wahoo, Zepp, Strava and Gadgetbridge export activities as FIT, GPX or TCX.' },
  { id: 'csv', name: 'Spreadsheet (CSV)', translate: true, icon: 'share', accept: '.csv,.txt', how: 'Any CSV with a date column. You choose which column is which.' },
]

const MB = 1024 * 1024
const LIMIT = { fit: 50 * MB, gpx: 100 * MB, tcx: 100 * MB, csv: 50 * MB, txt: 50 * MB, xml: 4096 * MB, zip: 4096 * MB, db: 1024 * MB }
// A database is read whole into memory, so it has a lower limit than files read in pieces.
const DB_LIMIT = 1024 * MB

// Text from a stream of bytes, fed to an Apple Health scanner in pieces.
async function scanStream(stream, scan) {
  const reader = stream.getReader()
  const dec = new TextDecoder()
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    scan.push(dec.decode(value, { stream: true }))
  }
  scan.push(dec.decode())
}

// An opened database through the adapter that knows it, or { error: 'notHealth' }.
async function dbRecords(bytes) {
  const { openSqlite, isSqlite } = await import('./sqlite-read.js')
  if (!isSqlite(bytes)) return { error: 'unreadable' }
  const db = openSqlite(bytes)
  const hc = await import('./health-connect.js')
  if (hc.isHealthConnectDb(db)) return { kind: 'records', ...hc.healthConnectRecords(db) }
  const gb = await import('./gadgetbridge.js')
  if (gb.isGadgetbridgeDb(db)) return { kind: 'records', ...gb.gadgetbridgeRecords(db) }
  return { error: 'notHealth' }
}

// A zip: the Health Connect database or the Apple Health export.xml inside it.
async function zipRecords(file) {
  const { zipEntries, entryBytes, entryStream, canUnzip } = await import('./unzip.js')
  const list = await zipEntries(file)
  const base = e => e.name.split('/').pop()
  const db = list.find(e => base(e) === 'health_connect_export.db') || list.find(e => /\.db$/i.test(base(e)))
  const xml = list.find(e => base(e) === 'export.xml')
  if (!db && !xml) return { error: 'notHealth' }
  const entry = db || xml
  if (entry.method !== 0 && !canUnzip()) return { error: 'zip' }
  if (db) {
    if (db.size > DB_LIMIT) return { error: 'size' }
    return dbRecords(await entryBytes(file, db))
  }
  const { appleScanner } = await import('./apple-health.js')
  const scan = appleScanner()
  await scanStream(await entryStream(file, xml), scan)
  const r = scan.finish()
  return r.error ? { error: 'notApple' } : { kind: 'records', ...r }
}

/**
 * A file read: { kind: 'records', source, records, skipped }, or for a CSV
 * { kind: 'csv', table, mapping } (lib/health-csv.js csvRecords turns it into records once the
 * columns are confirmed), or { error } with error one of
 * 'type' | 'size' | 'empty' | 'unreadable' | 'notApple' | 'notHealth' | 'zip' ('zip': this browser
 * cannot unzip; 'notHealth': a zip or database with nothing openGym reads in it).
 * `saved` the remembered CSV mappings, `unit` the profile's weight unit.
 */
export async function readHealthFile(file, { saved = {}, unit = 'kg' } = {}) {
  const name = String(file?.name || '')
  // No extension (Gadgetbridge's export is a file named after the app) or .sqlite: a database.
  const ext = !name.includes('.') ? 'db' : name.split('.').pop().toLowerCase().replace(/^(sqlite3?|db3?)$/, 'db')
  if (!LIMIT[ext]) return { error: 'type' }
  if (!(file.size > 0)) return { error: 'empty' }
  if (file.size > LIMIT[ext]) return { error: 'size' }
  try {
    if (ext === 'fit') {
      const { fitRecords } = await import('./fit-health.js')
      const r = fitRecords(new Uint8Array(await file.arrayBuffer()), { name: file.name, opts: { unit } })
      // A file cut off or damaged inside its records is not read in part (its days would be short).
      return r.error || r.partial ? { error: 'unreadable' } : { kind: 'records', ...r }
    }
    if (ext === 'gpx' || ext === 'tcx') {
      const { trackRecords } = await import('./track-files.js')
      const r = trackRecords(await file.text(), { name: file.name })
      return r.error ? { error: 'unreadable' } : { kind: 'records', ...r }
    }
    if (ext === 'zip') return await zipRecords(file)
    if (ext === 'db') return await dbRecords(new Uint8Array(await file.arrayBuffer()))
    if (ext === 'xml') {
      const { appleScanner, isAppleExport } = await import('./apple-health.js')
      if (!isAppleExport(await file.slice(0, 1 << 18).text())) return { error: 'notApple' }
      const scan = appleScanner()
      if (typeof file.stream === 'function') await scanStream(file.stream(), scan)
      else scan.push(await file.text())
      const r = scan.finish()
      return r.error ? { error: 'notApple' } : { kind: 'records', ...r }
    }
    const { csvTable, mappingFor } = await import('./health-csv.js')
    const table = csvTable(await file.text())
    if (table.error) return { error: 'empty' }
    return { kind: 'csv', table, mapping: mappingFor(saved, table.header, table.rows) }
  } catch (e) {
    return { error: e?.code === 'zip' ? 'zip' : 'unreadable' }
  }
}

const store = () => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
const readJson = key => { try { const v = JSON.parse(store()?.getItem(key) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} } }
// Whether it was stored: false when storage is full or refuses writes (private mode).
const writeJson = (key, v) => { try { const s = store(); if (!s) return false; s.setItem(key, JSON.stringify(v)); return true } catch { return false } }

// Per account: the signed-in owner of this device's copy, or the guest.
const VITALS_KEY = 'gym_vitals_local_v1'
const vitalsKey = () => { let owner = null; try { owner = store()?.getItem('gym_owner') } catch { /* none */ } return VITALS_KEY + '.' + (owner || 'guest') }

/** The vitals this account keeps on this device only ({ iso: entry }), or {}. */
export const loadLocalVitals = () => readJson(vitalsKey())
/** Stores this account's device-only vitals: whether this device stored them. */
export const saveLocalVitals = map => writeJson(vitalsKey(), map && typeof map === 'object' ? map : {})
/** Forgets this account's device-only vitals (Settings → reset). */
export const clearLocalVitals = () => { try { store()?.removeItem(vitalsKey()) } catch { /* nothing kept */ } }

const MAPS_KEY = 'gym_csv_maps_v1'
/** The CSV mappings confirmed on this device, by header (lib/health-csv.js headerKey). */
export const loadCsvMappings = () => readJson(MAPS_KEY)
export const saveCsvMappings = maps => writeJson(MAPS_KEY, maps)
