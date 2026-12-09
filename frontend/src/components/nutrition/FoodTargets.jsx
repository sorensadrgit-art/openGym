// Food targets (R8, D20): the person's own optional daily numbers for energy, protein,
// carbohydrate and fat, shown beside the diary's totals. Empty until typed: no suggested values,
// nothing derived from body estimates, no colours or verdicts. Each is its own stamped setting
// (lib/nutrition/targets.js), set and removed on its own like the hydration goal.
import { useRef, useState } from 'react'
import { useStore } from '../../store/useStore.js'
import { t } from '../../lib/i18n.js'
import { TARGETS, targetsOf, parseTarget, setTarget } from '../../lib/nutrition/targets.js'
import { nutrientLabels } from './DiarySummary.jsx'

function TargetsForm({ saved }) {
  const [text, setText] = useState(() => Object.fromEntries(TARGETS.map(({ nutrient }) => [nutrient, saved[nutrient] == null ? '' : String(saved[nutrient])])))
  const refs = useRef({})
  const labels = nutrientLabels()
  // Every field must read before anything is saved; an invalid one says why (the browser's own
  // message for min/max/step, in the person's language). An empty field or 0 removes that target.
  const save = () => {
    const parsed = {}
    for (const { nutrient } of TARGETS) {
      const el = refs.current[nutrient]
      const p = el?.validity?.badInput ? { ok: false } : parseTarget(nutrient, text[nutrient])
      if (!p.ok) { el?.reportValidity?.(); return }
      parsed[nutrient] = p.value
    }
    useStore.getState().update(s => { for (const [nutrient, value] of Object.entries(parsed)) setTarget(s, nutrient, value) })
  }
  return <section className="card">
    <h2>{t('Daily targets')}</h2>
    <p className="ss">{t("Your own numbers, shown beside the day's totals. Leave a field empty for no target.")}</p>
    {TARGETS.map(({ nutrient, max }) => <label className="nutrition-field" key={nutrient}><span>{labels[nutrient]}</span>
      <input ref={el => { refs.current[nutrient] = el }} type="number" min="0" max={max} step="1" inputMode="numeric" name={`foodTarget-${nutrient}`}
        value={text[nutrient]} onChange={e => setText(x => ({ ...x, [nutrient]: e.target.value }))} />
    </label>)}
    <button className="btn" onClick={save}>{t('Save targets')}</button>
  </section>
}

// Remounts the form when the saved targets change (a save here, or a sync from another device).
export default function FoodTargets() {
  const saved = targetsOf(useStore(s => s.S))
  return <TargetsForm key={TARGETS.map(({ nutrient }) => saved[nutrient] ?? '').join(',')} saved={saved} />
}
