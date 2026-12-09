// Log a past workout from text (R5): pasted from a notes app or typed after the fact, one exercise
// per line, and the app's own "Copy as text" reads back. Each line shows what it was read as (the
// exercise and its sets) or plainly why it was left out, and a name that matched nothing can be
// given its exercise from the usual picker. Nothing is logged here: Continue hands what was read
// to the past-workout flow, which opens it on the usual workout screen to finish and save
// (sheets.jsx LogPastWorkout). The reading itself is lib/log-text.js.
import { useDeferredValue, useMemo, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import { readLogText } from '../lib/log-text.js'
import { EXIDX } from '../lib/exercises.js'
import { exerciseNameText } from '../lib/format.js'
import { setLabel } from '../lib/history.js'
import { speedUnitOf } from '../lib/speed.js'
import { Button, TextArea } from './ui.jsx'

const exName = id => (EXIDX[id] ? exerciseNameText(EXIDX[id]) : id)

// The sets as the history writes them, in the profile's unit when there is a weight.
function setsText(it, unit, speedUnit) {
  const cfg = { id: it.id, mode: it.mode, bodyweight: !!it.bodyweight, ...(it.dbLoad ? { dbLoad: it.dbLoad } : {}) }
  const labels = it.sets.map(s => setLabel(it.id, s, cfg, speedUnit)).join(', ')
  const loaded = it.sets.some(s => s.w > 0 || (s.drops || []).some(d => d.w > 0))
  return loaded ? `${labels} ${unit}` : labels
}

export default function LogFromText({ onPick, onContinue }) {
  const S = useStore(s => s.S)
  const [text, setText] = useState('')
  const [picks, setPicks] = useState({})
  const shown = useDeferredValue(text)
  const read = useMemo(() => readLogText(S, shown, { picks }), [S, shown, picks])
  const understood = read.items.some(it => it.kind === 'exercise')
  const unit = S?.unit === 'lb' ? 'lb' : 'kg'
  const choose = it => onPick(ex => { if (ex?.id) setPicks(p => ({ ...p, [it.at]: { id: ex.id, name: it.name } })) })
  const chooseButton = (it, label) => <Button size="sm" variant="ghost" className="ltx-pick" onClick={() => choose(it)}>{label}</Button>

  const body = it => {
    switch (it.kind) {
      case 'exercise': return <>
        <div className="ltx-ex"><b className={EXIDX[it.id] ? '' : 'nocap'}>{exName(it.id)}</b>{chooseButton(it, t('Change'))}</div>
        <div className="small ltx-sets">{setsText(it, unit, speedUnitOf(S))}</div>
        {it.note && <div className="small dim">{t('Note')}: {it.note}</div>}
      </>
      case 'nomatch': return <><div className="small ltx-out">{t('No exercise matched “{0}”. Choose one or it’s left out.', it.name)}</div>{chooseButton(it, t('Choose exercise'))}{it.note && <div className="small dim">{t('Note')}: {it.note}</div>}</>
      case 'several': return <><div className="small ltx-out">{t('More than one exercise matches “{0}”. Choose one or it’s left out.', it.name)}</div>{chooseButton(it, t('Choose exercise'))}{it.note && <div className="small dim">{t('Note')}: {it.note}</div>}</>
      case 'badsets': return <>
        <div className="ltx-ex"><b>{exName(it.id)}</b>{chooseButton(it, t('Change'))}</div>
        <div className="small ltx-out">{it.cardio ? t('Not understood. Try 30 min, or 5 km 25:00.')
          : it.carry ? t('Not understood. Try 40 m, or 40 m · 32.')
            : it.bodyweight ? t('Not understood. Try 12, or +10x8x3 with added weight.') : t('Not understood. Try 100x5 or 100x5x3.')}</div>
      </>
      case 'nosets': return <><div className="ltx-ex"><b>{exName(it.id)}</b></div><div className="small ltx-out">{t('No sets found. Left out.')}</div></>
      case 'name': return <div className="small dim">{t('Used as the workout’s name.')}</div>
      case 'date': return <div className="small dim">{t('A date. The workout is logged on the day you picked.')}</div>
      case 'later': return <div className="small ltx-out">{t('Another workout starts here. Log it on its own.')}</div>
      case 'note': return <div className="small dim">{t('Note')}</div>
      case 'skipped': return <div className="small dim">{t('Left out.')}</div>
      default: return <div className="small ltx-out">{t('Not understood. Left out.')}</div>
    }
  }

  return <>
    <h3>{t('Log from text')}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('One exercise per line, like “Squat 140x5x3” or “Bench 80x8, 80x7”. A workout copied as text reads back too.')}</div>
    <TextArea className="ltx-text" rows={7} value={text} aria-label={t('Log from text')}
      autoCapitalize="off" autoComplete="off" spellCheck={false} onChange={e => setText(e.target.value)} />
    {read.items.length > 0 && <ul className="ltx-list" data-log-text-review>
      {read.items.map(it => <li key={it.at} className="ltx-item" data-kind={it.kind}>
        <div className="small dim ltx-line">{it.text}</div>
        {body(it)}
      </li>)}
    </ul>}
    {shown.trim() && !understood && <div className="small ltx-out" role="status">{t('Nothing understood yet.')}</div>}
    <div style={{ height: 14 }} />
    <Button variant="primary" disabled={!understood} onClick={() => onContinue(read)}>{t('Continue')}</Button>
  </>
}
