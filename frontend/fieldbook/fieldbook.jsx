import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { ReconciliationPanel } from './reconciliation-panel.jsx'
import { projectReconciliation, reconciliationSteps } from './reconciliation.js'
import { sampleSession } from './session-fixture.js'
import { gsapTurn, SpreadMotion } from './spread-motion.jsx'
import { Explore, Plan, Progress, Today, Train } from './spreads.jsx'

const spreads = {
  today: ['Today', 'Start here', 'A quiet place to begin. Pick up the sample plan or find your place in the ledger.'],
  plan: ['Plan', 'Week 01', 'Look through the training week. Choosing a day does not start a session.'],
  train: ['Train', 'Working ledger', 'Log a set when it is ready. Nothing is recorded just by opening this page.'],
  progress: ['Progress', 'Readback', 'What you recorded in this tab stays separate from the sample history.'],
  explore: ['Explore', 'Exercise index', 'A small, local reference. Browsing it does not change the plan.'],
}

function readSpread() {
  const id = window.location.hash.slice(1)
  return Object.hasOwn(spreads, id) ? id : 'today'
}

export function Fieldbook({ store, motionDriver = gsapTurn }) {
  const [spread, setSpread] = useState(readSpread)
  const [exampleStep, setExampleStep] = useState(0)
  const heading = useRef(null)
  const state = useStore(store)
  const example = state.scenario === 'reconcile-a2' ? projectReconciliation(reconciliationSteps[exampleStep]) : null
  const [title, eyebrow, description] = spreads[spread]
  const page = Object.keys(spreads).indexOf(spread) + 1

  useEffect(() => {
    const onLocation = () => setSpread(readSpread())
    window.addEventListener('popstate', onLocation)
    window.addEventListener('hashchange', onLocation)
    return () => {
      window.removeEventListener('popstate', onLocation)
      window.removeEventListener('hashchange', onLocation)
    }
  }, [])

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    heading.current.focus({ preventScroll: true })
  }, [spread])

  const navigate = useCallback(next => {
    if (!Object.hasOwn(spreads, next) || readSpread() === next) return
    window.history.pushState(null, '', `#${next}`)
    setSpread(next)
  }, [])

  function follow(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey
      || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(event.currentTarget.hash.slice(1))
  }

  return (
    <div className="fb">
      <header className="fb-binding">
        <div className="fb-brand"><span className="fb-mark" aria-hidden="true">IV</span><span>IronVane <strong>Fieldbook</strong></span></div>
        <p>Vol. 01 <span aria-hidden="true">/</span> Synthetic training notebook</p>
      </header>
      <nav className="fb-tabs" aria-label="Fieldbook sections">
        {Object.entries(spreads).map(([id, [label]], index) => (
          <a key={id} href={`#${id}`} onClick={follow} aria-current={spread === id ? 'page' : undefined}>
            <span aria-hidden="true">0{index + 1}</span> {label}
          </a>
        ))}
      </nav>
      <div className="fb-book">
        <main className="fb-spread" key={spread}>
          <div className="fb-left">
            <p className="fb-kicker">{eyebrow}</p>
            <h1 ref={heading} tabIndex={-1}>{title}</h1>
            <p className="fb-intro">{description}</p>
            <span className="fb-folio" aria-hidden="true">0{page}</span>
          </div>
          <div className="fb-right">
            {state.storageMode === 'memory-only' && <p className="fb-notice">Changes won't be kept after reload.</p>}
            {spread === 'today' && <Today state={state} plan={sampleSession} follow={follow} onTrain={() => navigate('train')} />}
            {spread === 'plan' && <Plan follow={follow} routines={example?.routines} />}
            {spread === 'train' && <Train state={state} store={store} follow={follow} />}
            {spread === 'progress' && <Progress state={state} history={example?.history} />}
            {spread === 'explore' && <Explore follow={follow} />}
          </div>
        </main>
        <SpreadMotion page={page} driver={motionDriver} />
      </div>
      {example && <ReconciliationPanel index={exampleStep} onNext={() => setExampleStep(step => Math.min(step + 1, reconciliationSteps.length - 1))} />}
      <footer className="fb-footer">Preview only <span aria-hidden="true">·</span> Fictional training records <span aria-hidden="true">·</span> This tab</footer>
    </div>
  )
}
