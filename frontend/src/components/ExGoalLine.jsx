// An exercise's goal in one line (round 2, N3, lib/ex-goals.js): "Goal 100 kg × 5 · 90% there ·
// by 1 Mar". In the exercise's own weight unit (lib/ex-unit.js), as the rest of its numbers are.
// Used by the exercise history sheet and the favourite lifts card on Home.
import { t } from '../lib/i18n.js'
import { fmtDate, fmtWeight } from '../lib/format.js'
import { exUnitOf, shownWeight } from '../lib/ex-unit.js'

/** The words for a goalProgress result, or '' with none. */
export function goalLineText(S, exId, p) {
  if (!p) return ''
  const unit = exUnitOf(S, exId)
  const w = v => fmtWeight(shownWeight(S, exId, v), unit)
  const parts = [t('Goal {0} × {1}', w(p.goal.w), p.goal.r)]
  if (p.done) parts.push(t('reached!'))
  else if (p.pct != null) parts.push(t('{0}% there', Math.floor(p.pct * 100)))
  else if (p.best) parts.push(t('best {0}', w(p.best.w)))
  if (!p.done && p.goal.by) parts.push(p.daysLeft >= 0 ? t('by {0}', fmtDate(p.goal.by, false, true)) : t('was due {0}', fmtDate(p.goal.by, false, true)))
  return parts.join(' · ')
}
