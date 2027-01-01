import React, { useLayoutEffect, useRef } from 'react'

export const gsapTurn = {
  start(node, { direction, interrupted, complete }) {
    let cancelled = false
    let tween
    import('gsap').then(({ gsap }) => {
      if (cancelled) return
      if (!interrupted || !node.style.transform) {
        gsap.set(node, { xPercent: -24 * direction, scaleX: 0.06, opacity: 0.6 })
      }
      tween = gsap.to(node, {
        xPercent: 28 * direction,
        scaleX: 0.52,
        opacity: 0,
        duration: 0.36,
        ease: 'power2.out',
        onComplete: complete,
      })
    }).catch(() => { if (!cancelled) complete() })
    return { cancel() { cancelled = true; tween?.kill() } }
  },
}

function clear(node) {
  node.hidden = true
  node.removeAttribute('style')
}

export function SpreadMotion({ page, driver }) {
  const node = useRef(null)
  const lastPage = useRef(page)
  const media = useRef(null)
  const turn = useRef(null)

  useLayoutEffect(() => {
    if (!driver) return
    const element = node.current
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    media.current = preference
    const stop = () => {
      const running = turn.current
      turn.current = null
      running?.handle?.cancel()
      clear(element)
    }
    const onChange = () => { if (preference.matches) stop() }
    if (preference.addEventListener) preference.addEventListener('change', onChange)
    else preference.addListener(onChange)
    return () => {
      if (preference.removeEventListener) preference.removeEventListener('change', onChange)
      else preference.removeListener(onChange)
      media.current = null
      stop()
    }
  }, [driver])

  useLayoutEffect(() => {
    const previous = lastPage.current
    lastPage.current = page
    if (!driver || media.current?.matches || previous === page) return
    const element = node.current
    const running = turn.current
    const next = { handle: null }
    turn.current = next
    running?.handle?.cancel()
    element.hidden = false
    next.handle = driver.start(element, {
      direction: page > previous ? 1 : -1,
      interrupted: Boolean(running),
      complete() {
        if (turn.current !== next) return
        turn.current = null
        clear(element)
      },
    })
  }, [driver, page])

  return (
    <div className="fb-fold-window" aria-hidden="true">
      <div className="fb-fold" ref={node} data-page-turn aria-hidden="true" hidden />
    </div>
  )
}
