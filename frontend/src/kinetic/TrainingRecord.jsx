import { useEffect, useLayoutEffect, useRef } from 'react'
import { t } from '../lib/i18n.js'
import { stillMotion } from './motion.js'
import Icon from '../components/Icon.jsx'
import { recordKindsText } from '../components/SetRecord.jsx'
import { Bar, bellOf, bendBar, stampPlate } from './HeatBar.jsx'

// A transient readout for the same records as the permanent row trophy. Focus
// mode has no visible set rows, so it also needs the spoken announcement.
// It carries the record moment on every screen: the set's own bar (HeatBar.jsx) is not drawn in the
// list or on a short phone. The bar bends for the first record of an exercise, later ones only stamp.
export default function TrainingRecord({ record, onClear, focus }) {
  const ref = useRef(null)
  const iron = useRef(null)
  const stamp = useRef(null)
  const { kinds, assisted, first, label, iron: load } = record
  // A new record is a new bar (its key), so the plates of the last one do not slide.
  // Equipment without plates is drawn as itself, and what has no drawing keeps the trophy.
  const kind = load && (load.kind === 'none' ? bellOf(load.eq) : load.kind)
  // The "Saved" pill hangs below the banner, which is as tall as its words need (training.css). The height goes
  // on the box around the two: on <body> it restyled the whole page, in the middle of logging a set.
  useLayoutEffect(() => {
    const el = ref.current
    const box = el.parentElement
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(() => box.style.setProperty('--record-height', el.offsetHeight + 'px'))
    observer.observe(el)
    return () => observer.disconnect()
  }, [record])
  useEffect(() => {
    const el = ref.current
    const timer = setTimeout(() => onClear(null), 3000)
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let active = true
    let motion
    let struck = []
    const stop = () => {
      active = false
      struck.forEach(a => a.cancel())
      motion?.revert()
    }
    if (!stillMotion()) {
      if (stamp.current.animate) struck = [stampPlate(stamp.current), ...(first && iron.current ? bendBar(iron.current) : [])]
      reduced?.addEventListener?.('change', stop)
      import('gsap').then(({ gsap }) => {
        if (!active || stillMotion()) return
        motion = gsap.context(() => {
          const show = gsap.timeline().from(el, { y: -12, duration: 0.32, ease: 'power3.out' })
          if (!iron.current) show.from('.icn', { scale: 0.7, rotate: -12, duration: 0.42, ease: 'back.out(2)' }, 0)
          show.to(el, { y: -6, opacity: 0, duration: 0.25 }, 2.6)
        }, el)
      }).catch(() => { /* The static readout needs no animation chunk. */ })
    }
    return () => {
      clearTimeout(timer)
      reduced?.removeEventListener?.('change', stop)
      stop()
    }
  }, [record, onClear])
  return <div className="training-record" ref={ref} role={focus ? 'status' : undefined} aria-hidden={focus ? undefined : true}>
    {kind ? <div ref={iron} className="training-record-iron" aria-hidden="true" dir="ltr">
      <Bar key={label} kind={kind} plates={load.plates} max={load.max} className="" />
    </div> : <Icon name="trophy" />}
    <div><div className="training-record-head"><strong>{t('Record!')}</strong> <b ref={stamp}>{label}</b></div>
      <span>{recordKindsText(kinds, assisted)}</span></div>
  </div>
}
