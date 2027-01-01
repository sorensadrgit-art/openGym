import React from 'react'
import { reconciliationSteps } from './reconciliation.js'

export function ReconciliationPanel({ index, onNext }) {
  const stage = reconciliationSteps[index]
  const last = index === reconciliationSteps.length - 1
  return (
    <details className="fb-example">
      <summary>Reconciliation example</summary>
      <div className="fb-example-body">
        <p className="fb-kicker">Scripted readback · No network</p>
        <h2 aria-live="polite" data-reconciliation-stage>{stage.title} ({index + 1} of {reconciliationSteps.length})</h2>
        <p>{stage.note}</p>
        <dl>
          <dt>Server A</dt><dd>Revision {stage.serverView.rev} · {stage.serverView.wid ?? 'New write ID'}</dd>
          <dt>A1 local</dt><dd>{stage.a1.workouts.length} workouts · {stage.a1.routines.length} routines</dd>
          <dt>A2 local</dt><dd>{stage.a2.workouts.length} workouts · {stage.a2.routines.length} routines{stage.pending ? ' · pending' : ''}</dd>
          <dt>A2 only</dt><dd><code>{stage.a2.active.id}</code> stays local. It is not a history row.</dd>
          <dt>Account B</dt><dd>Separate control, unchanged.</dd>
          {stage.first && <><dt>A1 and A2 first writes</dt><dd>Stamped · base revision {stage.first.a2.baseRev} · {stage.first.a2.baseWid}</dd></>}
          {stage.conflict && <><dt>A2 response</dt><dd>409 conflict · revision {stage.conflict.body.rev} · 1 workout, no routine</dd></>}
          {stage.retry && <><dt>A2 retry</dt><dd>Stamped · base revision {stage.retry.baseRev} · {stage.retry.baseWid}; accepted at revision {stage.accepted.rev}</dd></>}
          {stage.readback && <><dt>Fresh read</dt><dd>Revision {stage.readback.rev} · 1 workout, 1 routine, no active session</dd></>}
        </dl>
        <button type="button" onClick={onNext} disabled={last}>Next example step</button>
      </div>
    </details>
  )
}
