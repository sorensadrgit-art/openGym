// The map of the gym on Explore (views/GymFloor.jsx): it draws the active profile's areas, marks the
// ones today's workout uses in words, filters the list, and fits a small, short screen.
import AxeBuilder from '@axe-core/playwright'
import { expect, enterAsGuest, openRoute, seedOnNextLoad } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, colorScheme: 'dark', reducedMotion: 'reduce' })

for (const { look, theme, lang = 'en', size } of [
  { look: 'glass', theme: 'dark' }, { look: 'glass', theme: 'light', size: [390, 664] },
  { look: 'blocks', theme: 'dark', size: [320, 568] }, { look: 'blocks', theme: 'light' },
  { look: 'bold', theme: 'dark' }, { look: 'refined', theme: 'light', lang: 'ar', size: [390, 664] },
]) {
  test(`the gym map filters by area and marks today (${look}, ${theme}, ${lang}${size ? ', ' + size.join('x') : ''})`, async ({ page }) => {
    if (size) await page.setViewportSize({ width: size[0], height: size[1] })
    await page.addInitScript(() => localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 })))
    await enterAsGuest(page, [])
    await seedOnNextLoad(page, extra => {
      const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
      const every = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, ['push']]))
      localStorage.setItem('gym_state_v1', JSON.stringify(Object.assign(s, extra, { week: every })))
    }, {
      look, theme, lang, langAuto: false, equipFilterOn: true, activeEquipId: 'garage',
      routines: [{ id: 'push', name: 'Push', ex: [{ id: '0043', sets: 3, reps: 8 }] }],
      equipProfiles: [{ id: 'garage', name: 'Garage', accV: 4, equipment: ['barbell', 'dumbbell', 'cable', 'bench', 'band'] }],
    })
    await page.reload()
    await openRoute(page, '/library')
    await expect(page.locator('html')).toHaveAttribute('data-look', look)
    const map = page.locator('.iv-floor')
    const areas = () => map.locator('button').evaluateAll(els => els.map(el => el.dataset.area))
    await expect(map).toBeVisible()
    expect(await areas()).toEqual(['racks', 'weights', 'cables', 'floor'])
    await expect(map.locator('.iv-floor-today')).toHaveCount(1)
    await expect(map.locator('[data-area=racks] .iv-floor-today')).toHaveText(lang === 'en' ? 'Today' : /\S/)

    const cables = map.locator('[data-area=cables]')
    await cables.click()
    await expect(cables).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.list[data-area=cables] .iv-lib-row').first()).toBeVisible()
    // Nothing is cut off, every area is a comfortable target, and the badge never covers the name.
    for (const b of await map.locator('button').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect(), name = el.querySelector('strong').getBoundingClientRect(), badge = el.querySelector('.iv-floor-today')?.getBoundingClientRect()
      return { id: el.dataset.area, w: r.width, h: r.height, cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1, over: !!badge && badge.bottom > name.top }
    }))) {
      expect(b, b.id).toMatchObject({ cut: false, over: false })
      expect(Math.min(b.w, b.h), b.id).toBeGreaterThanOrEqual(80)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    const { violations } = await new AxeBuilder({ page }).include('.iv-library').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ') + ' ' + n.failureSummary).join(' | ')}`)).toEqual([])

    await cables.click()
    await expect(map.locator('[aria-pressed=true]')).toHaveCount(0)
    if (lang !== 'en') return
    await page.getByRole('button', { name: 'Show all equipment', exact: true }).click()
    await expect(map.locator('button')).toHaveCount(6)
  })
}
