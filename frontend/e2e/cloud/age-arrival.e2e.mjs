// The age question and an account's profile that takes its time (src/lib/age-policy.js bandPending):
// a returning account is never asked on a new device, a new account is, once its profile is in.
import { test as base, expect, answerAge } from '../fixtures.mjs'
import { linkedApi } from './linked-fixture.mjs'
import { ageQuestion, inAppReturning, watchAgeQuestion } from './in-app.mjs'
import { pretendProject } from './pretend-project.mjs'

const test = base.extend(linkedApi)
// Every request is the page's own, so the route below holds all of them.
test.use({ serviceWorkers: 'block' })

const hi = page => page.getByText(/^Hi Sam\b/)
const tab = (page, id) => page.locator(`#tabbar [data-tour="tab-${id}"]`)

// GET /api/data as this test wants it: 'hold' until told otherwise, 'fail' as with no server, 'pass'.
async function profileReads(page) {
  let mode = 'hold'
  const waiting = []
  const settle = route => (mode === 'fail' ? route.abort('connectionrefused') : route.continue())
  await page.route('**/api/data', route => {
    if (route.request().method() !== 'GET') return route.continue()
    if (mode === 'hold') { waiting.push(route); return }
    return settle(route)
  })
  return {
    waiting: () => waiting.length,
    async become(next) { mode = next; await Promise.all(waiting.splice(0).map(settle)) },
  }
}

// Signs in to the account and goes on into the app through its own server's sign-in.
async function link(page) {
  await page.addInitScript(() => localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 })))
  await pretendProject(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/account')
  await expect(page.locator('.iv-acct')).toHaveAttribute('data-mode', 'signin', { timeout: 15_000 })
  await page.fill('input[name="email"]', 'sam@example.com')
  await page.fill('input[name="password"]', 'right-password')
  await page.click('[data-submit]')
  await expect(page.locator('.iv-acct')).toHaveAttribute('data-mode', 'account')
  await page.click('[data-continue]')
}

// The first device: the account is new. Asked only once its (empty) profile is known, and the answer is saved.
async function firstDevice(page) {
  const reads = await profileReads(page)
  await link(page)
  await expect(hi(page)).toBeVisible({ timeout: 20_000 })
  await expect.poll(reads.waiting).toBe(1)
  await expect(ageQuestion(page)).toHaveCount(0)
  await reads.become('pass')
  await expect(ageQuestion(page)).toBeVisible()
  await expect(page.locator('#tabbar')).toHaveCount(0)
  await page.getByRole('button', { name: '18 or older' }).click()
  await expect(ageQuestion(page)).toHaveCount(0)
  await expect(hi(page)).toBeVisible()
  await expect.poll(async () => (await (await page.request.get('/api/data')).json()).state?.ageBand).toBe('adult')
}

async function newDevice(browser, baseURL, use) {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' })
  const external = []
  try {
    await answerAge(context)
    await context.route(/^https?:/, route => {
      const host = new URL(route.request().url()).hostname
      if (host === 'localhost' || host === '127.0.0.1') return route.fallback()
      external.push(host)
      return route.abort()
    })
    const timesAsked = await watchAgeQuestion(context)
    const page = await context.newPage()
    const reads = await profileReads(page)
    await link(page)
    await expect(hi(page)).toBeVisible({ timeout: 20_000 })
    await expect.poll(reads.waiting).toBe(1)
    await use({ page, reads, timesAsked })
    expect(external).toEqual([])
  } finally {
    await context.close()
  }
}

test('a returning account is not asked its age on a new device while its profile is on the way', async ({ page, browser, baseURL }) => {
  await firstDevice(page)
  await newDevice(browser, baseURL, async ({ page: other, reads, timesAsked }) => {
    // The profile is held back, and the app is open meanwhile.
    await other.waitForTimeout(1500)
    expect(await timesAsked(other)).toBe(0)
    await tab(other, 'stats').click()
    await expect(other).toHaveURL(/#\/stats$/)
    await tab(other, 'home').click()
    await reads.become('pass')
    await inAppReturning(other, timesAsked)
    await other.reload()
    await inAppReturning(other, timesAsked)
  })
})

test('nor while the server cannot be reached for it: the app stays open, over a reload too', async ({ page, browser, baseURL }) => {
  await firstDevice(page)
  await newDevice(browser, baseURL, async ({ page: other, reads, timesAsked }) => {
    await reads.become('fail')
    await expect(other.locator('.conn-t')).toBeVisible()
    await expect(hi(other)).toBeVisible()
    await expect(other.locator('#tabbar')).toBeVisible()
    await other.reload()
    await expect(hi(other)).toBeVisible({ timeout: 20_000 })
    await expect(other.locator('.conn-t')).toBeVisible()
    expect(await timesAsked(other)).toBe(0)
    // Back: the app tries again by itself.
    await reads.become('pass')
    await other.evaluate(() => window.dispatchEvent(new Event('online')))
    await inAppReturning(other, timesAsked)
  })
})
