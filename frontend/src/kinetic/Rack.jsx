import { t } from '../lib/i18n.js'
import { fmtDate, fmtNum, fmtVol } from '../lib/format.js'
import { sessionVolume, setsDone } from '../lib/history.js'
import SessionPlate from './SessionPlate.jsx'

const LIMIT = 24 // the rest is one tap away under All Workouts

// Every workout hangs here as its plate. Area follows the weight moved, so the eye compares it right;
// a session without weight gets one standard size.
export default function Rack({ S, onOpen }) {
  const recent = [...S.workouts].sort((a, b) => b.d.localeCompare(a.d) || (b.end || 0) - (a.end || 0)).slice(0, LIMIT)
  if (!recent.length) return null
  const rows = recent.map(w => ({ w, vol: sessionVolume(w, S), records: w.prs?.length || 0 }))
  const top = Math.max(...rows.map(r => r.vol), 1)
  const months = new Map()
  for (const r of rows) months.set(r.w.d.slice(0, 7), [...(months.get(r.w.d.slice(0, 7)) || []), r])
  return <section className="iv-plates" aria-labelledby="iv-plates-h">
    <h2 id="iv-plates-h">{t('Your rack')}</h2>
    <p>{t('One plate for every workout. More weight makes a bigger plate, and each notch is a record.')}</p>
    {[...months].map(([month, list]) => <div key={month}>
      <h3>{new Intl.DateTimeFormat(document.documentElement.lang || undefined, { month: 'long', year: 'numeric' }).format(new Date(month + '-15T12:00'))}</h3>
      <ul>{list.map(({ w, vol, records }) => {
        const did = vol > 0 ? fmtVol(vol, S.unit) : t('Sets') + ' ' + fmtNum(setsDone(w))
        return <li key={w.id || w.d + w.start}>
          <button type="button" aria-haspopup="dialog" onClick={() => onOpen(w)}
            aria-label={[w.name || t('Freestyle'), fmtDate(w.d, true), did, records ? t('PRs') + ' ' + records : ''].filter(Boolean).join(', ')}>
            <span className="peg" style={{ '--size': Math.max(0.42, Math.sqrt((vol || top * 0.4) / top)) }}><SessionPlate records={records} /></span>
            <b>{w.name || t('Freestyle')}</b><small>{did}</small>
          </button>
        </li>
      })}</ul>
    </div>)}
  </section>
}
