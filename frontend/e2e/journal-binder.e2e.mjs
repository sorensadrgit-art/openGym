// The journal's binder (views/Journal.jsx): a month to a page, turned from the tabs or from under the
// notes, with every match on one page while a folder or a filter is on. In the four looks, both ways
// round, on small short screens.
import AxeBuilder from '@axe-core/playwright'
import { expect, enterAsGuest, openRoute, seedOnNextLoad } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, colorScheme: 'dark', reducedMotion: 'reduce' })

const months = Array.from({ length: 14 }, (_, i) => `${2026 - Math.floor(i / 12)}-${String(12 - i % 12).padStart(2, '0')}`)
const workouts = months.map((m, i) => ({
  id: 'w' + i, d: m + '-10', start: Date.parse(m + '-10T10:00:00Z'), end: Date.parse(m + '-10T11:00:00Z'), name: 'Push', note: 'Slept badly',
  entries: [{ id: '0025', note: 'Bar path felt right', sets: [{ w: 60, r: 8, done: true, note: 'shoulder pinch' }] }],
}))

for (const { look, theme, lang = 'en', size } of [
  { look: 'glass', theme: 'dark' }, { look: 'glass', theme: 'light', size: [390, 664] },
  { look: 'blocks', theme: 'dark', size: [320, 568] }, { look: 'blocks', theme: 'light' },
  { look: 'bold', theme: 'dark' }, { look: 'refined', theme: 'light', lang: 'ar', size: [390, 664] },
]) {
  test(`the journal is a binder with a month to a page (${look}, ${theme}, ${lang}${size ? ', ' + size.join('x') : ''})`, async ({ page }) => {
    if (size) await page.setViewportSize({ width: size[0], height: size[1] })
    await page.addInitScript(() => localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 })))
    await enterAsGuest(page, [])
    await seedOnNextLoad(page, extra => {
      const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
      localStorage.setItem('gym_state_v1', JSON.stringify(Object.assign(s, extra)))
    }, {
      look, theme, lang, langAuto: false, workouts: [...workouts].reverse(), exNotes: { '0025': 'Elbows in' },
      journalFolders: { f: { name: 'Shoulder', filter: { q: 'shoulder' }, _ts: 1 } },
    })
    await page.reload()
    await openRoute(page, '/journal')
    await expect(page.locator('html')).toHaveAttribute('data-look', look)
    const strip = page.locator('.jn-tabs'), open = strip.locator('[aria-current=page]')
    const audit = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      const small = await page.locator('.jn-folders button, .jn-binder button').evaluateAll(els => els.map(el => el.getBoundingClientRect()).filter(r => Math.min(r.width, r.height) < 44).length)
      expect(small, 'targets under 44 px').toBe(0)
      const { violations } = await new AxeBuilder({ page }).include('.journal').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ') + ' ' + n.failureSummary).join(' | ')}`)).toEqual([])
    }

    await expect(strip.locator('button')).toHaveCount(15)
    await expect(open).toHaveAttribute('data-page', '2026-12')
    await expect(page.locator('.jn-row')).toHaveCount(3)
    await audit()

    // From under the notes, by keyboard: the next month, read from its heading, which is in sight.
    const ring = el => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 ? s.outlineColor : 'none' }
    const older = page.locator('.jn-turn [data-turn=older]')
    await older.focus()
    await page.keyboard.press('Enter')
    await expect(open).toHaveAttribute('data-page', '2026-11')
    const head = page.locator('.jn-page h2')
    await expect(head).toBeFocused()
    expect(await head.evaluate(ring), 'the heading shows the focus').not.toBe('none')
    const seen = await head.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) })
    expect(seen, 'the heading is not under a bar').toBe(true)

    // From the strip: a far month and the page of undated notes, each brought into the strip's view.
    for (const key of ['2025-12', 'always']) {
      await strip.locator(`[data-page="${key}"]`).click()
      await expect(open).toHaveAttribute('data-page', key)
      const inside = await open.evaluate(el => { const a = el.parentElement.getBoundingClientRect(), b = el.getBoundingClientRect(); return b.left >= a.left - 1 && b.right <= a.right + 1 })
      expect(inside, key).toBe(true)
    }
    await expect(page.locator('.jn-row')).toHaveCount(1)
    await expect(page.locator('.jn-turn button')).toHaveCount(1)

    // On a filled tab the ring is the colour of the tab's words, so it reads on any accent.
    for (const tab of [open, page.locator('.jn-folders .chip.on')]) {
      await tab.focus()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Shift+Tab')
      await expect(tab).toBeFocused()
      expect(await tab.evaluate(ring)).toBe(await tab.evaluate(el => getComputedStyle(el).color))
    }

    // A folder: all its matches together, no page to turn, and the binder opens where it was after.
    await page.locator('.jn-folders .chip', { hasText: 'Shoulder' }).click()
    await expect(strip).toHaveCount(0)
    await expect(page.locator('.jn-row')).toHaveCount(14)
    await audit()
    await page.locator('.jn-folders .chip').first().click()
    await expect(open).toHaveAttribute('data-page', 'always')
  })
}
