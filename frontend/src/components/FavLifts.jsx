// The favourite lifts card on Home (round 2, N5, lib/fav-lifts.js): the starred lifts with their
// best estimated 1RM, what it gained over the last 8 weeks and their goal (N3), each in the lift's
// own weight unit. A lift opens its history, where the goal is set. Nothing to show, or the
// switch in Settings → On Home off, and there is no card.
import { useMemo } from 'react'
import { t, tn, exerciseNameFor, exerciseNameClass } from '../lib/i18n.js'
import { fmtWeight } from '../lib/format.js'
import { exOr } from '../lib/exercises.js'
import { exUnitOf, shownWeight } from '../lib/ex-unit.js'
import { favLiftRows, FAV_LIFTS_WEEKS } from '../lib/fav-lifts.js'
import { goalLineText } from './ExGoalLine.jsx'
import CardHead from './CardHead.jsx'
import Icon from './Icon.jsx'

export default function FavLifts({ S, onOpen }) {
  const off = S.homeFavLifts === false
  const rows = useMemo(() => (off ? [] : favLiftRows(S)), [off, S.favEx, S.workouts, S.exGoals, S.exStatsOff, S.dbLoad, S.unit, S.formula])
  if (!rows.length) return null
  return <div className="card fav-lifts">
    <CardHead icon="starFill" tint="var(--yellow)" title={t('Favourite lifts')} />
    <div className="list">
      {rows.map(r => {
        const unit = exUnitOf(S, r.id)
        const w = v => fmtWeight(shownWeight(S, r.id, v), unit)
        const ex = exOr(r.id)
        return <button key={r.id} type="button" className="item fav-lift" aria-haspopup="dialog" onClick={() => onOpen(r.id)}>
          <span className="grow">
            <span className={'tt ' + exerciseNameClass(ex)}>{exerciseNameFor(ex)}</span>
            {r.gain > 0 && <span className="ss">{tn('+{1} in {0} week', '+{1} in {0} weeks', FAV_LIFTS_WEEKS, w(r.gain))}</span>}
            {r.goal && <span className={'ss fav-lift-goal' + (r.goal.done ? ' done' : '')}><Icon name="target" />{goalLineText(S, r.id, r.goal)}</span>}
          </span>
          <span className="fav-lift-best"><b className="accent nocap">{w(r.best)}</b><span className="dim small">{t('Est. 1RM')}</span></span>
        </button>
      })}
    </div>
  </div>
}
