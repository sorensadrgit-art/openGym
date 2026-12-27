// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { focusPlace, keepFocus, KEPT } from './keep-focus.js'
import { workoutKeyAction } from './workout-keys.js'

const all = () => true
const $ = id => document.getElementById(id)
const press = (key, target = document.activeElement) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
/** What the watcher does, without its timer: the controls that had the focus, newest first. */
const trailOf = el => { const trail = []; for (let p = el.parentElement; p; p = p.parentElement) trail.push(p); return { el, trail } }

describe('focusPlace', () => {
  const page = html => { document.body.innerHTML = `<div id="root"><div id="app"><div class="page"><h1 id="h">Today</h1>${html}</div></div></div><div id="modal-root"></div>` }

  it('goes to the group the control sat in, not to the next remove button', () => {
    page('<div id="sets"><button id="a">Remove 1</button><button id="b">Remove 2</button></div>')
    const seen = [trailOf($('a'))]; $('a').remove()
    expect(focusPlace(seen, document, all).id).toBe('sets')
  })
  it('prefers a heading in that group', () => {
    page('<section id="s"><h2 id="t">History</h2><div id="row"><button id="a">Delete</button></div></section>')
    const seen = [trailOf($('a'))]; $('row').remove()
    expect(focusPlace(seen, document, all).id).toBe('t')
  })
  it('goes to the page heading when nothing closer is left', () => {
    page('<div id="banner"><button id="a">Dismiss</button></div>')
    const seen = [trailOf($('a'))]; $('banner').remove()
    expect(focusPlace(seen, document, all).id).toBe('h')
  })
  it('keeps typing after the × of a search field', () => {
    page('<div class="search"><input id="q"><button id="x">Clear</button></div>')
    const seen = [trailOf($('x'))]; $('x').remove()
    expect(focusPlace(seen, document, all).id).toBe('q')
  })
  it('returns to the button that opened a closed sheet, and stays in a sheet that is open', () => {
    page('<button id="open">Set 2</button>')
    $('modal-root').innerHTML = '<div id="low" aria-modal="true"><button id="del">Remove</button></div>'
    const seen = [trailOf($('del')), trailOf($('open'))]; $('del').remove()
    expect(focusPlace(seen, document, all).id).toBe('low')
    $('low').remove()
    expect(focusPlace(seen, document, all).id).toBe('open')
  })
  it('never lands in the toast', () => {
    page('<div id="sets"><button id="a">Set 3</button></div>')
    document.body.insertAdjacentHTML('beforeend', '<div id="toast"><button id="close">Close</button><button id="undo">Undo</button></div>')
    const seen = [trailOf($('undo')), trailOf($('close')), trailOf($('a'))]; $('undo').remove()
    expect(focusPlace(seen, document, all).id).toBe('a')
  })
})

describe('keepFocus', () => {
  let stop
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = '<div id="app"><div class="page"><h1 id="h">Workout</h1><div id="sets"><button id="a">Remove</button><button id="b">Done</button></div></div></div>'
    stop = keepFocus(document, all)
  })
  afterEach(() => { stop(); vi.useRealTimers() })
  const remove = async id => { $(id).remove(); if (document.activeElement?.id === id) document.activeElement.blur(); await Promise.resolve(); await vi.advanceTimersByTimeAsync(80) }

  it('after a Tab, takes over from a removed control and lets go again on the next one', async () => {
    press('Tab', document.body); $('a').focus()
    await remove('a')
    expect(document.activeElement.id).toBe('sets')
    expect($('sets').hasAttribute(KEPT)).toBe(true)
    // In a workout this Enter used to tick the next set.
    expect(workoutKeyAction({ key: 'Enter', target: $('sets') }, { tabbed: true })).toBeNull()
    $('b').focus()
    expect($('sets').hasAttribute(KEPT)).toBe(false)
    expect($('sets').hasAttribute('tabindex')).toBe(false)
  })
  it('brings what Tab reached into view when the browser did not', async () => {
    const seenAt = (id, top) => {
      $(id).getBoundingClientRect = () => ({ top, bottom: top + 40, height: 40 })
      $(id).scrollIntoView = vi.fn()
    }
    seenAt('a', innerHeight + 300); seenAt('b', 100)
    press('Tab', document.body); $('a').focus()
    await vi.advanceTimersByTimeAsync(60)
    expect($('a').scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
    press('Tab'); $('b').focus()                     // in view already
    await vi.advanceTimersByTimeAsync(60)
    expect($('b').scrollIntoView).not.toHaveBeenCalled()
    // The key is up: a screen that places the focus itself decides about its own scrolling.
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab' }))
    $('a').scrollIntoView.mockClear(); $('a').focus({ preventScroll: true })
    await vi.advanceTimersByTimeAsync(60)
    expect($('a').scrollIntoView).not.toHaveBeenCalled()
  })
  it('leaves a finger or a mouse alone', async () => {
    press('Tab', document.body)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    $('a').focus()
    await remove('a')
    expect(document.activeElement).toBe(document.body)
  })
  it('leaves a screen alone that places the focus itself', async () => {
    press('Tab', document.body); $('a').focus()
    $('a').remove(); $('b').focus()
    await vi.advanceTimersByTimeAsync(80)
    expect(document.activeElement.id).toBe('b')
  })
})
