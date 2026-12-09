import MetricCard from '../MetricCard.jsx'
import { t, tn } from '../../lib/i18n.js'
import { formatNutrition } from '../../lib/nutrition/format.js'
import { dailyTotals } from '../../lib/nutrition/diary.js'
import { targetsOf, withTarget } from '../../lib/nutrition/targets.js'
export const nutrientLabels = () => ({ energyKcal: t('Energy (kcal)'), proteinG: t('Protein (g)'), carbohydrateG: t('Carbohydrate (g)'), fatG: t('Fat (g)') })
export default function DiarySummary({ S, day }) {
  const totals = dailyTotals(S, day), labels = nutrientLabels(), targets = targetsOf(S)
  return <section aria-label={t('Daily totals')} className="nutrition-summary">
    {Object.entries(totals).map(([key, { value, unknown }]) => <MetricCard key={key} label={labels[key]} value={withTarget(formatNutrition(value), targets[key])}>
      <span className="ss">{tn('{0} entry unknown', '{0} entries unknown', unknown)}</span>
    </MetricCard>)}
  </section>
}
