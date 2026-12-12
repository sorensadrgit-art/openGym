// The anniversary line on the streak card (round 2, N6, lib/anniversaries.js): one moment from a
// year or more ago this week, "A year ago: Squat 100 kg, a record then". Tapping it opens that
// workout. Nothing to remember this week, nothing shown.
import { useMemo } from 'react'
import { tn, exerciseNameFor } from '../lib/i18n.js'
import { fmtDate, fmtWeight } from '../lib/format.js'
import { EXIDX } from '../lib/exercises.js'
import { exUnitOf, shownWeight } from '../lib/ex-unit.js'
import { anniversariesOf } from '../lib/anniversaries.js'
import Icon from './Icon.jsx'

export default function Anniversary({ S, onOpen }) {
  // The first moment that can be put in words: a record on an exercise no longer in the library
  // has no name to give.
  // An exercise left out of statistics and records (R10) has no record to remember.
  const m = useMemo(() => anniversariesOf(S).find(a => a.kind === 'first' || EXIDX[a.exId]), [S.workouts, S.exStatsOff]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null
  const w = (S.workouts || []).find(x => x.id === m.id && x.d === m.d)
  const text = m.kind === 'first'
    ? tn('A year ago: your first workout', '{0} years ago: your first workout', m.years)
    : tn('A year ago: {1} {2}, a record then', '{0} years ago: {1} {2}, a record then', m.years,
      exerciseNameFor(EXIDX[m.exId]), fmtWeight(shownWeight(S, m.exId, m.w), exUnitOf(S, m.exId)))
  return <button type="button" className="anniv-line muted small card-head-indent" aria-haspopup="dialog" onClick={() => w && onOpen(w)}>
    <Icon name="calendar" style={{ fontSize: 'var(--fs-caption)', marginInlineEnd: 4, verticalAlign: '-1px' }} />
    {text}<span className="dim"> · {fmtDate(m.d, false, true)}</span>
  </button>
}
