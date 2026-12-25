// What the keyboard is on can disappear: a removed set, an Undo, a dismissed line. The focus used to
// fall to the page, and in a workout the next Enter then ticked a set nobody had done.
import AxeBuilder from '@axe-core/playwright'
import { expect, seedOnNextLoad, workout, EX } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, reducedMotion: 'reduce' })

async function open(page, route, { look = 'glass', workoutView = 'list', ...extra } = {}) {
  await seedOnNextLoad(page, ({ logged, ex, look, workoutView, extra }) => {
    localStorage.setItem('gym_guest', '1')
    localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
    const target = { id: ex, sets: 3, reps: 8 }
    localStorage.setItem('gym_state_v1', JSON.stringify({ lang: 'en', langAuto: false, theme: 'light', look, gifSize: 'off', effort: 'rir', workoutView, weighIn: false,
      seasonal: { halloween: 'off', christmas: 'off' }, workouts: [logged], routines: [{ id: 'r', name: 'Legs', ex: [target] }],
      active: { id: 'live', d: logged.d, name: 'Legs', start: Date.now() - 120_000, cur: 0, routineId: 'r', routineIds: ['r'],
        entries: [{ id: ex, rid: 'r', target, sets: [2, 3, 4].map(rir => ({ w: 100, r: 8, done: false, rir })) }] }, ...extra }))
  }, { logged: workout(1, EX.squat, 3), ex: EX.squat, look, workoutView, extra })
  await page.goto('/#' + route)
}
const doneSets = page => page.evaluate(() => JSON.parse(localStorage.getItem('gym_state_v1')).active.entries.flatMap(e => e.sets).filter(s => s.done).length)
const focused = page => page.evaluate(() => document.activeElement !== document.body)

// The workout listened for Tab only after its first paint: a quick Tab was missed, and Enter ticked.
test('a Tab as soon as the workout is there counts', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, watch) => {
      if (!document.querySelector('.wl-unit button.n')) return
      watch.disconnect()
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    }).observe(document, { childList: true, subtree: true })
  })
  await open(page, '/workout')
  const menu = page.getByRole('button', { name: /^Set 3/ }).first()
  await menu.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(600) // the store saves a moment after a change
  expect(await doneSets(page)).toBe(0)
})

for (const view of ['list', 'cards']) {
  test(`removing a set by keyboard keeps a place, and Enter there logs nothing (${view})`, async ({ page }) => {
    await open(page, '/workout', { workoutView: view })
    const menu = page.getByRole('button', { name: /^Set 3/ }).first()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Tab')
    await menu.focus()
    await page.keyboard.press('Enter')
    const remove = page.getByRole('dialog').getByRole('button', { name: 'Remove this set' })
    await expect(remove).toBeVisible() // the menu, not a ticked set
    await remove.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => focused(page)).toBe(true)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await page.waitForTimeout(600) // the store saves a moment after a change
    expect(await doneSets(page)).toBe(0)
    const undo = page.locator('.toast-act')
    await undo.focus()
    await page.waitForTimeout(5500)
    await expect(undo).toBeVisible() // it does not run out while the keyboard is on it
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /^Set 3/ }).first()).toBeVisible()
    await expect.poll(() => focused(page)).toBe(true)
  })
}

for (const look of ['glass', 'refined', 'bold', 'blocks']) {
  test(`the workout's own colours can be read in the light theme (${look})`, async ({ page }) => {
    await open(page, '/workout', { look })
    await expect(page.locator('.effcell-stp').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const scan = await new AxeBuilder({ page }).include('.effcell-stp').withRules(['color-contrast']).analyze()
    expect(scan.violations.flatMap(v => v.nodes.map(n => n.failureSummary))).toEqual([])
    // Glass draws over a picture axe cannot measure: the ink itself is the check there.
    expect(await page.locator('.effcell-stp .val').first().evaluate(el => getComputedStyle(el).color)).toBe(await page.evaluate(() => getComputedStyle(document.body).color))
  })
}
