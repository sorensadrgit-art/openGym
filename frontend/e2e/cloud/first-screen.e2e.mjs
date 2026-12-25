// The hosted edition's sign-in with reduced motion: the boot entry draws its opening words before
// the app has arrived, and they stay put when it does (src/first-rep/PanelWait.jsx).
import { test as base, expect } from '../fixtures.mjs'
import { linkedApi } from './linked-fixture.mjs'

const test = base.extend(linkedApi)

test('reduced motion shows the sign-in opening while the app is still on its way', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let release
  const hold = new Promise(resolve => { release = resolve })
  await page.route(/\/assets\/App-[^/]+\.js$/, async route => { await hold; await route.continue() })
  await page.addInitScript(() => {
    window.__shift = 0
    try { new PerformanceObserver(list => { for (const e of list.getEntries()) window.__shift += e.value }).observe({ type: 'layout-shift', buffered: true }) } catch { /* Chromium only */ }
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const say = page.getByRole('heading', { level: 1, name: /Your workouts/ })
  try {
    await expect(say).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('#boot')).toBeHidden()
    await expect(page.locator('.rep-auth').getByRole('button')).toHaveCount(0)
  } finally { release() }
  await expect(page.getByRole('button', { name: 'Sign in or create account' })).toBeVisible({ timeout: 15_000 })
  await expect(say).toHaveCount(1)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__shift)).toBeLessThan(0.1)
})
