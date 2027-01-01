import React, { useLayoutEffect, useRef, useState } from 'react'
import { sampleSession } from './session-fixture.js'
import { selectTraining } from './session-store.js'

const exerciseIndex = [
  { id: 'fb-press', name: 'Bench press', equipment: 'barbell', note: 'A sample barbell entry with a bench reference.' },
  { id: 'fb-row', name: 'Supported row', equipment: 'dumbbell', note: 'A sample dumbbell entry with a supported row reference.' },
  { id: 'fb-step', name: 'Step-up', equipment: 'bodyweight', note: 'A sample bodyweight entry with a step reference.' },
]

const sampleWeek = [
  { id: 'training', date: sampleSession.date, name: sampleSession.name, plan: sampleSession },
  { id: 'rest', date: '2026-09-03', name: 'Rest day', plan: null },
]

const sampleHistory = [
  { id: 'fb-history-1', date: '2026-08-30', name: 'Sample bench entry', w: 40, r: 8 },
]

function ExerciseName({ id }) {
  return exerciseIndex.find(item => item.id === id)?.name ?? 'Unknown sample exercise'
}

function Prescription({ plan }) {
  return <p><ExerciseName id={plan.exerciseId} /> · {plan.slots.length} sets · {plan.slots[0].w} kg × {plan.slots[0].r}</p>
}

export function Today({ state, plan, follow, onTrain }) {
  const { logged, total } = selectTraining(state)
  return (
    <section className="fb-panel">
      <p className="fb-kicker"><time dateTime={sampleSession.date}>September 2, 2026</time></p>
      <h2>{plan?.name ?? 'No sample session planned'}</h2>
      {plan && <Prescription plan={plan} />}
      {(state.active || plan) && (
        <>
          <p className="fb-count">{logged} of {state.active ? total : plan.slots.length} sets logged</p>
          <button type="button" className="fb-primary" onClick={() => {
            if (!state.active) state.start(state.revision)
            onTrain()
          }}>{state.active ? 'Resume sample session' : 'Start sample session'}</button>
        </>
      )}
      <a className="fb-link" href="#plan" onClick={follow}>View plan</a>
    </section>
  )
}

export function Plan({ follow, routines = [] }) {
  const [day, setDay] = useState(sampleWeek[0])
  return (
    <section className="fb-panel">
      <h2>Sample week</h2>
      <ul className="fb-week">
        {sampleWeek.map(item => (
          <li key={item.id}>
            <time dateTime={item.date}>{item.date}</time>
            <button type="button" aria-pressed={day.id === item.id} onClick={() => setDay(item)}>{item.name}</button>
          </li>
        ))}
      </ul>
      <h3>{day.name}</h3>
      {day.plan ? <Prescription plan={day.plan} /> : <p>No sample session planned</p>}
      {routines.map(item => (
        <section className="fb-example-routine" key={item.id} data-routine-id={item.id}>
          <h3>{item.name}</h3>
          {item.ex.length === 0 && <p>No exercises in this sample routine</p>}
        </section>
      ))}
      <a className="fb-link" href="#today" onClick={follow}>Back to Today</a>
    </section>
  )
}

const defaultDraft = slot => ({ weight: String(slot.w), reps: String(slot.r) })
const validWeight = input => input.trim() !== '' && Number.isFinite(Number(input)) && Number(input) >= 0
const validReps = input => input.trim() !== '' && Number.isInteger(Number(input)) && Number(input) > 0

export function Train({ state, store, follow }) {
  const [drafts, setDrafts] = useState({})
  const [issue, setIssue] = useState(null)
  const [status, setStatus] = useState('')
  const group = useRef(null)
  const pendingFocus = useRef(null)
  const { active, revision, undo } = state
  const { logged, total, nextSlotId } = selectTraining(state)

  useLayoutEffect(() => {
    const target = pendingFocus.current
    pendingFocus.current = null
    target?.focus()
  }, [issue, revision])

  function announce(prefix) {
    const current = store.getState()
    const stats = selectTraining(current)
    const suffix = current.storageMode === 'memory-only' ? " Changes won't be kept after reload." : ''
    setStatus(`${prefix}. ${stats.logged} of ${stats.total} sets logged.${suffix}`)
  }

  function log(slot, position, draft, control) {
    const row = control.closest('li')
    const badWeight = !validWeight(draft.weight)
    const badReps = !validReps(draft.reps)
    if (badWeight || badReps) {
      pendingFocus.current = row.querySelector(badWeight ? '[name="weight"]' : '[name="reps"]')
      setIssue({ id: slot.id, badWeight, badReps })
      return
    }
    const moveFocus = row.contains(document.activeElement)
    const before = store.getState().revision
    state.log({ sessionId: active.id, slotId: slot.id, revision, w: Number(draft.weight), r: Number(draft.reps) })
    if (store.getState().revision === before) return
    if (moveFocus) pendingFocus.current = group.current
    setIssue(null)
    announce(store.getState().storageMode === 'memory-only' ? `Logged set ${position} in this tab` : `Logged set ${position}`)
  }

  function undoSet(event) {
    const moveFocus = document.activeElement === event.currentTarget
    const before = store.getState().revision
    state.undoLast({ sessionId: active.id, revision })
    if (store.getState().revision === before) return
    if (moveFocus) pendingFocus.current = group.current
    setDrafts(current => {
      const next = { ...current }
      delete next[undo.slotId]
      return next
    })
    setIssue(null)
    announce('Undid last set')
  }

  if (!active) return (
    <section className="fb-panel">
      <h2>No sample session in progress</h2>
      <a className="fb-link" href="#today" onClick={follow}>Go to Today</a>
    </section>
  )

  return (
    <section className="fb-panel" aria-labelledby="fb-ledger-heading">
      <p className="fb-kicker">{sampleSession.name}</p>
      <h2 id="fb-ledger-heading" ref={group} tabIndex={-1}>Set ledger</h2>
      <p className="fb-count">{logged} of {total} sets logged{logged === total ? ' in this preview' : ''}</p>
      <p className="fb-status" role="status">{status}</p>
      <ol className="fb-sets">
        {active.slots.map((slot, index) => {
          const position = index + 1
          const draft = drafts[slot.id] ?? defaultDraft(slot)
          const error = issue?.id === slot.id ? issue : null
          const errorId = `fb-${slot.id}-issue`
          function edit(key, value) {
            setDrafts(current => ({ ...current, [slot.id]: { ...(current[slot.id] ?? defaultDraft(slot)), [key]: value } }))
            if (!error) return
            const badWeight = error.badWeight && (key !== 'weight' || !validWeight(value))
            const badReps = error.badReps && (key !== 'reps' || !validReps(value))
            setIssue(badWeight || badReps ? { id: slot.id, badWeight, badReps } : null)
          }
          return (
            <li key={slot.id} data-next-set={nextSlotId === slot.id ? slot.id : undefined}>
              <p className="fb-set-title"><strong>Set {position}</strong> {slot.logged ? 'Logged' : nextSlotId === slot.id ? 'Next' : 'Pending'}</p>
              {slot.logged ? <p className="fb-set-result">{slot.w} kg × {slot.r}</p> : (
                <>
                  <div className="fb-set-fields">
                    <label>Weight (kg)
                      <input name="weight" inputMode="decimal" aria-label={`Set ${position} weight in kg`} value={draft.weight}
                        aria-invalid={error?.badWeight || undefined} aria-describedby={error?.badWeight ? errorId : undefined}
                        onChange={event => edit('weight', event.target.value)} />
                    </label>
                    <label>Reps
                      <input name="reps" inputMode="numeric" aria-label={`Set ${position} reps`} value={draft.reps}
                        aria-invalid={error?.badReps || undefined} aria-describedby={error?.badReps ? errorId : undefined}
                        onChange={event => edit('reps', event.target.value)} />
                    </label>
                    <button type="button" className="fb-primary" onClick={event => log(slot, position, draft, event.currentTarget)}>Log set {position}</button>
                  </div>
                  {error && <p className="fb-error" id={errorId}>{error.badWeight && error.badReps
                    ? 'Enter a weight of 0 or more and a positive whole number of reps.'
                    : error.badWeight ? 'Enter a weight of 0 or more.' : 'Enter a positive whole number of reps.'}</p>}
                </>
              )}
            </li>
          )
        })}
      </ol>
      {undo && <button type="button" onClick={undoSet}>Undo last set</button>}
    </section>
  )
}

export function Progress({ state, history = sampleHistory }) {
  const { logged, total, volume } = selectTraining(state)
  return (
    <>
      <section className="fb-panel">
        <h2>In this session</h2>
        <p className="fb-count">{logged}{total > 0 ? ` of ${total}` : ''} sets logged</p>
        <p>{volume} kg·reps</p>
      </section>
      <section className="fb-panel">
        <h2>Sample history</h2>
        {history.length === 0 ? <p>No sample workouts yet</p> : (
          <ul className="fb-history">{history.map(item => (
            <li key={item.id} data-workout-id={item.id}>
              <time dateTime={item.date}>{item.date}</time>
              <strong>{item.name}</strong>
              <span>{item.w} kg × {item.r} · {item.w * item.r} kg·reps</span>
            </li>
          ))}</ul>
        )}
      </section>
    </>
  )
}

export function Explore({ follow }) {
  const [query, setQuery] = useState('')
  const [equipment, setEquipment] = useState('')
  const matches = exerciseIndex.filter(item => (!equipment || item.equipment === equipment)
    && item.name.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <section className="fb-panel">
      <h2>Local exercise index</h2>
      <div className="fb-filters">
        <label>Search<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label>Equipment
          <select aria-label="Equipment" value={equipment} onChange={event => setEquipment(event.target.value)}>
            <option value="">All equipment</option>
            <option value="barbell">Barbell</option>
            <option value="dumbbell">Dumbbell</option>
            <option value="bodyweight">Bodyweight</option>
            <option value="bands">Bands</option>
          </select>
        </label>
      </div>
      <button type="button" onClick={() => { setQuery(''); setEquipment('') }}>Clear filters</button>
      <div className="fb-exercises">
        {matches.length === 0 && <p>No sample exercises match</p>}
        {matches.map(item => (
          <details key={item.id}>
            <summary>{item.name}<span>{item.equipment}</span></summary>
            <p>{item.note}</p>
          </details>
        ))}
      </div>
      <a className="fb-link" href="#plan" onClick={follow}>Back to Plan</a>
    </section>
  )
}
