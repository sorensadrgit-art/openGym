// Stats → Overview → Daily form (v1.4.5, gm-insights): the vitals imported from a watch or health
// app (N23, lib/health-records.js vitalsStore; lib/vitals.js: last night's sleep, resting heart
// rate, HRV, today's steps, each next to your own usual; sleep and steps next to your own target
// too, R9, lib/vital-targets.js), and what your check-ins and sleep say about how the workouts went (lib/form-insights.js).
// Patterns only once there is enough to compare, with the counts on both sides and a plain word on
// how sure it is. Shown with the Health module on, once there is a check-in or a vital to show.
import { useMemo, useRef } from 'react'
import { t, tn } from '../lib/i18n.js'
import { fmtNum, todayISO } from '../lib/format.js'
import { vitalsSummary } from '../lib/vitals.js'
import { vitalsStore } from '../lib/health-records.js'
import { vitalTargets, readStepsTarget, readSleepTarget, setVitalTargets, STEPS_TARGET_MAX, SLEEP_TARGET_MAX_MIN } from '../lib/vital-targets.js'
import { loadLocalVitals } from '../lib/health-import.js'
import { useDraftFields } from '../lib/use-draft-fields.js'
import { formDays, formScore, offerCheckin } from '../lib/daily-form.js'
import { useStore } from '../store/useStore.js'
import { Button } from './ui.jsx'
import { formInsights, insightProgress, workoutPerformance } from '../lib/form-insights.js'
import { displayScale } from '../lib/effort.js'
import CardHead from './CardHead.jsx'

// The good side of each factor, as the row's title.
const FACTOR_LABEL = {
  sleepHours: () => t('After 7 hours of sleep or more'),
  sleep: () => t('When you rate your sleep 4 or 5'),
  energy: () => t('When your energy is 4 or 5'),
  sore: () => t('When soreness is 1 or 2'),
  stress: () => t('When stress is 1 or 2'),
  form: () => t('On your good-form days'),
}
const METRIC_LABEL = { strength: () => t('Estimated strength'), volume: () => t('Volume'), effort: () => t('Reps in reserve') }
const SURE = { chance: () => t('Could easily be chance'), maybe: () => t('Leaning that way'), consistent: () => t('Pretty consistent so far') }

const signed = (n, digits = 0) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtNum(Math.abs(Math.round(n * 10 ** digits) / 10 ** digits))

/** The words of one insight row: { title, value, sub }. */
export function insightWords(x, S) {
  const value = x.flat ? t('About the same')
    : x.metric === 'effort'
      ? (displayScale(S) === 'rpe' ? t('{0} RPE', signed(-x.diff, 1)) : t('{0} RIR', signed(x.diff, 1)))
      : signed(x.diff) + ' %'
  const sub = [METRIC_LABEL[x.metric](), t('{0} vs {1} workouts', fmtNum(x.good.n), fmtNum(x.other.n)), SURE[x.confidence]()].join(' · ')
  return { title: FACTOR_LABEL[x.factor](), value, sub }
}

// R9 (D20): the person's own step and sleep targets, set here and shown beside the vitals. Empty
// until set, nothing suggested; an empty field (or 0) clears that one target. A value that is not
// a target saves nothing, and the field says why (the browser's own message, in the person's language).
// A sync that lands mid-edit leaves what is being typed as it is (lib/use-draft-fields.js); hours and
// minutes are one target, so typing either keeps both as shown.
function VitalTargets({ targets }) {
  const { values, edit, clear } = useDraftFields({
    steps: targets.steps ? String(targets.steps) : '',
    hours: targets.sleepMin ? String(Math.floor(targets.sleepMin / 60)) : '',
    mins: targets.sleepMin ? String(targets.sleepMin % 60) : '',
  })
  const { steps, hours, mins } = values
  const setSteps = v => edit({ steps: v })
  const setHours = v => edit({ hours: v, mins })
  const setMins = v => edit({ hours, mins: v })
  const stepsRef = useRef(null), hoursRef = useRef(null), minsRef = useRef(null)
  const save = () => {
    // A half-typed number ("-", "1e") reads as an empty value; only badInput tells it from a
    // field emptied on purpose, so it saves nothing rather than clearing a target.
    const bad = ref => ref.current?.validity?.badInput === true
    const st = bad(stepsRef) ? { ok: false } : readStepsTarget(steps)
    const sl = bad(hoursRef) || bad(minsRef) ? { ok: false } : readSleepTarget(hours, mins)
    if (!st.ok) return stepsRef.current?.reportValidity?.()
    if (!sl.ok) return (bad(hoursRef) || hoursRef.current?.checkValidity?.() === false ? hoursRef : minsRef).current?.reportValidity?.()
    useStore.getState().update(s => setVitalTargets(s, { steps: st.value, sleepMin: sl.value }))
    clear()
  }
  const field = (ref, name, label, value, set, max) => <label className="dfc-tg-f"><span>{label}</span>
    <input ref={ref} type="number" name={name} min="0" max={max} step="1" inputMode="numeric" value={value} onChange={e => set(e.target.value)} />
  </label>
  return <details className="dfc-tg" data-vital-targets>
    <summary className="small">{t('Your targets')}</summary>
    <div className="dfc-tg-b">
      {field(stepsRef, 'stepsGoal', t('Steps a day'), steps, setSteps, STEPS_TARGET_MAX)}
      <fieldset className="dfc-tg-f"><legend>{t('Sleep a night')}</legend>
        <div className="row" style={{ gap: 8 }}>
          {field(hoursRef, 'sleepGoalH', t('Hours'), hours, setHours, Math.floor(SLEEP_TARGET_MAX_MIN / 60))}
          {field(minsRef, 'sleepGoalM', t('Minutes'), mins, setMins, 59)}
        </div>
      </fieldset>
      <div className="small dim">{t('Your own numbers. Leave a field empty to clear it.')}</div>
      <Button size="sm" variant="tinted" onClick={save}>{t('Save')}</Button>
    </div>
  </details>
}

function Vital({ label, value, unit, usual }) {
  return <div className="dfc-vital">
    <span className="dfc-vital-k">{label}</span>
    <b>{value}{unit && <i> {unit}</i>}</b>
    <span className="dfc-vital-s">{usual || ' '}</span>
  </div>
}

// One computation per workout list (the store keeps the same array until a workout changes), so
// coming back to Stats does not walk the whole history again.
let perfCache = null
export function cachedPerformance(S) {
  // Everything workoutPerformance reads: the 1RM formula and what counts towards volume too.
  const key = [S.workouts, S.unit, S.oneRmFormula, S.volumeWarmups, S.volumeBodyweight, S.bodyweight]
  if (perfCache && perfCache.key.every((k, i) => k === key[i])) return perfCache.perf
  const perf = workoutPerformance(S)
  perfCache = { key, perf }
  return perf
}

export default function DailyFormCard({ S }) {
  // N23: what was imported from a watch or health app; with "Keep vitals on this device only",
  // this account's copy on this device (lib/health-import.js).
  const local = S.vitalsLocal === true
  const vitals = useMemo(() => vitalsStore(S, local ? loadLocalVitals() : null), [S.vitals, local]) // eslint-disable-line react-hooks/exhaustive-deps
  const today = todayISO()
  const days = formDays(S)
  const vs = vitals ? vitalsSummary(vitals, today) : null
  const anyVital = vs && Object.values(vs).some(Boolean)
  const offer = offerCheckin(S)
  // The comparison reads every workout (about 120 ms over 2,000 of them), so only for the card that
  // shows it: not for the one-time offer, not when the card is not there at all.
  const needPerf = days.length > 0 || !!anyVital || S.dailyForm === true
  const perf = useMemo(() => (needPerf ? cachedPerformance(S) : []), [needPerf, S.workouts, S.unit, S.oneRmFormula, S.volumeWarmups, S.volumeBodyweight, S.bodyweight]) // eslint-disable-line react-hooks/exhaustive-deps
  const insights = useMemo(() => (needPerf ? formInsights(S, { vitals, perf }) : []), [needPerf, perf, S.dayForm, vitals]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!days.length && !anyVital && S.dailyForm !== true && !offer) return null
  // Asked once, here and never on Start: switched on, the check-in opens before the next workout.
  const setOn = v => useStore.getState().update(s => { s.dailyForm = v })
  if (offer && !days.length && !anyVital) return <div className="card dform-card" data-daily-form="offer">
    <CardHead icon="moon" tint="var(--indigo)" eyebrow={t('Daily form')} title={t('Check in before workouts?')}
      sub={t('Four taps on sleep, energy, soreness and stress. On a rough day openGym offers to go lighter, and after a few weeks you see what your good days have in common.')} />
    <div className="card-head-indent row" style={{ gap: 8, marginTop: 10 }}>
      <Button size="sm" variant="tinted" icon="check" onClick={() => setOn(true)}>{t('Turn it on')}</Button>
      <Button size="sm" variant="ghost" onClick={() => setOn(false)}>{t('Not for me')}</Button>
    </div>
  </div>

  const recent = days.filter(d => d.d > isoBack(today, 14))
  const todays = days.find(d => d.d === today)
  const score = todays ? formScore(todays) : null
  const title = score != null
    ? (score >= 3.5 ? t('Today looks like a good one') : score > 2.5 ? t('Today is a middling sort of day') : t('Today is a take-it-easy day'))
    : t('How your days and your workouts line up')
  const sub = recent.length ? tn('{0} check-in in the last two weeks', '{0} check-ins in the last two weeks', recent.length) : null

  const shown = insights.filter(x => !x.flat).slice(0, 3)
  const flatOnes = insights.filter(x => x.flat)
  const progress = !insights.length ? insightProgress(S, { vitals, perf }) : null
  const hm = m => { const hh = Math.floor(m / 60), mm = Math.round(m % 60); return mm ? t('{0} h {1} min', fmtNum(hh), fmtNum(mm)) : t('{0} h', fmtNum(hh)) }
  const usual = (u, f) => (u ? t('Usually {0}', f(u)) : null)
  // R9: "8,200 / 10,000", "6 h 40 min / 7 h 30 min" with a target set; the value alone without.
  const targets = vitalTargets(S)
  const toward = (v, target, f) => (target ? f(v) + ' / ' + f(target) : f(v))

  return <div className="card dform-card" data-daily-form>
    <CardHead icon="moon" tint="var(--indigo)" eyebrow={t('Daily form')} title={title} sub={sub} />
    {anyVital && <>
      <div className="dfc-vitals">
        {vs.sleep && <Vital label={t('Sleep')} value={toward(vs.sleep.v, targets.sleepMin, hm)} usual={usual(vs.sleep.usual, hm)} />}
        {vs.rhr && <Vital label={t('Resting heart rate')} value={fmtNum(vs.rhr.v)} unit="bpm" usual={usual(vs.rhr.usual, v => fmtNum(v))} />}
        {vs.hrv && <Vital label={vitals.hrvKind === 'sdnn' ? t('HRV (SDNN)') : vitals.hrvKind === 'rmssd' ? t('HRV (RMSSD)') : t('HRV')} value={fmtNum(vs.hrv.v)} unit="ms" usual={usual(vs.hrv.usual, v => fmtNum(v))} />}
        {vs.steps && <Vital label={vs.steps.d === today ? t('Steps today') : t('Steps')} value={toward(vs.steps.v, targets.steps, v => fmtNum(v))} usual={usual(vs.steps.usual, v => fmtNum(v))} />}
      </div>
      <div className="small dim dfc-src">{local ? t('From your watch and health app files, kept on this device only.') : t('From your watch and health app files.')}</div>
      <VitalTargets targets={targets} />
    </>}
    {shown.length > 0 && <div className="dfc-ins" data-insights>
      {shown.map(x => { const w = insightWords(x, S); return <div className="dfc-in" key={x.factor + x.metric}>
        <div className="dfc-in-m"><span className="dfc-in-t">{w.title}</span><span className="dfc-in-s">{w.sub}</span></div>
        <span className={'dfc-in-v' + (x.diff > 0 ? ' up' : ' down')}>{w.value}</span>
      </div> })}
    </div>}
    {!shown.length && flatOnes.length > 0 && <div className="small muted dfc-note">{t('So far your good and rough days end in about the same workouts. Nice and steady.')}</div>}
    {progress && <div className="small muted dfc-note">{t('Insights show up once there is enough to compare: {0} of {1} workouts so far.', fmtNum(Math.min(progress.have, progress.need)), fmtNum(progress.need))}</div>}
    {insights.length > 0 && <div className="small dim dfc-note">{t('Patterns, not proof. Sleep is rarely the only thing that changed that day.')}</div>}
  </div>
}

function isoBack(iso, n) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
