// Hydration logging (pack Task 3.1): a water card beside the food diary. Quick-add and custom
// amounts in mL, a daily total, the person's own optional goal, and delete/undo. Events live in
// the registered hydrationEntries collection (lib/nutrition/hydration.js), so they sync, merge and
// isolate like the diary. No fluid targets or medical advice: the goal is the person's choice.
import { useState } from 'react'
import { useStore } from '../../store/useStore.js'
import { t } from '../../lib/i18n.js'
import { formatNutrition } from '../../lib/nutrition/format.js'
import { createWater, addWater, deleteWater, undoWater, dailyWater, waterDays } from '../../lib/nutrition/hydration.js'

export default function HydrationCard({ day }) {
  const S = useStore(s => s.S)
  const [removed, setRemoved] = useState(null)
  const [custom, setCustom] = useState('')
  const [goal, setGoal] = useState('')
  const total = dailyWater(S, day)
  const rows = waterDays(S)[day] || []
  const goalMl = Number.isInteger(S.waterGoalMl) && S.waterGoalMl > 0 ? S.waterGoalMl : null
  const add = ml => useStore.getState().update(s => addWater(s, createWater({ day, ml })))
  const addCustom = () => { const ml = Number(custom); if (Number.isInteger(ml) && ml > 0 && ml <= 100000) { add(ml); setCustom('') } }
  const saveGoal = () => { const ml = Number(goal); useStore.getState().update(s => { if (Number.isInteger(ml) && ml > 0 && ml <= 100000) s.waterGoalMl = ml; else delete s.waterGoalMl }); setGoal('') }
  const remove = id => { useStore.getState().update(s => deleteWater(s, id)); setRemoved(id) }
  return <section className="card">
    <h2>{t('Water')}</h2>
    <p className="ss">{t('Daily totals')}: {formatNutrition(total.ml)} mL{goalMl ? ` / ${formatNutrition(goalMl)} mL` : ''}</p>
    <div className="nutrition-suggestions">
      <button className="btn" onClick={() => add(250)}>250 mL</button>
      <button className="btn" onClick={() => add(500)}>500 mL</button>
    </div>
    <label className="nutrition-field"><span>{t('Add water')}</span>
      <input type="number" min="1" step="1" inputMode="numeric" name="waterAmount" value={custom} onChange={e => setCustom(e.target.value)} />
    </label>
    <button className="btn" onClick={addCustom}>{t('Add water')}</button>
    <label className="nutrition-field"><span>{t('Goal')}</span>
      <input type="number" min="1" step="1" inputMode="numeric" name="waterGoal" value={goal} onChange={e => setGoal(e.target.value)} placeholder={goalMl ? String(goalMl) : ''} />
    </label>
    <button className="btn" onClick={saveGoal}>{t('Save')}</button>
    {removed && <div role="status" className="nutrition-header card"><span>{t('Water deleted')}</span>
      <button className="btn" onClick={() => { useStore.getState().update(s => undoWater(s, removed)); setRemoved(null) }}>{t('Undo')}</button></div>}
    {!rows.length && <p className="card muted">{t('No water logged for this day.')}</p>}
    <ul className="nutrition-list">
      {rows.map(e => <li key={e.id}>
        <div className="nutrition-entry"><strong>{formatNutrition(e.ml)} mL</strong></div>
        <div className="nutrition-actions"><button className="btn" onClick={() => remove(e.id)}>{t('Delete')}</button></div>
      </li>)}
    </ul>
  </section>
}