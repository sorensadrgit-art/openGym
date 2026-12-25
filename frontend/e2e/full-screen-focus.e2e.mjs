// Views that cover the whole screen keep the keyboard, dialogs give it back, and what is written in
// a dialog can be read. Found by a keyboard and contrast pass over every dialog (2026-12-25).
import AxeBuilder from '@axe-core/playwright'
import { expect, seedOnNextLoad, openRoute, EX } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, reducedMotion: 'reduce' })

const DAY = '2026-11-10'
const at = Date.parse(DAY + 'T18:00:00')
const past = { id: 'p', d: DAY, start: at, end: at + 3_600_000, name: 'Push', prs: [], entries: [{ id: EX.bench, sets: [{ w: 60, r: 8, done: true }] }] }

async function seed(page, extra = {}) {
  await seedOnNextLoad(page, s => {
    localStorage.setItem('gym_guest', '1')
    localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  }, { lang: 'en', langAuto: false, unit: 'kg', theme: 'light', gifSize: 'off', weighIn: false, sound: false,
    seasonal: { halloween: 'off', christmas: 'off' }, workouts: [past], ...extra })
}
const inside = (page, sel) => page.evaluate(s => !!document.activeElement.closest(s), sel)
const contrast = async (page, sel) => {
  const { violations } = await new AxeBuilder({ page }).include(sel).withRules(['color-contrast']).analyze()
  return violations.flatMap(v => v.nodes.map(n => n.target.join(' ') + ' ' + n.failureSummary))
}

test('Tab stays in the year story while it covers the page', async ({ page }) => {
  await seed(page)
  await page.goto('/#/stats?wrapped=2026')
  await expect(page.locator('.wrapped')).toBeVisible()
  for (const key of [...Array(8).fill('Tab'), ...Array(8).fill('Shift+Tab')]) {
    await page.keyboard.press(key)
    expect(await inside(page, '.wrapped'), key).toBe(true)
  }
})

test('the story\'s arrows point outward in Arabic too', async ({ page }) => {
  await seed(page, { lang: 'ar' })
  await page.goto('/#/stats?wrapped=2026')
  await expect(page.locator('.wrapped')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const icons = page.locator('.wr-foot .wr-nav .icn')
  // Drawn as left and right, and mirrored once by the page's own right-to-left rule.
  await expect(icons.nth(0)).toHaveAttribute('data-icon', 'chevronLeft')
  await expect(icons.nth(1)).toHaveAttribute('data-icon', 'chevronRight')
  for (const i of [0, 1]) await expect(icons.nth(i)).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)')
})

test('Tab stays in the circuit timer, and Escape goes back to its card', async ({ page }) => {
  const sgCircuit = { mode: 'emom', every: 60, count: 6 }
  const entry = id => ({ id, sg: 'g', target: { id, sets: 1, reps: 8, sgCircuit }, sets: [{ w: 60, r: 8, done: false }] })
  await seed(page, { active: { id: 'live', d: DAY, name: 'Clock', start: Date.now() - 60_000, cur: 0, entries: [entry(EX.bench), entry(EX.row)] } })
  await page.goto('/#/workout')
  const player = page.locator('.cp-screen')
  const card = page.locator('[data-circuit-card] button').first()
  // The clock opens by itself the first time.
  await expect(player).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(player).toHaveCount(0)
  // Reached with Tab: on this screen Enter ticks the next set otherwise (lib/workout-keys.js).
  await card.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(card).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(player).toBeVisible()
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab')
    expect(await inside(page, '.cp-screen'), 'press ' + i).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(player).toHaveCount(0)
  await expect(card).toBeFocused()
})

test('the date picker has a name, and closing it goes back to its button', async ({ page }) => {
  await seed(page)
  await page.goto('/#/home')
  await openRoute(page, '/measurements')
  const field = page.locator('[data-datefield]').first()
  if (!await field.count()) await page.getByRole('button', { name: /^Log/ }).first().click()
  await field.focus()
  await page.keyboard.press('Enter')
  const picker = page.getByRole('dialog').filter({ has: page.locator('[data-datepicker]') })
  await expect(picker).toHaveAttribute('aria-label', /\S/)
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await expect(field).toBeFocused()
})

for (const look of ['glass', 'blocks', 'bold', 'refined']) for (const theme of ['light', 'dark']) {
  test(`the effort list and a danger row can be read (${look}, ${theme})`, async ({ page }) => {
    const target = { id: EX.bench, sets: 2, reps: 8 }
    await seed(page, { look, theme, effort: 'rir', workoutView: 'cards',
      active: { id: 'live', d: DAY, name: 'Push', start: Date.now() - 60_000, cur: 0, entries: [{ id: EX.bench, target, sets: [{ w: 60, r: 8, done: false }, { w: 60, r: 8, done: false }] }] } })
    await page.goto('/#/workout')
    await page.getByRole('button', { name: 'Workout options', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Workout options', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.sheet')).toHaveCount(0)
    await page.getByRole('button', { name: /Exercise options/ }).first().click()
    const more = page.locator('.sheet .menu-more')
    if (!await page.locator('.sheet .menu-item.danger').count()) await more.click()
    expect(await contrast(page, '.sheet .menu-item.danger')).toEqual([])
    await page.keyboard.press('Escape')
    await expect(page.locator('.sheet')).toHaveCount(0)
    await page.locator('.effcell').first().click()
    await expect(page.locator('.effpick')).toBeVisible()
    expect(await contrast(page, '.effpick')).toEqual([])
  })
}
