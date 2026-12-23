import { useEffect, useLayoutEffect, useRef } from 'react'
import { animate } from 'motion/react'
import { liftConfig, normalizedLift } from '../first-rep/lift.js'
import { lowMotion, release } from './motion.js'

export const RISE = 44 // px the iron travels to lockout
const TRAVEL = 88 // px the finger travels for a light set

// Heavier means nearer your own best, not more kilos: a beginner's hard set feels as heavy as
// anyone's. From half your best up to it, the push grows to 1.5 times as long. No best, no extra.
export const liftTravel = (w, best) =>
  TRAVEL * (1 + 0.5 * (w > 0 && best > 0 ? Math.max(0, Math.min(1, 2 * w / best - 1)) : 0))

const place = (el, y) => { el.style.transform = y ? 'translateY(' + y + 'px)' : '' }

// Push the iron up to log the set. `onLift` is what the button calls, so the two cannot differ;
// without it, or with less motion, the iron is only drawn. `setKey` names the set in hand: a push
// never carries over to another one. `done` counts logged sets, so a tap on the button moves the iron too.
export function useLift({ onLift, setKey, done, travel }) {
  const iron = useRef(null)
  const held = useRef(null)
  const moving = useRef(null)
  const lifted = useRef(false)
  const before = useRef(done)

  const run = (from, to, options) => {
    moving.current?.stop()
    if (!iron.current || lowMotion()) return iron.current && place(iron.current, 0)
    moving.current = animate(iron.current, { transform: [from, ...to].map(y => 'translateY(' + y + 'px)') }, options)
  }
  const drop = () => {
    const h = held.current
    if (!h) return
    held.current = null
    if (h.el.hasPointerCapture?.(h.id)) h.el.releasePointerCapture(h.id)
    run(-RISE * h.x, [0], release)
  }

  useLayoutEffect(() => {
    const more = done > before.current
    before.current = done
    if (more && !lifted.current) run(0, [-RISE, 0], { duration: 0.42, times: [0, 0.4, 1], ease: [0.32, 0.72, 0, 1] })
    lifted.current = false
  }, [done])
  useEffect(() => drop, [setKey])
  useEffect(() => () => moving.current?.stop(), [])

  if (!onLift) return { iron }
  return { iron, handlers: {
    onPointerDown(e) {
      e.stopPropagation() // the card's own sideways swipe
      if (held.current || e.button !== 0 || e.isPrimary === false || lowMotion()) return
      try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { return }
      moving.current?.stop()
      held.current = { id: e.pointerId, el: e.currentTarget, y: e.clientY, last: e.clientY, at: e.timeStamp, x: 0 }
    },
    onPointerMove(e) {
      const h = held.current
      if (h?.id !== e.pointerId) return
      const dt = e.timeStamp - h.at
      h.x = normalizedLift(h.y - e.clientY, travel, dt > 0 ? (h.last - e.clientY) / dt * 1000 : 0)
      h.last = e.clientY
      h.at = e.timeStamp
      place(iron.current, -RISE * h.x)
      if (h.x < liftConfig.threshold) return
      lifted.current = true
      drop()
      onLift()
    },
    onPointerUp(e) { if (held.current?.id === e.pointerId) drop() },
    onPointerCancel(e) { if (held.current?.id === e.pointerId) drop() },
    onLostPointerCapture(e) { if (held.current?.id === e.pointerId) drop() },
  } }
}
