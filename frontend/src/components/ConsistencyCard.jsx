import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.js'
import { consistencyGrades, weeklyTarget } from '../lib/consistency-grade.js'

// N12: a letter per window (the last 4, 13, 26 and 52 finished weeks) against one stated target,
// the days the week plan trains (lib/consistency-grade.js). Nothing until four weeks are logged.
export default function ConsistencyCard({ S }) {
  const grades = consistencyGrades(S, todayISO())
  if (!grades.length) return null
  const target = weeklyTarget(S)
  const line = target.from === 'default' ? t('Target: a workout every week')
    : target.n === 1 ? t('Target: 1 workout a week, from your week plan')
      : t('Target: {0} workouts a week, from your week plan', target.n)
  return <div className="card" data-consistency>
    <h2>{t('Consistency')}</h2>
    <div className="small dim" style={{ marginBottom: 10 }}>{line}</div>
    <div className="kpis">
      {grades.map(g => <div key={g.weeks} className="tile" data-grade={g.grade}>
        <div className="l">{t('Last {0} weeks', g.weeks)}</div>
        <div className="v">{g.grade} <span className="small muted">{Math.round(g.share * 100)}%</span></div>
      </div>)}
    </div>
    <div className="small muted" style={{ marginTop: 10 }}>{t('Each week counts the share of the target it trained. A week that fell short with a sick, travel or injured note is left out.')}</div>
  </div>
}
