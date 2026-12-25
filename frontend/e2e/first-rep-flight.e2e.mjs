// The flight between the opening and sign-in (src/first-rep/flight.js): scrolling moves the lens
// along the weight, the same way is there by button, and sign-in is never behind it.
import AxeBuilder from '@axe-core/playwright'
import { expect } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, reducedMotion: 'no-preference' })

const screen = page => page.locator('.first-rep')
const guest = page => page.locator('.rep-auth .btn', { hasText: /Continue without account|متابعة بدون حساب/ })
const said = page => page.locator('.rep-say p[data-on=true]')

async function open(page, browserName) {
  await page.goto('/')
  const able = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  })
  test.skip(!able && browserName !== 'chromium', 'No WebGL2 here: the opening is the plain sign-in, see first-rep.e2e.mjs')
  await expect(screen(page)).toHaveAttribute('data-flight', 'true', { timeout: 12_000 })
}
// To a stop, 0 to 3, by scrolling.
const to = (page, stop) => page.evaluate(stop => {
  const run = document.querySelector('.rep-run')
  scrollTo(0, (run.offsetHeight - run.firstElementChild.offsetHeight) * 0.9 * stop / 3)
}, stop)

for (const { name, size, lang = 'en', words } of [
  { name: 'a phone', size: [390, 664], words: ['Your workouts.', 'Your weights.', 'Your profile.'] },
  { name: 'a small phone', size: [320, 640], words: ['Your workouts.', 'Your weights.', 'Your profile.'] },
  { name: 'a wide screen, in Arabic', size: [1366, 768], lang: 'ar', words: ['تمارينك.', 'أوزانك.', 'ملفك الشخصي.'] },
]) {
  test.describe(name, () => {
    test.use({ locale: lang })
    test(`scrolling flies past three stops to sign-in, on ${name}`, async ({ page, browserName }) => {
      await page.setViewportSize({ width: size[0], height: size[1] })
      await open(page, browserName)
      await expect(said(page)).toHaveCount(0)
      for (const [i, word] of words.entries()) {
        await to(page, i + 1)
        await expect(said(page)).toHaveText(word)
        await expect(page.locator('.rep-instruction')).toHaveCSS('opacity', '0')
        await expect(page.locator('.rep-grip')).toHaveCSS('pointer-events', 'none')
        await expect(page.locator('.rep-stage canvas')).toBeInViewport({ ratio: 0.95 })
        await expect(page.locator('.rep-skip')).toBeInViewport()
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
        const box = await page.locator('.rep-next').boundingBox()
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
        const inside = await said(page).evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })
        expect(inside, word).toBe(true)
      }
      const { violations } = await new AxeBuilder({ page }).include('.first-rep').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      expect(violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
      // Back at the opening the lift is there again.
      await page.locator('.rep-grip').focus()
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
      await expect(page.locator('.rep-instruction')).toHaveCSS('opacity', '1')
      await expect(page.locator('.rep-grip')).toHaveCSS('pointer-events', 'auto')
      await expect(said(page)).toHaveCount(0)
      // And past the last stop, the real buttons.
      await guest(page).scrollIntoViewIfNeeded()
      await guest(page).click()
      await expect(page).toHaveURL(/#\/home$/)
    })
  })
}

test('the button goes from stop to stop, and from the last to sign-in', async ({ page, browserName }) => {
  await open(page, browserName)
  const next = page.locator('.rep-next')
  await next.focus()
  for (const word of ['Your workouts.', 'Your weights.', 'Your profile.']) {
    await page.keyboard.press('Enter')
    await expect(said(page)).toHaveText(word)
    await expect.poll(async () => { const a = await page.evaluate(() => scrollY); await page.waitForTimeout(120); return a === await page.evaluate(() => scrollY) }).toBe(true)
  }
  await page.keyboard.press('Enter')
  await expect(screen(page)).toHaveAttribute('data-state', 'AUTH_READY')
  await expect(page.locator('.rep-auth button').first()).toBeFocused()
  await expect(guest(page)).toBeVisible()
})

test('skip leaves for sign-in from the middle of the way', async ({ page, browserName }) => {
  await open(page, browserName)
  await to(page, 2)
  await expect(said(page)).toHaveText('Your weights.')
  await page.locator('.rep-skip').click()
  await expect(screen(page)).toHaveAttribute('data-state', 'AUTH_READY')
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await expect(page.locator('.rep-auth button').first()).toBeInViewport()
})

test('nothing on its way up takes a tap meant for skip', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await open(page, browserName)
  for (let y = 0; y <= 660; y += 30) {
    await page.evaluate(y => scrollTo(0, y), y)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const hit = await page.locator('.rep-skip').evaluate(el => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
    })
    expect(hit, `skip can be tapped at ${y} px`).toBe(true)
  }
})

test('a short screen has the opening and sign-in, and nothing between', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await open(page, browserName)
  await expect(page.locator('.rep-next')).toBeHidden()
  const gap = await page.evaluate(() => document.querySelector('.rep-auth').getBoundingClientRect().top - document.querySelector('.rep-stage').getBoundingClientRect().bottom)
  expect(Math.abs(gap)).toBeLessThanOrEqual(1)
})
