import { useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtDate, todayISO, uid } from '../lib/format.js'
import { NOTE_MAX } from '../lib/history.js'
import { tappable, useSheetKeyboard } from '../lib/use-sheet-keyboard.js'
import { SPORTS, SPORT_LABEL, SPORT_ICON, SPORT_PRESETS, ACTIVITY_MIN_MAX, ACTIVITY_KM_MAX, activitiesOf, withActivity, activityName, fmtActivityDist } from '../lib/activities.js'
import { sportTakesDistance } from '../lib/cardio-goals.js'
import { distUnitOf, distLabel, toDist, fromDist } from '../lib/distance.js'
import { lapTable } from '../lib/activity-laps.js'
import { defaultGearFor, gearOf } from '../lib/gear.js'
import { GearChips } from './Gear.jsx'
import DateField from './DateField.jsx'
import Icon from './Icon.jsx'
import { Button, Stepper } from './ui.jsx'

// Activities (lib/activities.js): a run, a ride, a padel match. Most arrive by themselves from
// Apple Health or Health Connect, or from an import; this sheet logs one by hand (web, no watch)
// and opens an existing one to fix or remove. Opened from History and a day in the calendar.

const SOURCE_LINE = {
  hc: 'From Health Connect',
  ah: 'From Apple Health',
  import: 'From an import',
  or: 'From openRunning',
}

// Distances in the profile's distance unit (lib/distance.js distUnitOf), as the laps table shows them.
export const distText = (S, km) => fmtActivityDist(km, S, t)

// R12: the laps a FIT or TCX file, an Apple Health or a Health Connect export recorded
// (lib/activities.js `laps`), two or more, read only.
function ActivityLaps({ a, S }) {
  const table = lapTable(a, S)
  if (!table) return null
  return <><div className="small muted" aria-hidden="true" style={{ marginBottom: 6 }}>{t('Laps')}</div>
  <table className="reptable act-laps" aria-label={t('Laps')} style={{ marginBottom: 12 }}>
    <thead><tr>
      <th scope="col">{t('Lap')}</th><th scope="col">{t('Time')}</th><th scope="col">{t('Distance')}</th>
      <th scope="col">{table.rate === 'speed' ? t('Speed') : t('Pace')}</th>
      {table.hasHr && <th scope="col">{t('Heart rate')}</th>}
    </tr></thead>
    <tbody>{table.rows.map(r => <tr key={r.n}>
      <th scope="row">{r.n}</th><td>{r.time}</td><td>{r.dist || '–'}</td><td>{r.rate || '–'}</td>
      {table.hasHr && <td>{r.hr != null ? t('{0} bpm', r.hr) : '–'}</td>}
    </tr>)}</tbody>
  </table></>
}

function ActivityLog({ id = null, day = null, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const toast = useUI(s => s.toast)
  const had = id ? activitiesOf(S).find(a => a.id === id) : null
  const [sport, setSport] = useState(had?.sport || 'run')
  const [min, setMin] = useState(had?.min || SPORT_PRESETS[1])
  const [d, setD] = useState(had?.d || day || todayISO())
  const [note, setNote] = useState(had?.note || '')
  // How far, for a sport that covers ground (lib/cardio-goals.js sportTakesDistance), typed in the
  // profile's distance unit and stored in km like an imported session's, so the gear it was done
  // in counts it (lib/gear-totals.js). 0 is none. An imported distance shown and left as it was
  // keeps its own km, not the shown number converted back.
  const unit = distUnitOf(S)
  const [dist, setDist] = useState(had?.km > 0 ? toDist(had.km, unit) : 0)
  const takesDist = sportTakesDistance(sport)
  // The shoes or kit it was done in (R13, lib/gear.js). A new one starts on its sport's default
  // until a chip is tapped; an existing one keeps what it has.
  const [gearPick, setGearPick] = useState(had ? had.gear || null : undefined)
  const gear = gearPick === undefined ? defaultGearFor(S, sport, d) : gearPick
  const noteRef = useRef(null)
  const onNoteFocus = useSheetKeyboard(noteRef)
  const kmOf = () => {
    if (!takesDist) return had?.km || undefined
    if (!(Number(dist) > 0)) return undefined
    return had?.km > 0 && toDist(had.km, unit) === Number(dist) ? had.km : fromDist(Number(dist), unit)
  }
  const save = () => {
    if (!(min >= 1) || d > todayISO()) return
    const km = kmOf()
    update(s => { s.activities = withActivity(s.activities, id || 'm' + uid(), { ...(had || {}), d, sport, min, km, note: note.trim().slice(0, NOTE_MAX), gear: gear || undefined, src: had?.src || 'manual' }) })
    close()
    toast(had ? t('Saved') : t('{0} logged. Your legs have opinions.', t(SPORT_LABEL[sport])))
  }
  const remove = () => {
    update(s => { s.activities = withActivity(s.activities, id, null) })
    close()
    toast(t('Activity removed'))
  }
  return <>
    <h3>{had ? t('Edit activity') : t('Log an activity')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>
      {had && SOURCE_LINE[had.src] ? t(SOURCE_LINE[had.src]) + '. ' : ''}
      {t('Sport outside the gym. It shows in your history and calendar and tires the muscles it used, but adds no sets.')}
    </div>
    {had && <ActivityLaps a={had} S={S} />}
    <div className="chips rec-kinds" role="radiogroup" aria-label={t('Sport')} style={{ margin: '0 0 12px', flexWrap: 'wrap' }}>
      {SPORTS.map(k => <button key={k} type="button" role="radio" aria-checked={sport === k}
        className={'chip nocap ichip' + (sport === k ? ' on' : '')} onClick={() => setSport(k)}>
        <Icon name={SPORT_ICON[k]} />{t(SPORT_LABEL[k])}</button>)}
    </div>
    <div className="small muted" style={{ marginBottom: 6 }}>{t('How long')}</div>
    <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
      {SPORT_PRESETS.map(m => <button key={m} type="button" className={'chip nocap' + (min === m ? ' on' : '')}
        aria-pressed={min === m} onClick={() => setMin(m)}>{t('{0} min', m)}</button>)}
      <Stepper value={min} min={1} max={ACTIVITY_MIN_MAX} step={5} decimal={false} onChange={setMin} unit={t('min')} ariaLabel={t('Minutes')} />
    </div>
    {takesDist && <div style={{ marginBottom: 12 }}>
      <Stepper label={t('Distance (optional)')} ariaLabel={t('Distance (optional)')} unit={distLabel(unit)} value={dist} min={0}
        max={toDist(ACTIVITY_KM_MAX - 1, unit)} step={0.5} decimal onChange={setDist} />
    </div>}
    <label className="measure-date">
      <span>{t('Date')}</span>
      <DateField value={d} max={todayISO()} onChange={setD} label={t('Date')} />
    </label>
    <GearChips value={gear} onChange={setGearPick} />
    <textarea ref={noteRef} className="input" rows={2} maxLength={NOTE_MAX} value={note}
      placeholder={t('How was it? (optional)')} onFocus={onNoteFocus} onChange={e => setNote(e.target.value)} />
    <div style={{ height: 16 }} />
    <Button variant="primary" icon="check" onClick={save} disabled={!(min >= 1)}>{t('Save')}</Button>
    {had && <><div style={{ height: 8 }} /><Button variant="ghost" icon="trash" onClick={remove}>{t('Remove')}</Button></>}
  </>
}

/** Log a new activity (on `day`, else today), or open the one with `id`. */
export const activitySheet = ({ id = null, day = null } = {}) =>
  useUI.getState().openSheet(close => <ActivityLog id={id} day={day} close={close} />)

/** One activity as a list row, the way History lists a workout. */
export function ActivityRow({ a, showDate = true }) {
  const S = useStore(s => s.S)
  // The shoes or kit it was linked to (R13), by name; a link to removed gear names nothing.
  const gearName = a.gear ? gearOf(S).find(g => g.id === a.gear)?.name || null : null
  return <div className="item act-row" data-activity={a.id} {...tappable(() => activitySheet({ id: a.id }))}>
    <span className="lrow-i act-i" aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 8, fontSize: 19 }}><Icon name={SPORT_ICON[a.sport] || 'flag'} /></span>
    <div className="grow"><div className="tt">{activityName(a, t)}</div>
      <div className="ss">{[showDate ? fmtDate(a.d, true) : null, t('{0} min', a.min), a.km ? distText(S, a.km) : null, gearName, a.note].filter(Boolean).join(' · ')}</div></div>
    <Icon name="chevronRight" className="chev" />
  </div>
}
