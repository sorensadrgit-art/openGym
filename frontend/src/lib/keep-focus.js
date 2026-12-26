// Where the keyboard goes when the control it is on disappears: a removed set, a dismissed banner,
// a row whose delete was confirmed. The browser drops the focus on <body>, so Tab starts over and,
// in a workout, the next Enter ticked a set nobody had done (lib/workout-keys.js).
//
// The focus moves to the closest place left that does nothing by itself: a heading, or else the
// group the control sat in. Never to a neighbour, which after a removal is often the next remove
// button. Only after a Tab: a finger or a mouse has no place to lose.
import { canTakeFocusBack } from './focus-trap.js'

export const KEPT = 'data-focus-kept'
const HEADING = 'h1, h2, h3, h4'
// Shells around everything: "somewhere in the app" is no place, and a toast is gone in a moment.
const SHELL = '#root, #app, #modal-root, #toast, .page, .page-in, body, html'
const WAIT_MS = 60 // a screen that places the focus itself has done so by then
const onScreen = el => el.getClientRects().length > 0

/**
 * The element to focus, or null. `seen`: the controls that had the focus, newest first, each with
 * the ancestors it had then, closest first.
 */
export function focusPlace(seen, doc = document, visible = onScreen) {
  const dialog = [...doc.querySelectorAll('[aria-modal="true"]')].filter(visible).pop() || null
  const usable = el => el.isConnected && visible(el) && !el.closest('[inert]') && (!dialog || dialog.contains(el))
  for (const { el, trail } of seen) {
    // The button that opened the sheet that has just closed.
    if (el.isConnected) { if (usable(el) && canTakeFocusBack(el) && !el.closest('#toast')) return el; continue }
    for (const box of trail) {
      if (!box.isConnected) continue
      if (box.matches(SHELL)) break
      if (!usable(box)) continue
      const field = box.matches('.search, .searchf') && box.querySelector('input')
      if (field) return field // its own × was pressed: go on typing
      return [...box.querySelectorAll(HEADING)].find(usable) || box
    }
  }
  if (dialog) return dialog
  // The workout has no heading: the screen itself.
  return [...doc.querySelectorAll('#app .page:not(.under) h1, #app h1')].find(usable)
    || [...doc.querySelectorAll('#app .page:not(.under)')].find(usable) || null
}

// The browser scrolls to what Tab reaches. Safari's engine has been seen to leave it below the screen,
// so two frames later, when the control is still wholly out of sight, the page goes to it. `nearest`
// keeps clear of the tab bar and the rest timer (scroll-padding, kinetic/station.css).
function reveal(el, doc) {
  const win = doc.defaultView
  win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
    if (doc.activeElement !== el) return
    const r = el.getBoundingClientRect()
    if (r.height && (r.bottom <= 0 || r.top >= win.innerHeight)) el.scrollIntoView?.({ block: 'nearest' })
  }))
}

/** Starts watching. Returns the off switch. */
export function keepFocus(doc = document, visible = onScreen) {
  let seen = [], keyboard = false, tabbing = false, timer = 0
  const lost = () => !doc.activeElement || doc.activeElement === doc.body
  const place = () => {
    timer = 0
    if (!keyboard || !lost() || !seen.length || seen[0].el.isConnected) return
    const el = focusPlace(seen, doc, visible)
    if (!el) return
    const lent = !el.matches('a[href], button, input, [tabindex]')
    if (lent) el.tabIndex = -1
    el.setAttribute(KEPT, '')
    el.addEventListener('blur', () => { el.removeAttribute(KEPT); if (lent) el.removeAttribute('tabindex') }, { once: true })
    el.focus({ preventScroll: true })
  }
  const watcher = new MutationObserver(() => {
    if (!timer && lost() && seen.length && !seen[0].el.isConnected) timer = setTimeout(place, WAIT_MS)
  })
  const onFocus = e => {
    const el = e.target
    if (!el?.matches || el.hasAttribute(KEPT)) return
    if (tabbing) reveal(el, doc)
    const trail = []
    for (let p = el.parentElement; p; p = p.parentElement) trail.push(p)
    seen = [{ el, trail }, ...seen.filter(x => x.el !== el)].slice(0, 8)
  }
  const onKey = e => {
    if (e.key !== 'Tab') return
    tabbing = true
    if (keyboard) return
    keyboard = true
    watcher.observe(doc.body, { childList: true, subtree: true })
  }
  // Only the focus Tab itself moves: a screen that places it on purpose may want the page to stay.
  const onKeyUp = () => { tabbing = false }
  const onPointer = () => { tabbing = false; keyboard = false; watcher.disconnect() }
  doc.addEventListener('focusin', onFocus)
  doc.addEventListener('keydown', onKey, true)
  doc.addEventListener('keyup', onKeyUp, true)
  doc.addEventListener('pointerdown', onPointer, true)
  return () => {
    clearTimeout(timer)
    watcher.disconnect()
    doc.removeEventListener('focusin', onFocus)
    doc.removeEventListener('keydown', onKey, true)
    doc.removeEventListener('keyup', onKeyUp, true)
    doc.removeEventListener('pointerdown', onPointer, true)
  }
}
