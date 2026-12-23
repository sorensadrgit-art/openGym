import { useLayoutEffect, useRef } from 'react'
import { useUI } from '../store/useUI.js'
import { lowMotion } from './motion.js'
import { Sleeve } from './LoadBar.jsx'

// How hot the bar is: 1 the moment a set lands, 0 when the rest is over. Only a rest that this
// exercise started heats its bar; the pause between two sides is not a rest.
export const heatOf = (timer, entryIdx) =>
  !timer || timer.ready || timer.kind === 'switch' || timer.forIdx !== entryIdx || !(timer.total > 0)
    ? 0 : Math.max(0, Math.min(1, timer.left / timer.total))

function Bar({ kind, plates, max, className }) {
  const pairs = kind === 'pairs'
  return <div className={'iv-bar ' + className + (pairs ? '' : ' single')}>
    {pairs && <Sleeve side={-1} plates={plates} max={max} />}
    <Sleeve side={1} plates={plates} max={max} />
  </div>
}

// The bar for the set in hand, and the rest clock at the same time: it glows when a set is logged
// and cools as you rest. Decoration: the plate line and the timer say the same in words. The store
// owns the clock; the browser only draws the way between its ticks, off the main thread.
export default function HeatBar({ entryIdx, kind, plates, max }) {
  const timer = useUI(s => s.timer)
  const glow = useRef(null)
  const heat = heatOf(timer, entryIdx)
  const running = heat > 0 && !timer.paused
  useLayoutEffect(() => {
    const el = glow.current
    if (!running || !timer.endsAt || !el?.animate || lowMotion()) return
    const duration = Math.max(0, timer.endsAt - Date.now())
    const from = Math.min(1, duration / (timer.total * 1000))
    const cooling = el.animate([{ opacity: from }, { opacity: 0 }], { duration, easing: 'linear', fill: 'forwards' })
    cooling.finished?.catch(() => {})
    return () => cooling.cancel()
  }, [running, timer?.endsAt, timer?.total])
  return <div className="iv-heat" aria-hidden="true" dir="ltr" data-hot={heat > 0 || undefined}>
    <Bar kind={kind} plates={plates} max={max} className="cold" />
    <div ref={glow} className="iv-heat-glow" style={{ opacity: heat }}>
      <Bar kind={kind} plates={plates} max={max} className="hot" />
    </div>
  </div>
}
