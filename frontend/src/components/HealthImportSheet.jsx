import { useState } from 'react'
import { t, tn } from '../lib/i18n.js'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { fmtNum } from '../lib/format.js'
import { HEALTH_SOURCES, readHealthFile, loadLocalVitals, saveLocalVitals, loadCsvMappings, saveCsvMappings } from '../lib/health-import.js'
import { HEALTH_CSV_FIELDS, csvRecords, mappingProblem, rememberMapping } from '../lib/health-csv.js'
import { previewRecords, importRecords, moveVitals } from '../lib/health-records.js'
import Icon from './Icon.jsx'
import { Section, Row, Switch, Button, SelectRow } from './ui.jsx'

/* Settings → Integrations → Watch or health app (N23): pick where the file comes from, choose it,
   see what it holds and what of it is new, import. The file is read on this device by
   lib/health-import.js and never uploaded; a CSV first has its columns confirmed. */

export const healthImportSheet = () => useUI.getState().openSheet(close => <HealthImport close={close} />)

const ERRORS = {
  type: () => t('Choose a FIT, GPX, TCX or CSV file, or the export of a health app.'),
  size: () => t('This file is too large to read here.'),
  empty: () => t('There is nothing to import in this file.'),
  unreadable: () => t('This file could not be read. It may be damaged, or not what its name says.'),
  notApple: () => t('This XML file is not an Apple Health export.'),
  zip: () => t('This browser cannot open a zip. Unzip it first, then choose the file inside it (export.xml or health_connect_export.db).'),
  notHealth: () => t('openGym found no Health Connect, Apple Health or Gadgetbridge data in this file.'),
}
const FIELD = {
  date: () => t('Date'), time: () => t('Time of day'), name: () => t('Name'), sport: () => t('Sport'),
  duration: () => t('Duration'), distance: () => t('Distance'), hrAvg: () => t('Average heart rate'),
  hrMax: () => t('Maximum heart rate'), kcal: () => t('Calories'), weight: () => t('Body weight'),
  bodyFat: () => t('Body fat'), rhr: () => t('Resting heart rate'), hrv: () => t('HRV'), sleep: () => t('Sleep'), steps: () => t('Steps'),
}
const KIND = {
  session: () => t('Activities'), workout: () => t('Workouts'), weight: () => t('Weigh-ins'),
  bodyFat: () => t('Body fat'), vital: () => t('Days of sleep, heart rate and steps'),
}
const UNITS = {
  duration: () => [['min', t('Minutes')], ['s', t('Seconds')], ['h', t('Hours')]],
  distance: () => [['km', 'km'], ['mi', 'mi'], ['m', 'm']],
  weight: () => [['', t('Profile unit')], ['kg', 'kg'], ['lb', 'lb']],
  sleep: () => [['h', t('Hours')], ['min', t('Minutes')]],
  hrv: () => [['', t('Not named')], ['rmssd', 'RMSSD'], ['sdnn', 'SDNN']],
}

function HealthImport({ close }) {
  const S = useStore(s => s.S)
  const toast = useUI(s => s.toast)
  const [step, setStep] = useState('pick')    // pick | reading | map | preview
  const [source, setSource] = useState(null)
  const [error, setError] = useState('')
  const [csv, setCsv] = useState(null)          // { table, mapping, name }
  const [read, setRead] = useState(null)        // { records, skipped }
  const local = S.vitalsLocal === true ? loadLocalVitals() : null

  const choose = async (src, file) => {
    setSource(src); setError(''); setStep('reading')
    const res = await readHealthFile(file, { saved: loadCsvMappings(), unit: S.unit === 'lb' ? 'lb' : 'kg' })
    if (res.error) { setError(ERRORS[res.error]()); setStep('pick'); return }
    if (res.kind === 'csv') { setCsv({ table: res.table, mapping: res.mapping }); setStep('map'); return }
    setRead({ records: res.records, skipped: res.skipped || 0 }); setStep('preview')
  }
  const pickFile = src => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = src.accept
    input.onchange = () => { const f = input.files?.[0]; if (f) choose(src, f) }
    input.click()
  }
  const mapped = () => {
    saveCsvMappings(rememberMapping(loadCsvMappings(), csv.table.header, csv.mapping))
    const r = csvRecords(csv.table, csv.mapping, { unit: S.unit === 'lb' ? 'lb' : 'kg' })
    setRead({ records: r.records, skipped: r.skipped }); setStep('preview')
  }
  const doImport = () => {
    let res = null
    useStore.getState().update(s => { res = importRecords(s, read.records, { local: s.vitalsLocal === true ? loadLocalVitals() : null }) })
    if (res?.local && !saveLocalVitals(res.local)) { toast(t('Could not save')); close(); return }
    const n = res ? res.activities + res.workouts + res.weights + res.measurements + res.vitals : 0
    toast(n ? tn('Imported {0} new entry.', 'Imported {0} new entries.', n) : t('Nothing new to import.'))
    close()
  }
  const setLocal = on => {
    // The device copy is written first, worked out on a copy of the synced map: when this device
    // cannot store it (storage full, private mode), nothing is moved and the synced days stay.
    const before = loadLocalVitals(), now = Date.now()
    const draft = { vitals: JSON.parse(JSON.stringify(S.vitals || {})) }
    if (!saveLocalVitals(moveVitals(draft, before, on, now))) { toast(t('Could not save')); return }
    let next = null
    useStore.getState().update(s => { next = moveVitals(s, before, on, now) })
    saveLocalVitals(next || {})
  }

  if (step === 'map') return <CsvMapping csv={csv} setCsv={setCsv} onBack={() => setStep('pick')} onNext={mapped} />
  if (step === 'preview') return <Preview S={S} local={local} read={read} onBack={() => setStep('pick')} onImport={doImport} />

  return <>
    <h3 className="intg-h"><Icon name="watch" /><span>{t('Watch or health app')}</span></h3>
    <p className="intg-lead">{t('Runs, rides, sleep, resting heart rate, HRV, steps and weight from a file your watch or health app exports. The file is read on this device and never uploaded.')}</p>
    {step === 'reading' && <p role="status" aria-live="polite">{t('Reading…')}</p>}
    {error && <p role="alert" className="addon-error">{error}</p>}
    <Section title={t('Where is your file from?')}>
      {HEALTH_SOURCES.map(src => <Row key={src.id} icon={src.icon} iconTint="var(--red)" title={src.translate ? t(src.name) : src.name}
        subtitle={source?.id === src.id ? t(src.how) : null} accessory="chevron"
        onClick={() => (source?.id === src.id ? pickFile(src) : setSource(src))} />)}
    </Section>
    {source && <div className="sect-b intg-acts">
      <Button variant="primary" icon="download" disabled={step === 'reading'} onClick={() => pickFile(source)}>{t('Choose a file')}</Button>
    </div>}
    <Section footer={t('Sleep, heart rate, HRV and steps then stay on this device and are not synced to your server.')}>
      <Row icon="lock" iconTint="var(--blue)" title={t('Keep vitals on this device only')}>
        <Switch aria-label={t('Keep vitals on this device only')} checked={S.vitalsLocal === true} onChange={setLocal} />
      </Row>
    </Section>
  </>
}

function CsvMapping({ csv, setCsv, onBack, onNext }) {
  const { header } = csv.table
  const { columns, units } = csv.mapping
  const problem = mappingProblem(csv.mapping)
  const setColumn = (field, v) => {
    const next = { ...columns }
    const i = Number(v)
    if (i >= 0) { for (const [f, j] of Object.entries(next)) if (j === i) delete next[f]; next[field] = i } else delete next[field]
    setCsv({ ...csv, mapping: { columns: next, units } })
  }
  const setUnit = (k, v) => setCsv({ ...csv, mapping: { columns, units: { ...units, [k]: v || null } } })
  const options = [{ value: '-1', label: t('Not in this file') }, ...header.map((h, i) => ({ value: String(i), label: h || '#' + (i + 1) }))]
  return <>
    <h3 className="intg-h"><Icon name="share" /><span>{t('Which column is which?')}</span></h3>
    <p className="intg-lead">{t('openGym guessed from the column names. Check them; the next file with the same columns is read the same way.')}</p>
    <Section>
      {HEALTH_CSV_FIELDS.map(f => <SelectRow key={f} title={FIELD[f]()} value={String(columns[f] ?? -1)} options={options} onChange={v => setColumn(f, v)} />)}
    </Section>
    <Section title={t('Units')}>
      {Object.keys(UNITS).filter(k => columns[k] !== undefined).map(k => <SelectRow key={k} title={FIELD[k]()}
        value={units[k] || ''} options={UNITS[k]().map(([value, label]) => ({ value, label }))} onChange={v => setUnit(k, v)} />)}
    </Section>
    {problem && <p role="alert" className="addon-error">{problem === 'date' ? t('Choose the date column.') : t('Choose at least one column to import.')}</p>}
    <div className="sect-b intg-acts">
      <Button variant="primary" disabled={!!problem} onClick={onNext}>{t('Preview')}</Button>
      <Button onClick={onBack}>{t('Back')}</Button>
    </div>
  </>
}

function Preview({ S, local, read, onBack, onImport }) {
  const p = previewRecords(S, read.records, { local })
  const fresh = Object.values(p.kinds).reduce((n, k) => n + k.fresh, 0)
  const skipped = read.skipped + p.skipped
  return <>
    <h3 className="intg-h"><Icon name="watch" /><span>{t('What this file holds')}</span></h3>
    {p.from && <p className="intg-lead">{p.from === p.to ? p.from : t('{0} to {1}', p.from, p.to)}</p>}
    <Section>
      {Object.entries(p.kinds).map(([kind, k]) => <Row key={kind} title={KIND[kind]()} value={t('{0} new of {1}', fmtNum(k.fresh), fmtNum(k.total))} />)}
      {!Object.keys(p.kinds).length && <Row title={t('There is nothing to import in this file.')} />}
    </Section>
    {skipped > 0 && <p className="sect-f">{t('{0} entries could not be read or are not activities (strength, walks, gym cardio) and are left out.', fmtNum(skipped))}</p>}
    <div className="sect-b intg-acts">
      <Button variant="primary" disabled={!fresh} onClick={onImport}>{fresh ? t('Import') : t('Nothing new to import.')}</Button>
      <Button onClick={onBack}>{t('Back')}</Button>
    </div>
  </>
}
