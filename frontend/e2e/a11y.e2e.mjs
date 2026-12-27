// Accessibility (EP16): WCAG 2.1 A/AA on the main screens, live workout controls, food forms,
// settings. All identities and entries below are synthetic local fixtures.
// Serious/critical violations fail; licensed catalogue media never reaches these pages.
import AxeBuilder from '@axe-core/playwright'
import { expect, click, enterAsGuest, openRoute, seedOnNextLoad, workout, EX } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, colorScheme: 'dark', reducedMotion: 'reduce' })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 })))
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    Object.assign(s, { lang: 'en', langAuto: false, theme: 'dark', gifSize: 'off',
      seasonal: { halloween: 'off', christmas: 'off' } })
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  })
})

async function expectAccessible(page) {
  // Readiness is tied to fonts and rendering, not a sleep that can expire during a lazy load.
  // Each caller first waits for the actual screen/form it intends to scan.
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  await page.waitForFunction(() => document.getAnimations().every(a =>
    a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

const SCREENS = [
  ['/home', '.iv-home h1'],
  ['/plan', '.iv-plan h1'],
  ['/stats', '.iv-stats h1'],
  ['/library', '.iv-library h1'],
  ['/addons', '.addon-anatomy'],
  ['/settings', '.sp-root-title'],
  ['/settings/units', '.sp-title'],
  ['/settings/look', '.sp-title'],
]

for (const [route, ready] of SCREENS) {
  test(`axe: no serious or critical violations on ${route}`, async ({ page }) => {
    await enterAsGuest(page, [workout(1, EX.squat, 6), workout(2, EX.bench, 6)])
    await openRoute(page, route)
    if (route !== '/addons') await expect(page.locator(ready).first()).toBeVisible()
    if (route === '/home') {
      const checkIn = page.getByRole('button', { name: 'At the gym Check in', exact: true })
      await expect(checkIn).toBeVisible()
      await expect(checkIn).not.toHaveAttribute('aria-labelledby')
    }
    if (route === '/addons') {
      const show = page.getByRole('button', { name: 'Show in 3D' })
      await expect(show).toBeVisible()
      await click(show)
      await expect(page.getByRole('button', { name: 'Close 3D' })).toBeVisible()
    }
    await expectAccessible(page)
  })
}

test('the 3D map and its muscle list work by keyboard, and the tab bar never covers the focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enterAsGuest(page, [workout(1, EX.squat, 6), workout(2, EX.bench, 6)])
  await openRoute(page, '/addons')
  await page.getByRole('button', { name: 'Show in 3D' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Close 3D' })).toBeFocused()
  const muscles = page.locator('.addon-muscles button')
  const count = await muscles.count()
  await muscles.first().focus()
  for (let i = 0; i < count; i++) {
    await expect(muscles.nth(i)).toBeFocused()
    await expect.poll(() => muscles.nth(i).evaluate(el =>
      el.getBoundingClientRect().bottom - document.querySelector('#tabbar').getBoundingClientRect().top), { message: `muscle ${i + 1} above the tab bar` }).toBeLessThanOrEqual(1)
    if (i < count - 1) await page.keyboard.press('Tab')
  }
  await page.keyboard.press('Space')
  await expect(muscles.last()).toHaveAttribute('aria-pressed', 'true')
})

test('the rest timer above the tab bar never covers the focus either', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await enterAsGuest(page)
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    Object.assign(s, { restSec: 90, workoutView: 'cards', weighIn: false })
    s.active = { id: 'qa', d: '2026-11-27', start: Date.now(), name: 'QA', cur: 0, entries: [
      { id: '0025', target: { mode: 'reps', sets: 2, reps: 8, rest: 90 }, sets: [{ w: 60, r: 8, done: false }, { w: 60, r: 8, done: false }] }] }
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  })
  await page.reload()
  await openRoute(page, '/workout')
  await click(page.locator('[data-tour="tick"]'))
  await expect(page.locator('#timer')).toBeVisible()
  // Not openRoute: its skipTour presses the first "Skip" on the page, and here that ends the rest.
  await page.evaluate(() => { location.hash = '#/settings' })
  await expect(page.locator('.sp-root-title')).toBeVisible()
  await expect(page.locator('#timer')).toBeVisible()
  const rows = page.locator('#app .page:not(.under) button:visible')
  await rows.first().focus()
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    await expect.poll(() => page.evaluate(() => {
      const el = document.activeElement
      if (!el.closest('#app')) return 0
      return el.getBoundingClientRect().bottom - document.querySelector('#timer').getBoundingClientRect().top
    }), { message: `stop ${i + 1} above the rest timer: ` + await page.evaluate(() =>
      `${document.activeElement.textContent.trim().slice(0, 40)}, scrolled ${scrollY} of ${document.documentElement.scrollHeight - innerHeight}`) }).toBeLessThanOrEqual(1)
  }
})

test('large text does not make Add-ons scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('gym_display', JSON.stringify({ text: 'largest' })))
  await enterAsGuest(page, [workout(1, EX.squat, 6), workout(2, EX.bench, 6)])
  await openRoute(page, '/addons')
  await expect(page.locator('.addon-chart-fallback')).toBeAttached()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

test('large text keeps the Plan switch and the workout name whole', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('gym_display', JSON.stringify({ text: 'largest' })))
  await enterAsGuest(page)
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    Object.assign(s, { lang: 'pl', langAuto: false, weighIn: false, active: { id: 'qa', d: '2026-11-27', start: Date.now(), name: 'Upper body strength', cur: 0, entries: [
      { id: '0025', target: { mode: 'reps', sets: 1, reps: 8 }, sets: [{ w: 60, r: 8, done: false }] }] } })
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  })
  await page.reload()
  await openRoute(page, '/plan')
  const word = page.locator('.plan-views button').first()
  await expect(word).toContainText('Harmonogram')
  await expect.poll(() => word.evaluate(el => {
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()
    const range = document.createRange()
    range.setStart(text, 0); range.setEnd(text, 'Harmonogram'.length)
    return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size
  }), { message: 'lines the first word takes' }).toBe(1)
  await openRoute(page, '/workout')
  const name = page.locator('.whdr-name')
  await expect(name).toHaveText('Upper body strength')
  await expect.poll(() => name.evaluate(el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const text = range.getBoundingClientRect(), box = el.getBoundingClientRect()
    return Math.max(text.right - box.right, box.left - text.left, text.bottom - box.bottom - 8)
  }), { message: 'how far the name runs past its box' }).toBeLessThanOrEqual(1)
})

// At the default text size on an ordinary phone, "Todo" (All) showed as "Tod / o".
for (const [lang, route, parts] of [['es', '/stats', '.seg-range button, .iv-stats-weeks strong'], ['pl', '/stats', '.seg-range button'],
  ['de', '/stats', '.seg-range button, .iv-consistency .l'], ['en', '/library', '.iv-lib-row .tt, .iv-lib-select'], ['fr', '/library', '.iv-lib-row .tt, .iv-lib-select']]) {
  test(`no word is split on ${route} in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await enterAsGuest(page, [workout(1, EX.squat, 6), workout(2, EX.bench, 6)])
    await seedOnNextLoad(page, lang => {
      const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
      localStorage.setItem('gym_state_v1', JSON.stringify(Object.assign(s, { lang, langAuto: false, bodyweight: [{ d: '2026-01-02', w: 82 }, { d: '2026-01-20', w: 80.5 }] })))
    }, lang)
    await page.reload()
    await openRoute(page, route)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    if (lang !== 'en') await expect(page.locator('#tabbar [data-tour^="tab-"]>span:last-child').nth(3)).not.toHaveText('Progress')
    for (const part of parts.split(', ')) await expect(page.locator(part).first()).toBeAttached()
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(() => page.evaluate(parts => [...document.querySelectorAll(parts)].flatMap(el => {
      const split = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let node; (node = walk.nextNode());) for (const m of node.data.matchAll(/[\p{L}\p{M}]{2,}/gu)) {
        const range = document.createRange()
        range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length)
        if (new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1) split.push(m[0])
      }
      return split
    }), parts)).toEqual([])
    for (const width of [390, 375, 320]) {
      await page.setViewportSize({ width, height: 844 })
      if (route === '/stats') {
        // The chosen period is the last one, so a row that scrolls or clips would hide it.
        expect(await page.locator('.seg-range').evaluateAll(all => all.flatMap(seg => {
          const box = seg.getBoundingClientRect()
          return [...seg.querySelectorAll('button')].filter(b => b.offsetWidth).filter(b => {
            const r = b.getBoundingClientRect()
            return r.left < box.left - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1
          }).map(b => b.textContent)
        })), `periods outside their switch at ${width}px`).toEqual([])
      } else {
        const row = page.locator('.iv-lib-row').first(), select = row.locator('.iv-lib-select')
        const height = () => row.evaluate(el => el.offsetHeight)
        const before = await height()
        await select.click()
        await expect(select).toHaveAttribute('aria-pressed', 'true')
        expect(await height(), `row height once selected at ${width}px`).toBe(before)
        await select.click()
        await expect(select).toHaveAttribute('aria-pressed', 'false')
      }
    }
  })
}

// Labels that were cut with an ellipsis, or split inside a word, with room to spare.
for (const [lang, width, route, part] of [['da', 390, '/learn', '.iv-learn-jump .btn'], ['es', 390, '/settings/voice', '.sp-back span'], ['de', 390, '/settings/plan', '.lrow-v'],
  ['en', 390, '/tools', '.tools-chips .chip'], ['cs', 320, '/history', '.hdr h1'], ['hu', 320, '/history', '.hdr h1'], ['de', 320, '/settings/units', '.lrow-v'], ['es', 320, '/settings/plan', '.lrow-v'],
  ['es', 320, '/stats', '.iv-stats-weeks strong'], ['en', 320, '/measurements', '.hdr h1'], ['de', 320, '/home', '.card-head-title'], ['fr', 320, '/home', '.iv-tile-text'], ['ar', 320, '/home', '.week'], ['pl', 320, '/plan', '.plan-views button'],
  ['ru', 320, '/settings/workout', '.seg button'], ['fr', 320, '/tools', '.seg button'], ['cs', 320, '/tools', '.stp-l'], ['de', 320, '/addons', '.addon-muscles button'], ['ru', 320, '/structural-balance', '.seg button']]) {
  test(`labels on ${route} are whole at ${width}px in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await enterAsGuest(page, [workout(1, EX.squat, 6), workout(2, EX.bench, 6)])
    await seedOnNextLoad(page, lang => {
      const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
      localStorage.setItem('gym_state_v1', JSON.stringify(Object.assign(s, { lang, langAuto: false })))
    }, lang)
    await page.reload()
    await openRoute(page, route)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    if (lang !== 'en') await expect(page.locator('#tabbar [data-tour^="tab-"]>span:last-child').nth(3)).not.toHaveText('Progress')
    await expect(page.locator(part).first()).toBeAttached()
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(() => page.evaluate(part => [...document.querySelectorAll(part)].flatMap(el => {
      const bad = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let node; (node = walk.nextNode());) {
        const holder = node.parentElement
        if (holder.scrollWidth > holder.clientWidth + 1 && getComputedStyle(holder).overflowX !== 'visible') bad.push('cut: ' + node.data)
        for (const m of node.data.matchAll(/[\p{L}\p{M}]{2,}/gu)) {
          const range = document.createRange()
          range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length)
          if (new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1) bad.push('split: ' + m[0])
          const box = el.getBoundingClientRect(), word = range.getBoundingClientRect()
          if (word.width && (word.left < box.left - 1 || word.right > box.right + 1)) bad.push('outside: ' + m[0])
        }
      }
      return bad
    }), part)).toEqual([])
    // Where a value wraps, the arrow stays in the middle of the row's edge.
    expect(await page.locator('.lrow:has(> .lrow-v) > .lrow-c').evaluateAll(all => all.filter(c => c.offsetWidth || c.getBoundingClientRect().width).filter(c => {
      const row = c.parentElement.getBoundingClientRect(), arrow = c.getBoundingClientRect()
      return Math.abs((arrow.top + arrow.bottom) / 2 - (row.top + row.bottom) / 2) > 3
    }).length), 'arrows out of place').toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}

// Three steppers abreast left the first number room for "72." of 72.5, and cut a heavier load at 390px too.
for (const width of [320, 375, 390]) {
  test(`a stepper shows the whole of 102.5 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await enterAsGuest(page, [workout(1, EX.squat, 6)])
    await openRoute(page, '/tools')
    const numbers = page.locator('.cfgrow .stp .num')
    await expect(numbers.first()).toBeVisible()
    expect(await numbers.count()).toBeGreaterThan(5)
    expect(await numbers.evaluateAll(all => all.map(el => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '102.5')
      return el.scrollWidth - el.clientWidth
    }).filter(over => over > 0))).toEqual([])
  })
}

test('the exercise settings show the whole of a 102.5 kg target at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await enterAsGuest(page, [workout(1, EX.squat, 6)])
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    localStorage.setItem('gym_state_v1', JSON.stringify(Object.assign(s, { routines: [{ id: 'push', name: 'Push', ex: [{ id: '0043', sets: 3, reps: 8, weight: 102.5 }] }] })))
  })
  await page.reload()
  await openRoute(page, '/plan/r/push')
  await page.getByText(/barbell full squat/i).first().click()
  const weight = page.locator('.sheet .cfgrow .stp .num').nth(2)
  await expect(weight).toHaveValue('102.5')
  expect(await weight.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

for (const [width, text] of [[320, 'default'], [320, 'largest'], [375, 'largest'], [412, 'largest']]) test(`a warm-up at the empty bar shows its whole word at ${width}px in it, text ${text}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 760 })
  await enterAsGuest(page, [workout(1, EX.squat, 6)])
  await seedOnNextLoad(page, text => {
    localStorage.setItem('gym_display', JSON.stringify({ text }))
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    localStorage.setItem('gym_state_v1', JSON.stringify(Object.assign(s, { lang: 'it', routines: [{ id: 'push', name: 'Push', ex: [
      { id: '0043', sets: 3, reps: 8, weight: 100, warmup: 'own', warmupRows: [{ wb: true, r: 10 }, { wp: 95, r: 12 }] }] }] })))
  }, text)
  await page.reload()
  await openRoute(page, '/plan/r/push')
  await page.locator('#app').getByText(/squat/i).first().click()
  const word = page.locator('.warmup-row .stp-word').first()
  await expect(word).toHaveText('Bilanciere')
  await page.evaluate(() => document.fonts.ready)
  expect(await word.evaluate(el => {
    const text = document.createRange()
    text.selectNodeContents(el)
    const { left, right } = text.getBoundingClientRect()
    const [less, more] = [...el.closest('.stp').querySelectorAll('button')].map(b => b.getBoundingClientRect())
    return left >= less.right && right <= more.left
  })).toBe(true)
  expect(await page.locator('.warmup-row .num').evaluateAll(all => all.filter(el => el.scrollWidth > el.clientWidth).map(el => el.value))).toEqual([])
})

// A switch whose thumb is hidden on the narrowest phones paints the choice itself: it was white on white here.
for (const theme of ['light', 'dark']) {
  test(`the chosen view of the Muscles card reads at 320px, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 })
    await enterAsGuest(page, [workout(1, EX.squat, 6), workout(2, EX.bench, 6)])
    await seedOnNextLoad(page, theme => {
      const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
      localStorage.setItem('gym_state_v1', JSON.stringify(Object.assign(s, { theme })))
    }, theme)
    await page.reload()
    await openRoute(page, '/stats')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(page.locator('.muscles-card .seg button.on')).toHaveCount(2)
    // Measured here: axe cannot tell the background of a button that has a ::before over it.
    expect(await page.locator('.muscles-card .seg button.on').evaluateAll(all => all.map(el => {
      const light = css => {
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        canvas.fillStyle = css
        canvas.fillRect(0, 0, 1, 1)
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
        return .2126 * r + .7152 * g + .0722 * b
      }
      const { color, backgroundColor } = getComputedStyle(el), [a, b] = [light(color), light(backgroundColor)].sort((x, y) => y - x)
      return { name: el.textContent, ratio: Math.round((a + .05) / (b + .05) * 10) / 10 }
    }).filter(({ ratio }) => ratio < 4.5))).toEqual([])
  })
}

// Beside the buttons the workout's name had 60px on the narrowest phones: "Test se…".
test('the open workout shows its whole name at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await seedOnNextLoad(page, () => {
    localStorage.setItem('gym_guest', '1')
    localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
    localStorage.setItem('gym_state_v1', JSON.stringify({ lang: 'en', langAuto: false, weighIn: false, active: { id: 'qa', d: '2026-11-27', start: Date.now(), name: 'Upper body strength', cur: 0,
      entries: [{ id: '0025', target: { mode: 'reps', sets: 1, reps: 8 }, sets: [{ w: 60, r: 8, done: false }] }] } }))
  })
  await page.goto('/#/workout')
  const name = page.locator('.whdr-name')
  await expect(name).toHaveText('Upper body strength')
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => name.evaluate(el => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight].filter(over => over > 1))).toEqual([])
  await expect(page.locator('.whdr-finish')).toBeInViewport()
})

// Settings' previews are clamped: the lines past the clamp must not be painted over the next card.
test('a long preview on Settings stays inside its row', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await enterAsGuest(page, [workout(1, EX.squat, 6)])
  await openRoute(page, '/settings')
  const value = page.locator('.sp-root-row .lrow-v').first()
  await expect(value).toBeVisible()
  expect(await value.evaluate(el => {
    el.textContent = 'A gym with a very long name '.repeat(6)
    return el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY
  })).toBe('hidden')
})

test('axe: signed-out sign-in and profile creation form', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Continue without account', exact: true })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Create new profile', exact: true }).click()
  await page.getByRole('button', { name: '18 or older', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Create your profile', exact: true })).toBeVisible()
  await expectAccessible(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('axe: translated exercise-name settings explain the disabled preference', async ({ page }) => {
  await enterAsGuest(page)
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    Object.assign(s, { lang: 'fr', langAuto: false, enOnly: { fr: true }, enParens: { fr: true } })
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  })
  await page.reload()
  await openRoute(page, '/settings/units')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  const parentheses = page.getByRole('switch', { name: "Noms d'exercices en anglais", exact: true })
  const englishOnly = page.getByRole('switch', { name: 'Uniquement les noms anglais', exact: true })
  await expect(parentheses).toBeDisabled()
  await expect(parentheses).toBeChecked()
  await expect(parentheses).toHaveAccessibleDescription('Désactive Noms anglais uniquement pour modifier ce réglage.')
  await expectAccessible(page)
  await englishOnly.click()
  await expect(parentheses).toBeEnabled()
  await expect(parentheses).toBeChecked()
  await expectAccessible(page)
})

test('axe: active workout controls and workout options dialog', async ({ page }) => {
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    localStorage.setItem('gym_guest', '1')
    s.workoutView = 'cards'
    s.active = {
      id: 'a11y-workout', name: 'QA strength', d: new Intl.DateTimeFormat('sv-SE').format(new Date()),
      start: Date.now(), cur: 0, workoutView: 'cards',
      entries: [{ id: '0043', target: { mode: 'reps', sets: 2, reps: 8 },
        sets: [{ w: 60, r: 8, done: false }, { w: 60, r: 8, done: false }] }],
    }
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  })
  await page.goto('/#/workout')
  await expect(page.locator('.whdr-name')).toHaveText('QA strength')
  await expect(page.locator('[data-tour="tick"]')).toHaveCount(2)
  await expectAccessible(page)
  const options = page.getByRole('button', { name: 'Workout options', exact: true })
  await options.focus()
  // Enter/Space intentionally log sets in the workout's USB-button mode. Exercise real
  // keyboard navigation so the focused control owns Enter, as it does for a Tab user.
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(options).toBeFocused()
  await options.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: /^Workout settings\b/ })).toBeVisible()
  await expectAccessible(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(options).toBeFocused()
  await expect(page.locator('[data-tour="tick"]').first()).not.toBeChecked()
})

test('axe: mixed nutrition diary and food-edit form', async ({ page }) => {
  await seedOnNextLoad(page, () => {
    const s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}')
    localStorage.setItem('gym_guest', '1')
    const day = new Intl.DateTimeFormat('sv-SE').format(new Date())
    s.modules = { ...s.modules, nutrition: true }
    s.nutritionEntries = [{ id: 'f0f496b4-27a5-4338-a91a-bfd83f030001', schemaVersion: 1,
      day, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, meal: 'breakfast',
      label: 'QA oats', amountG: 100, energyKcal: 380, proteinG: 13, carbohydrateG: 61, fatG: 7 }]
    s.foodLog = { 'legacy-lentils': { d: day, meal: 'lunch', name: 'QA lentils', amount: 100,
      basis: 'g', per100: { kcal: 120, proteinG: 9, carbohydrateG: null, fatG: 1 },
      src: { kind: 'manual' }, _ts: Date.now() } }
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  })
  await page.goto('/#/nutrition')
  const oats = page.locator('[data-entry-kind="canonical"]')
  await expect(oats.locator('.nutrition-entry strong')).toHaveText('QA oats')
  await expect(page.locator('[data-entry-kind="legacy"] .nutrition-entry strong')).toHaveText('QA lentils')
  const totals = page.locator('.nutrition-summary')
  await expect(totals.getByRole('group', { name: 'Energy (kcal): 500', exact: true })).toBeVisible()
  await expect(totals.getByRole('group', { name: 'Protein (g): 22', exact: true })).toBeVisible()
  await expect(totals.getByRole('group', { name: 'Carbohydrate (g): 61', exact: true })).toContainText('1 entry unknown')
  await expectAccessible(page)
  await oats.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Edit food', exact: true })).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Food name', exact: true })).toHaveValue('QA oats')
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog).toHaveCount(0)
})
