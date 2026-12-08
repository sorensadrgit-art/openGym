// "Connect a watch or app" (N23 step 6): one file from a watch or a health app, read on this
// device by the reader its kind needs, never uploaded. FIT (lib/fit-health.js), GPX and TCX
// (lib/track-files.js), an Apple Health export.xml (lib/apple-health.js, read in pieces: it can be
// gigabytes) and CSV (lib/health-csv.js, which needs its columns confirmed first). What the screen
// then imports goes through lib/health-records.js.
//
// Two things stay on this device: the vitals of an account that keeps them here (D13, "Keep vitals
// on this device only"), stored per account, and the CSV mappings the person confirmed.

/** The sources the screen lists, each with where its file comes from. The readers sniff the file
 *  itself, so a source only picks the help line and the kinds of file the picker offers. */
export const HEALTH_SOURCES = [
  { id: 'garmin', name: 'Garmin', translate: false, icon: 'watch', accept: '.fit,.gpx,.tcx', how: 'Garmin Connect on the web: open the activity, then the gear menu, Export Original. Sleep and steps: the FIT files in the Monitor folder on the watch.' },
  { id: 'apple', name: 'Apple Health', translate: false, icon: 'heart', accept: '.xml', how: 'Health app: your picture, Export All Health Data. Unzip it and choose export.xml.' },
  { id: 'watch', name: 'Other watch or bike computer', translate: true, icon: 'figureRun', accept: '.fit,.gpx,.tcx', how: 'Coros, Suunto, Polar, Wahoo, Zepp, Strava and Gadgetbridge export activities as FIT, GPX or TCX.' },
  { id: 'csv', name: 'Spreadsheet (CSV)', translate: true, icon: 'share', accept: '.csv,.txt', how: 'Any CSV with a date column. You choose which column is which.' },
]

const MB = 1024 * 1024
const LIMIT = { fit: 50 * MB, gpx: 100 * MB, tcx: 100 * MB, csv: 50 * MB, txt: 50 * MB, xml: 4096 * MB }

/**
 * A file read: { kind: 'records', source, records, skipped, partial? }, or for a CSV
 * { kind: 'csv', table, mapping } (lib/health-csv.js csvRecords turns it into records once the
 * columns are confirmed), or { error } with error one of
 * 'type' | 'size' | 'empty' | 'unreadable' | 'notApple' | 'zip'.
 * `saved` the remembered CSV mappings, `unit` the profile's weight unit.
 */
export async function readHealthFile(file, { saved = {}, unit = 'kg' } = {}) {
  const ext = String(file?.name || '').split('.').pop().toLowerCase()
  if (ext === 'zip') return { error: 'zip' }
  if (!LIMIT[ext]) return { error: 'type' }
  if (!(file.size > 0)) return { error: 'empty' }
  if (file.size > LIMIT[ext]) return { error: 'size' }
  try {
    if (ext === 'fit') {
      const { fitRecords } = await import('./fit-health.js')
      const r = fitRecords(new Uint8Array(await file.arrayBuffer()), { name: file.name, opts: { unit } })
      return r.error || (r.partial && !r.records.length) ? { error: 'unreadable' } : { kind: 'records', ...r }
    }
    if (ext === 'gpx' || ext === 'tcx') {
      const { trackRecords } = await import('./track-files.js')
      const r = trackRecords(await file.text(), { name: file.name })
      return r.error ? { error: 'unreadable' } : { kind: 'records', ...r }
    }
    if (ext === 'xml') {
      const { appleScanner, isAppleExport } = await import('./apple-health.js')
      if (!isAppleExport(await file.slice(0, 1 << 18).text())) return { error: 'notApple' }
      const scan = appleScanner()
      if (typeof file.stream === 'function') {
        const reader = file.stream().getReader()
        const dec = new TextDecoder()
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          scan.push(dec.decode(value, { stream: true }))
        }
        scan.push(dec.decode())
      } else scan.push(await file.text())
      const r = scan.finish()
      return r.error ? { error: 'notApple' } : { kind: 'records', ...r }
    }
    const { csvTable, mappingFor } = await import('./health-csv.js')
    const table = csvTable(await file.text())
    if (table.error) return { error: 'empty' }
    return { kind: 'csv', table, mapping: mappingFor(saved, table.header, table.rows) }
  } catch {
    return { error: 'unreadable' }
  }
}

const store = () => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
const readJson = key => { try { const v = JSON.parse(store()?.getItem(key) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} } }
const writeJson = (key, v) => { try { store()?.setItem(key, JSON.stringify(v)) } catch { /* full or private mode: kept for this visit only */ } }

// Per account: the signed-in owner of this device's copy, or the guest.
const VITALS_KEY = 'gym_vitals_local_v1'
const vitalsKey = () => { let owner = null; try { owner = store()?.getItem('gym_owner') } catch { /* none */ } return VITALS_KEY + '.' + (owner || 'guest') }

/** The vitals this account keeps on this device only ({ iso: entry }), or {}. */
export const loadLocalVitals = () => readJson(vitalsKey())
/** Stores this account's device-only vitals. */
export const saveLocalVitals = map => writeJson(vitalsKey(), map && typeof map === 'object' ? map : {})

const MAPS_KEY = 'gym_csv_maps_v1'
/** The CSV mappings confirmed on this device, by header (lib/health-csv.js headerKey). */
export const loadCsvMappings = () => readJson(MAPS_KEY)
export const saveCsvMappings = maps => writeJson(MAPS_KEY, maps)
