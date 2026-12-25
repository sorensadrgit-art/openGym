// Less motion, by the phone's setting and by the app's own (Settings, Motion): nothing travels on
// the main screens. A recorder notes what starts: CSS animations, transitions that travel, an
// element's own animate() and gliding scrolls. Not a frame loop: those ask in their own code.
// The boot screen is left out: it plays before the app has read its own setting (docs/next/a11y.md).
import { expect, click, enterAsGuest, openRoute, seedOnNextLoad, workout, EX } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, colorScheme: 'dark', viewport: { width: 390, height: 844 } })

function record() {
  const seen = window.__moved = []
  const MOVES = /transform|translate|scale|rotate|^top|^left|^right|^bottom|inset|width|height|margin|offset|clip|stroke-dash/
  const long = list => Math.max(...list.split(',').map(v => parseFloat(v) * (/\dms/.test(v) ? 1 : 1000))) > 50
  const name = e => (e.target.id || e.target.getAttribute('class') || e.target.localName) + (e.pseudoElement || '')
  const note = (e, what, time) => {
    if (e.target.closest?.('#boot')) return
    if (long(getComputedStyle(e.target, e.pseudoElement || null)[time])) seen.push(what + ' on ' + name(e))
  }
  addEventListener('animationstart', e => note(e, e.animationName, 'animationDuration'), true)
  addEventListener('transitionrun', e => { if (MOVES.test(e.propertyName)) note(e, e.propertyName, 'transitionDuration') }, true)
  const animate = Element.prototype.animate
  Element.prototype.animate = function (frames, options) {
    if ((options?.duration ?? options) > 50 && !this.closest('#boot')) seen.push('animate on ' + (this.id || this.getAttribute('class') || this.localName))
    return animate.call(this, frames, options)
  }
  for (const [on, method] of [[Element.prototype, 'scrollIntoView'], [Element.prototype, 'scrollTo'], [window, 'scrollTo']]) {
    const real = on[method]
    on[method] = function (...args) {
      if (args[0]?.behavior === 'smooth') seen.push('gliding ' + method)
      return real.apply(this, args)
    }
  }
}

async function walk(page, motion) {
  await page.addInitScript(record)
  await page.addInitScript(motion => {
    localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
    if (motion) localStorage.setItem('gym_display', JSON.stringify({ motion }))
  }, motion)
  await enterAsGuest(page, [workout(1, EX.squat, 6), workout(2, EX.bench, 6)])
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    const sets = () => [{ w: 60, r: 8, done: false }, { w: 60, r: 8, done: false }]
    Object.assign(s, { lang: 'en', langAuto: false, workoutView: 'cards', weighIn: false, seasonal: { halloween: 'off', christmas: 'on' },
      active: { id: 'qa', d: '2026-11-27', start: Date.now(), name: 'QA', cur: 0, entries: [
        { id: '0025', target: { mode: 'reps', sets: 2, reps: 8, rest: 90 }, sets: sets() }] } })
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  })
  await page.reload()
  for (const [route, ready] of [['/home', '.iv-home h1'], ['/plan', '.iv-plan h1'], ['/library', '.iv-library h1'], ['/settings', '.sp-root-title'],
    ['/stats?focus=weekly-volume', '#weekly-volume'], ['/addons', '.addons-hero h1'], ['/stats?wrapped=' + new Date().getFullYear(), '.iv-stats h1'], ['/workout', '[data-tour="tick"]']]) {
    await openRoute(page, route)
    await expect(page.locator(ready).first()).toBeAttached()
    // Two frames: what a screen starts on arrival has started by then.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    if (route.includes('focus=')) await click(page.locator('.stats-index button').nth(1))
  }
  await click(page.locator('[data-tour="tick"]'))
  await expect(page.locator('#timer')).toBeVisible()
  return page.evaluate(() => [...new Set(window.__moved)])
}

test.describe('the phone asks for less motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('nothing travels on the main screens', async ({ page }) => { expect(await walk(page)).toEqual([]) })
})

test.describe('the phone allows motion', () => {
  test.use({ reducedMotion: 'no-preference' })
  test('nothing travels with the app set to Less', async ({ page }) => { expect(await walk(page, 'less')).toEqual([]) })
  test('nothing travels with the app set to Reduced', async ({ page }) => {
    // Fades may stay, so only what moves counts: animate() asks in its own code (lib tests).
    expect((await walk(page, 'calm')).filter(what => !what.startsWith('animate on'))).toEqual([])
  })
  // The control: with motion allowed the same walk is full of it, so the tests above can see.
  test('the recorder sees animations and gliding scrolls', async ({ page }) => {
    const seen = await walk(page)
    expect(seen.length).toBeGreaterThan(5)
    expect(seen).toContain('gliding scrollIntoView')
  })
})
