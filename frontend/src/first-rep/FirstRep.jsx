import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { animate, stagger } from 'motion/react'
import { t, useLang } from '../lib/i18n.js'
import { BrandMark } from '../components/BrandLogo.jsx'
import { SEEN } from './entrance.js'
import { liftConfig, normalizedLift, transition } from './lift.js'
import { STOPS, flightAt, stopAt } from './flight.js'
import { sentences } from '../views/FirstHead.jsx'
import './first-rep.css'

const preference = 'iv_first_rep_seen'
const reduced = '(prefers-reduced-motion: reduce)'
const defaultScene = () => import('./scene.js').then(scene => scene.open())
function initialState() {
  if (window.matchMedia?.(reduced).matches) return 'AUTH_READY'
  try {
    // A pre-existing local profile may have an expired session on this device.
    if (SEEN.some(key => localStorage.getItem(key) !== null)) return 'AUTH_READY'
  } catch { /* private browser */ }
  return 'IDLE'
}
function remember() {
  try { localStorage.setItem(preference, '1') } catch { /* preference is optional */ }
}

export default function FirstRep({ children, onReady, loadScene = defaultScene }) {
  useLang()
  const [state, setState] = useState(initialState)
  const current = useRef(state)
  const readyRef = useRef(onReady)
  readyRef.current = onReady
  const sceneLoaderRef = useRef(loadScene)
  sceneLoaderRef.current = loadScene
  const canvas = useRef(null)
  const panel = useRef(null)
  const meter = useRef(null)
  const scene = useRef(null)
  const pointer = useRef(null)
  const focus = useRef(false)
  const [ready, setReady] = useState(false)
  const [completed, setCompleted] = useState(false)
  // The flight: between the opening and the sign-in panel the page is a few screens longer, and
  // scrolling them moves the lens along the weight (flight.js). Not for a visitor who had already
  // scrolled on when the scene arrived: the panel would move away under them.
  const run = useRef(null)
  const share = useRef(0)
  const [flight, setFlight] = useState(false)
  const [stop, setStop] = useState(0)
  const [away, setAway] = useState(0) // off the opening: 1 its title steps back, 2 its controls do too
  const revealed = ['AUTH_READY', 'AUTH_REVEAL', 'FALLBACK'].includes(state)

  function send(event) {
    const next = transition(current.current, event)
    if (next === current.current) return false
    current.current = next
    setState(next)
    return true
  }

  function release() {
    const p = pointer.current
    pointer.current = null
    if (p?.element.hasPointerCapture?.(p.id)) p.element.releasePointerCapture(p.id)
  }

  function progress(amount) {
    const percent = Math.floor(Math.min(amount / liftConfig.threshold, 1) * 100)
    meter.current?.style.setProperty('--lift', percent + '%')
    meter.current?.setAttribute('aria-valuenow', String(percent))
    scene.current?.lift(amount)
  }

  function cancel(e) {
    if (!pointer.current || (e?.pointerId != null && e.pointerId !== pointer.current.id)) return
    release()
    if (send('CANCEL')) {
      progress(0)
      send('RESET')
    }
  }

  function complete() {
    if (!send('COMPLETE')) return
    release()
    progress(1)
    remember()
    setCompleted(true)
    scene.current?.complete()
  }

  function activate() {
    readyRef.current?.()
    if (pointer.current || !send('GRIP')) return
    send('MOVE')
    complete()
  }

  function grip(e) {
    if (e.button !== 0 || !e.isPrimary || pointer.current || !send('GRIP')) return
    readyRef.current?.()
    const element = e.currentTarget
    const travel = Math.min(liftConfig.distance, element.closest('.rep-opening').clientHeight * 0.23)
    pointer.current = { id: e.pointerId, start: e.clientY, y: e.clientY, time: e.timeStamp, travel, element }
    try { element.setPointerCapture(e.pointerId) } catch { cancel(e); return }
    back()
    scene.current?.grip()
  }

  function move(e) {
    const p = pointer.current
    if (p?.id !== e.pointerId) return
    const speed = (p.y - e.clientY) * 1000 / Math.max(1, e.timeStamp - p.time)
    p.time = e.timeStamp
    p.y = e.clientY
    send('MOVE')
    const x = normalizedLift(p.start - p.y, p.travel, speed)
    if (x >= liftConfig.threshold) complete()
    else progress(x)
  }

  // How far the page scrolls while the stage stays put, less a little to rest at the last stop.
  // None where the styles leave the flight out (a short screen).
  const reach = () => (run.current.offsetHeight - run.current.firstElementChild.offsetHeight) * 0.9

  function next() {
    if (stop >= STOPS) { skip(); return }
    window.scrollTo({ top: window.scrollY + run.current.getBoundingClientRect().top + reach() * (stop + 1) / STOPS, behavior: 'smooth' })
  }

  function back() { if (share.current) window.scrollTo(0, 0) }

  function skip() {
    readyRef.current?.()
    release()
    remember()
    focus.current = true
    send('SKIP')
    scene.current?.finish()
  }

  useEffect(() => {
    if (current.current === 'AUTH_READY') { readyRef.current?.(); return }
    let live = true
    const media = window.matchMedia(reduced)
    const fail = () => {
      if (!live) return
      readyRef.current?.()
      release()
      scene.current?.dispose()
      scene.current = null
      setReady(false)
      if (current.current !== 'AUTH_READY') send('FAIL')
    }
    const simplify = () => {
      if (!media.matches) return
      readyRef.current?.()
      release()
      send('REDUCED_MOTION')
      scene.current?.dispose()
      scene.current = null
      setReady(false)
    }
    const blur = () => cancel()
    const key = e => {
      if (e.key === 'Escape') cancel()
      if (e.code === 'Space' && !e.repeat && e.target === document.body && scene.current && !share.current &&
          panel.current?.getBoundingClientRect().top >= window.innerHeight - 2 && ['IDLE', 'RESETTING'].includes(current.current)) {
        e.preventDefault()
        activate()
      }
    }
    window.addEventListener('blur', blur)
    window.addEventListener('keydown', key)
    media.addEventListener?.('change', simplify)
    sceneLoaderRef.current().then(({ createScene, discard }) => {
      if (!live || !['IDLE', 'RESETTING', 'GRIPPED', 'LIFTING'].includes(current.current)) { discard?.(); return }
      scene.current = createScene(canvas.current, { fail, rest: () => send('REST') })
      setReady(true)
      readyRef.current?.()
    }).catch(fail)
    return () => {
      live = false
      release()
      scene.current?.dispose()
      scene.current = null
      media.removeEventListener?.('change', simplify)
      window.removeEventListener('blur', blur)
      window.removeEventListener('keydown', key)
    }
  }, [])

  // Once the boot screen is off the page: until then nobody sees what they would scroll through.
  useEffect(() => {
    if (!ready) return
    const start = () => setFlight(window.scrollY <= 40)
    const boot = document.getElementById('boot')
    if (!boot) { start(); return }
    const gone = new MutationObserver(() => { if (!boot.isConnected) { gone.disconnect(); start() } })
    gone.observe(boot.parentNode, { childList: true })
    return () => gone.disconnect()
  }, [ready])

  const flown = flight && ready && !revealed && state !== 'COMPLETED'
  useEffect(() => {
    if (!flown) return
    const follow = () => {
      if (!run.current) return // a last scroll event as the screen closes
      const now = flightAt(-run.current.getBoundingClientRect().top, reach())
      if (now === share.current) return
      share.current = now
      setStop(stopAt(now))
      const far = now > 0.13 ? 2 : now > 0.04 ? 1 : 0
      setAway(far)
      if (far) cancel() // but not for the last pixels of a scroll under a thumb
      scene.current?.fly(now)
    }
    follow()
    window.addEventListener('scroll', follow, { passive: true })
    window.addEventListener('resize', follow)
    return () => {
      window.removeEventListener('scroll', follow)
      window.removeEventListener('resize', follow)
      share.current = 0
      setStop(0)
      setAway(0)
    }
  }, [flown])

  useEffect(() => {
    if (state === 'COMPLETED') {
      const timer = setTimeout(() => { focus.current = true; send('REVEAL') }, 370)
      return () => clearTimeout(timer)
    }
    if (state === 'AUTH_REVEAL') {
      const timer = setTimeout(() => send('READY'), 640)
      return () => clearTimeout(timer)
    }
    if (state === 'RESETTING') {
      const timer = setTimeout(() => send('REST'), 560)
      return () => clearTimeout(timer)
    }
  }, [state])

  useLayoutEffect(() => {
    if (!revealed || !focus.current) return
    focus.current = false
    const el = panel.current
    window.scrollTo(0, 0)
    const first = el.querySelector('button:not(:disabled), a[href], input:not(:disabled)') || el
    first.focus({ preventScroll: true })
    if (first.getBoundingClientRect().bottom > window.innerHeight) first.scrollIntoView({ block: 'center' })
    if (state !== 'AUTH_REVEAL') return
    const wide = window.matchMedia('(min-width: 900px)').matches
    const slide = animate(el, wide ? { x: [54, 0] } : { y: [44, 0] }, { duration: 0.5, ease: 'easeOut' })
    const buttons = el.querySelectorAll('button')
    const fade = buttons.length && animate(buttons, { opacity: [0.6, 1] }, { duration: 0.26, delay: stagger(0.035) })
    return () => { slide.complete(); if (fade) fade.complete() }
  }, [revealed, state])

  // The statement of the sign-in panel, a sentence to a stop. Where a language says it in one, it
  // stays while the lens moves on.
  const lines = sentences(t('Your workouts. Your weights. Your profile.'))
  const say = lines.length === STOPS ? lines : [lines.join(' ')]

  return <div className="first-rep" data-state={state} data-rendered={ready} data-auth={revealed} data-flight={flown} data-away={away}>
    <div className="rep-run" ref={run}><div className="rep-stage">
      <canvas aria-hidden="true" ref={canvas} />
      <div className="rep-header">
        <div className="rep-brand" dir="ltr"><BrandMark height={23} color="currentColor" /><span>IRONVANE</span></div>
        {!revealed && <button type="button" className="rep-skip" onClick={skip}>{t('Skip to sign in')} <span aria-hidden="true">↗</span></button>}
      </div>
      {flown && <>
        {/* Read out from the status line below. */}
        <div className="rep-say" data-whole={say.length === 1} aria-hidden="true">
          {say.map((line, i) => <p key={i} data-on={say.length === 1 ? stop > 0 : stop === i + 1}>{line}</p>)}
        </div>
        <button type="button" className="rep-next" aria-label={t('Next')} onClick={next}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
        </button>
      </>}
      <span className="rep-status" role="status">{completed ? t('Rep complete') : flown && stop ? say[stop - 1] || say[0] : ''}</span>
    </div>
    {/* On the page and not on the stage, which stays put during the flight: these scroll away with
        the first screen, and scrolling to one of them finds it. */}
    {!revealed && <div className="rep-opening">
      <h1 className="rep-title" dir="ltr" lang="en">THE FIRST <em>REP</em></h1>
      {ready && <>
        <div className="rep-meter" ref={meter} role="progressbar" aria-label={t('Lift progress')}
          aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" dir="ltr">
          <div className="rep-track" />
        </div>
        <button type="button" className="rep-grip" aria-label={t('Lift to sign in')} aria-describedby="rep-instruction"
          onPointerDown={grip} onPointerMove={move} onPointerUp={cancel} onPointerCancel={cancel}
          onLostPointerCapture={cancel} onFocus={back} onClick={e => { if (!e.detail) activate() }} />
        <button type="button" className="rep-instruction" id="rep-instruction" onFocus={back} onClick={activate}>
          <svg viewBox="0 0 32 28" fill="none" stroke="currentColor" strokeWidth="2.7" aria-hidden="true">
            <path d="m5 23 11-9 11 9" /><path d="m5 13 11-9 11 9" opacity=".55" />
          </svg>
          <strong>{t('Drag up to lift')}</strong>
          <span>{t('Press Space or tap to lift')}</span>
        </button>
        {completed && <span className="rep-pulse" aria-hidden="true" />}
      </>}
    </div>}
    </div>
    <section className="rep-auth" ref={panel} tabIndex={-1} onClickCapture={remember}>
      {state === 'FALLBACK' && <svg aria-hidden="true" width="96" height="46" viewBox="0 0 96 46"
        style={{ alignSelf: 'end' }} fill="#202521" stroke="#a4a9a5" strokeWidth="2">
        <path d="M26 19h44v8H26z" fill="#a4a9a5" />
        <path d="M9 4h16l6 7v24l-6 7H9l-6-7V11z M71 4h16l6 7v24l-6 7H71l-6-7V11z" />
        <path d="M21 5v36M75 5v36" stroke="#ff6b2c" />
      </svg>}
      {children}
    </section>
  </div>
}
