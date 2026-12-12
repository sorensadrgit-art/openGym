// Shoes and kit (R13, lib/gear.js and lib/gear-totals.js): the list with how far and how long each
// piece has gone, the editor, and the chips that link a run or a workout to one. Opened from
// Settings → Equipment. Progress towards the expected life is the person's own number against
// their own life, "612 of 700 km": no colour, no verdict, nothing filled in for them (D20).
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtNum, todayISO } from '../lib/format.js'
import { distUnitOf } from '../lib/distance.js'
import { toShown, fromShown } from '../lib/cardio-goals.js'
import { SPORTS, SPORT_LABEL, SPORT_ICON } from '../lib/activities.js'
import { GEAR_KINDS, GEAR_LABEL, GEAR_ICON, GEAR_NAME_MAX, GEAR_KM_MAX, GEAR_MIN_MAX, GEAR_MAX, gearChoices, withGear, newGearId, readGear } from '../lib/gear.js'
import { gearSummary } from '../lib/gear-totals.js'
import DateField from './DateField.jsx'
import Icon from './Icon.jsx'
import { Button, Row, Section, Stepper, Switch, TextField } from './ui.jsx'

const distOf = (S, km) => (distUnitOf(S) === 'mi' ? t('{0} mi', fmtNum(toShown(km, 'mi'))) : t('{0} km', fmtNum(toShown(km, 'km'))))
const hoursShown = min => (min > 0 ? Math.round((min / 60) * 100) / 100 : 0)
const timeOf = min => {
  const h = Math.floor(min / 60), m = Math.round(min % 60)
  return !h ? t('{0} min', fmtNum(m)) : m ? t('{0} h {1} min', fmtNum(h), fmtNum(m)) : t('{0} h', fmtNum(h))
}

/**
 * "612 of 700 km · 41 h 20 min of 100 h": how far against the expected life, when there is one,
 * how long, and how long against its own expected life in hours, when there is one.
 */
export function gearLine(S, g) {
  const unit = distUnitOf(S)
  const dist = g.lifeKm ? t('{0} of {1}', fmtNum(toShown(g.km, unit)), distOf(S, g.lifeKm)) : distOf(S, g.km)
  const time = g.lifeMin ? t('{0} of {1}', timeOf(g.min), timeOf(g.lifeMin)) : (g.min > 0 ? timeOf(g.min) : null)
  return [g.retired ? t('Retired') : null, dist, time].filter(Boolean).join(' · ')
}

/**
 * The chips that link a session to gear: "No gear" and each piece in use, plus `value` when it
 * is linked to one retired since. Nothing at all while the profile has no gear.
 */
export function GearChips({ value = null, onChange }) {
  const S = useStore(s => s.S)
  const list = gearChoices(S, value)
  if (!list.length) return null
  const picked = list.some(g => g.id === value) ? value : null
  return <>
    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('Gear')}</div>
    <div className="chips rec-kinds" role="radiogroup" aria-label={t('Gear')} data-gear-chips style={{ margin: '0 0 12px', flexWrap: 'wrap' }}>
      <button type="button" role="radio" aria-checked={!picked} className={'chip nocap' + (!picked ? ' on' : '')} onClick={() => onChange(null)}>{t('No gear')}</button>
      {list.map(g => <button key={g.id} type="button" role="radio" aria-checked={picked === g.id} data-gear={g.id}
        className={'chip nocap ichip' + (picked === g.id ? ' on' : '')} onClick={() => onChange(g.id)}>
        <Icon name={GEAR_ICON[g.kind]} />{g.name}</button>)}
    </div>
  </>
}

function GearEditor({ S, edit, setEdit, update }) {
  const unit = distUnitOf(S)
  const set = change => setEdit({ ...edit, ...change })
  const name = edit.name.trim()
  const ok = !!name
  // A number left as it was shown keeps the stored km whole (the field shows a tenth).
  const km = (v, was) => (Number(v) > 0 ? (was > 0 && toShown(was, unit) === Number(v) ? was : fromShown(Number(v), unit)) : 0)
  // The hours are stored as minutes: a number left as it was shown keeps the stored minutes whole.
  const minutes = (v, was) => {
    const n = Number(v)
    if (!(n > 0)) return 0
    return was > 0 && hoursShown(was) === n ? was : Math.round(n * 60)
  }
  const save = () => {
    if (!ok) return
    const g = {
      name, kind: edit.kind, startKm: km(edit.start, edit.raw?.startKm), lifeKm: km(edit.life, edit.raw?.lifeKm),
      startMin: minutes(edit.startH, edit.raw?.startMin), lifeMin: minutes(edit.lifeH, edit.raw?.lifeMin),
      ...(edit.from ? { from: edit.from } : {}), ...(edit.sport ? { sport: edit.sport } : {}), ...(edit.retired ? { retired: true } : {}),
    }
    update(s => { s.gear = withGear(s.gear, edit.id || newGearId(), g) })
    setEdit(null)
  }
  const remove = () => { update(s => { s.gear = withGear(s.gear, edit.id, null) }); setEdit(null) }
  const maxShown = toShown(GEAR_KM_MAX - 1, unit)
  const maxHours = Math.floor((GEAR_MIN_MAX - 1) / 60)
  return <div data-gear-edit>
    <h3>{edit.id ? edit.name0 : t('Add gear')}</h3>
    <TextField className="input" value={edit.name} maxLength={GEAR_NAME_MAX} aria-label={t('Name')} placeholder={t('Name')}
      onChange={e => set({ name: e.target.value })} />
    <div className="chips rec-kinds" role="radiogroup" aria-label={t('Kind')} style={{ margin: '12px 0', flexWrap: 'wrap' }}>
      {GEAR_KINDS.map(k => <button key={k} type="button" role="radio" aria-checked={edit.kind === k} data-kind={k}
        className={'chip nocap ichip' + (edit.kind === k ? ' on' : '')} onClick={() => set({ kind: k })}>
        <Icon name={GEAR_ICON[k]} />{t(GEAR_LABEL[k])}</button>)}
    </div>
    <Stepper label={t('Distance already on it')} unit={unit} value={edit.start} min={0} max={maxShown} step={10} decimal
      ariaLabel={t('Distance already on it')} onChange={v => set({ start: v })} />
    <div style={{ height: 8 }} />
    <Stepper label={t('Time already on it')} unit="h" value={edit.startH} min={0} max={maxHours} step={10} decimal
      ariaLabel={t('Time already on it')} onChange={v => set({ startH: v })} />
    <div style={{ height: 8 }} />
    <Stepper label={t('Expected life (optional)')} unit={unit} value={edit.life} min={0} max={maxShown} step={50} decimal
      ariaLabel={t('Expected life (optional)')} onChange={v => set({ life: v })} />
    <div style={{ height: 8 }} />
    <Stepper label={t('Expected life in hours (optional)')} unit="h" value={edit.lifeH} min={0} max={maxHours} step={50} decimal
      ariaLabel={t('Expected life in hours (optional)')} onChange={v => set({ lifeH: v })} />
    <div style={{ height: 12 }} />
    <label className="measure-date">
      <span>{t('In use since')}</span>
      <DateField value={edit.from || todayISO()} max={todayISO()} onChange={v => set({ from: v })} label={t('In use since')} />
    </label>
    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('Default for new activities')}</div>
    <div className="chips rec-kinds" role="radiogroup" aria-label={t('Default for new activities')} style={{ margin: '0 0 4px', flexWrap: 'wrap' }}>
      <button type="button" role="radio" aria-checked={!edit.sport} data-sport="" className={'chip nocap' + (!edit.sport ? ' on' : '')}
        onClick={() => set({ sport: null })}>{t('None')}</button>
      {SPORTS.map(k => <button key={k} type="button" role="radio" aria-checked={edit.sport === k} data-sport={k}
        className={'chip nocap ichip' + (edit.sport === k ? ' on' : '')} onClick={() => set({ sport: k })}>
        <Icon name={SPORT_ICON[k]} />{t(SPORT_LABEL[k])}</button>)}
    </div>
    <div className="small muted" style={{ marginBottom: 8 }}>{t('New activities of this sport get it, from the day it is in use.')}</div>
    <Section>
      <Row icon="moon" iconTint="var(--grey)" title={t('Retired')} subtitle={t('Kept in your totals, no longer offered for new activities.')}>
        <Switch checked={!!edit.retired} onChange={v => set({ retired: v })} />
      </Row>
    </Section>
    <Button variant="primary" icon="check" onClick={save} disabled={!ok}>{edit.id ? t('Save') : t('Add')}</Button>
    {edit.id && <><div style={{ height: 8 }} /><Button variant="ghost" icon="trash" onClick={remove}>{t('Remove gear')}</Button></>}
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={() => setEdit(null)}>{t('Cancel')}</Button>
  </div>
}

/** The list with each piece's totals, and the editor. */
export function GearSheet() {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const [edit, setEdit] = useState(null)
  const unit = distUnitOf(S)
  const shown = km => (km > 0 ? toShown(km, unit) : 0)
  if (edit) return <GearEditor S={S} edit={edit} setEdit={setEdit} update={update} />
  const rows = gearSummary(S)
  const open = g => {
    const raw = readGear(S.gear?.[g.id]) || g
    setEdit({ id: g.id, raw, name0: raw.name, name: raw.name, kind: raw.kind, start: shown(raw.startKm), life: shown(raw.lifeKm), startH: hoursShown(raw.startMin), lifeH: hoursShown(raw.lifeMin), from: raw.from || null, sport: raw.sport || null, retired: !!raw.retired })
  }
  return <div data-gear-sheet>
    <h3>{t('Shoes and gear')}</h3>
    <p className="small muted" style={{ marginTop: 0 }}>{t('Link a run, a ride or a workout to them and the distance and time add up here.')}</p>
    {rows.length > 0 && <Section>{rows.map(g =>
      <Row key={g.id} icon={GEAR_ICON[g.kind]} title={g.name} subtitle={gearLine(S, g)} accessory="chevron" onClick={() => open(g)} />)}</Section>}
    {rows.length < GEAR_MAX && <Button icon="plus" onClick={() => setEdit({ id: null, name: '', kind: 'shoes', start: 0, life: 0, startH: 0, lifeH: 0, from: todayISO(), sport: null, retired: false })}>{t('Add gear')}</Button>}
    <div style={{ height: 12 }} />
  </div>
}

export const gearSheet = () => useUI.getState().openSheet(() => <GearSheet />)

/** Settings → Equipment's row: what is in use, or what the list is for. */
export function gearRowSubtitle(S) {
  const inUse = gearSummary(S).filter(g => !g.retired)
  return inUse.length ? inUse.slice(0, 2).map(g => `${g.name} · ${gearLine(S, g)}`).join(', ') : t('Running shoes, a bike: how far and how long they have gone.')
}
