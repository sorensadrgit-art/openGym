// What the weigh-ins say beyond the rate (round 2, N17, lib/weigh-insights.js), under the weekly
// rate on Home and in Stats: the weekday you usually weigh in heavier or lighter on, once every
// weekday it speaks about has enough weigh-ins, and how many weigh-ins of the last 30 days look
// unusual, one tap from the list where they are marked. With nothing to say it renders nothing.
import { useMemo } from 'react'
import { t, tn } from '../lib/i18n.js'
import { DAYN, fmtNum } from '../lib/format.js'
import { weekdayPattern, recentUnusual } from '../lib/weigh-insights.js'
import Icon from './Icon.jsx'

export default function WeighInsights({ S, onOpen }) {
  const pattern = useMemo(() => weekdayPattern(S.bodyweight, { unit: S.unit }), [S.bodyweight, S.unit])
  const odd = useMemo(() => recentUnusual(S.bodyweight), [S.bodyweight])
  const top = pattern.top
  if (!top && !odd.length) return null
  const by = fmtNum(Math.abs(top?.dev || 0)) + ' ' + S.unit
  return <>
    {top && <div className="bw-rate bw-insight small" data-insight="weekday">
      <Icon name="calendar" style={{ fontSize: 'var(--fs-footnote)' }} />
      <span className="bw-rate-t">{t(top.dev > 0 ? '{0} weigh-ins run about {1} heavier' : '{0} weigh-ins run about {1} lighter', t(DAYN[top.dow]), by)}</span>
    </div>}
    {odd.length > 0 && <button type="button" className="bw-rate small" data-insight="unusual" onClick={onOpen}>
      <Icon name="info" style={{ fontSize: 'var(--fs-footnote)' }} />
      <span className="bw-rate-t">{tn('{0} recent weigh-in looks unusual', '{0} recent weigh-ins look unusual', odd.length)}</span>
      <Icon name="chevronRight" className="dim" style={{ fontSize: 'var(--fs-caption2)', marginInlineStart: 'auto' }} />
    </button>}
  </>
}
