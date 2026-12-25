import { test, expect, click, workout, seedOnNextLoad } from './fixtures.mjs'

for (const reduced of [false, true]) {
  test('a device workout saves with ' + (reduced ? 'reduced motion' : 'workout haptics'), async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    await page.addInitScript(() => {
      window.workoutBuzzes = []
      Object.defineProperty(navigator, 'vibrate', {
        configurable: true,
        value(pattern) { window.workoutBuzzes.push(pattern); return true },
      })
    })
    await seedOnNextLoad(page, logged => {
      localStorage.setItem('gym_guest', '1')
      localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
      const S = {workouts: [logged],
        sound: false, vibrate: true, workoutView:'list', active: {
        id:'active', d:logged.d, start:Date.now(), name:'Test session', cur:0, workoutView:'list',
        entries:[{id:'0025',target:{mode:'reps',sets:2,reps:8},sets:[
          {w:70,r:8,done:false}, {w:60,r:8,done:false},
        ]}],
      }}
      localStorage.setItem('gym_state_v1', JSON.stringify(S))
    }, workout(1, '0025', 2))
    // WebKit reports an aborted boot fetch as an access-control error. Boot one document and
    // wait for the signed-out config, which also tells the app not to fall back to /api/me.
    const [config] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/config'),
      page.goto('/#/workout'),
    ])
    expect(config.ok()).toBe(true)
    expect(await config.json()).toMatchObject({ signed_in: false })
    await expect(page.getByText('Test session', { exact: true }).first()).toBeVisible()
    await context.setOffline(true)
    await click(page.locator('[data-tour="tick"]'))
    const saved = page.locator('.iv-set-saved')
    await expect(saved).toHaveText('Saved')
    await expect(saved.locator('svg')).toBeVisible()
    // Simulate native bar geometry plus an occupied connection banner. Restore the
    // root properties in the same browser turn so the rest of the journey is unaffected.
    const safeTop = await saved.evaluate(el => {
      const style = document.documentElement.style
      const props = ['--native-sat', '--conn']
      const prior = props.map(p => [style.getPropertyValue(p), style.getPropertyPriority(p)])
      try {
        style.setProperty(props[0], '44px')
        style.setProperty(props[1], '26px')
        return el.getBoundingClientRect().top
      } finally {
        props.forEach((p, i) => prior[i][0] ? style.setProperty(p, ...prior[i]) : style.removeProperty(p))
      }
    })
    expect(safeTop).toBeGreaterThanOrEqual(82)
    await expect(saved.locator('path')).toHaveCSS('animation-name', reduced ? 'none' : 'iv-set-check-draw')
    await expect(saved).toHaveCount(0)
    const tick = page.locator('[data-tour="tick"]').first()
    await click(tick)
    await expect(tick).toHaveAttribute('aria-checked', 'false')
    await expect(saved).toHaveCount(0)
    await click(tick)
    await expect(saved).toBeVisible()
    await expect(page.locator('.setrec').first()).toBeVisible()
    // The record banner draws the bar the set was done with, in the list view too, and stamps the
    // set; the pill hangs below it. One read, since both are gone in a moment.
    const banner = await page.locator('.training-record').evaluate(el => ({
      stamp: el.querySelector('b').textContent,
      plates: [...el.querySelectorAll('.training-record-iron .iv-sleeve i')].filter(i => i.getBoundingClientRect().height > 10).length,
      clear: document.querySelector('.iv-set-saved').getBoundingClientRect().top >= el.getBoundingClientRect().bottom,
      moving: [...el.querySelectorAll('.iv-sleeve, b')].some(x => x.getAnimations().length > 0),
    }))
    expect(banner).toEqual({ stamp: '70×8', plates: 2, clear: true, moving: !reduced })
    await click(page.locator('[data-tour="finish"]'))
    const finish = page.getByRole('button', {name:/Finish and save/})
    await expect(finish).toBeVisible()
    const hasCompletion = () => page.evaluate(() => window.workoutBuzzes.some(p => JSON.stringify(p) === '[40,60,120]'))
    expect(await hasCompletion()).toBe(false)
    await click(finish)
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('gym_state_v1')).active)).toBeNull()
    expect(await hasCompletion()).toBe(!reduced)
    const buzzes = await page.evaluate(() => window.workoutBuzzes)
    expect(buzzes.includes(30)).toBe(!reduced)
    expect(buzzes.some(p => JSON.stringify(p) === '[40,60,40,60,120]')).toBe(!reduced)
  })
}


for (const collapse of [false, true]) {
  test('Saved survives ' + (collapse ? 'collapse-completed' : 'superset') + ' navigation', async ({ page, context }) => {
    await seedOnNextLoad(page, ({ logged, collapse }) => {
      localStorage.setItem('gym_guest', '1')
      localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
      const first = { id: '0025', target: { mode: 'reps', sets: 1, reps: 8 },
        sets: [{ w: 70, r: 8, done: false }] }
      const second = { id: '0005', target: { mode: 'reps', sets: 1, reps: 8 },
        sets: [{ w: 10, r: 8, done: false }] }
      if (!collapse) { first.sg = 'pair'; second.sg = 'pair' }
      localStorage.setItem('gym_state_v1', JSON.stringify({
        workouts: [logged], workoutView: 'list', active: {
          id: 'active', d: logged.d, start: Date.now(), name: 'Navigation session', cur: 0, workoutView: 'list',
          collapseCompleted: collapse, entries: [first, second],
        },
      }))
    }, { logged: workout(1, '0025', 2), collapse })
    const [config] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/config'),
      page.goto('/#/workout'),
    ])
    expect(config.ok()).toBe(true)
    expect(await config.json()).toMatchObject({ signed_in: false })
    await expect(page.getByText('Navigation session', { exact: true }).first()).toBeVisible()
    await context.setOffline(true)
    await click(page.locator('[data-tour="tick"]'))
    const saved = page.locator('.iv-set-saved')
    await expect(saved).toHaveText('Saved')
    const active = await page.evaluate(() => JSON.parse(localStorage.getItem('gym_state_v1')).active)
    expect(active.cur).toBe(1)
    expect(active.entries[0].sets[0].done).toBe(true)
    await expect(saved).toHaveCount(0)
  })
}

// With the caption beside its field and two fields to a row, "Weight (kg)" had no width left and read a letter a line.
for (const workoutView of ['cards', 'list']) for (const weight of [72.5, 1002.5]) {
  test(`the captions of a set of ${weight} stay on their lines at every width between a phone and a foldable, ${workoutView}`, async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 900 })
    await seedOnNextLoad(page, ({ workoutView, weight }) => {
      localStorage.setItem('gym_guest', '1')
      localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
      const set = () => ({ w: weight, r: 8, done: false })
      localStorage.setItem('gym_state_v1', JSON.stringify({ lang: 'en', langAuto: false, weighIn: false, sound: false, effort: 'rir', workoutView, active: {
        id: 'active', d: '2026-11-27', start: Date.now(), name: 'Test session', cur: 0,
        entries: [{ id: '0025', target: { mode: 'reps', reps: 8, sets: 2, weight }, sets: [set(), set()] }] } }))
    }, { workoutView, weight })
    await page.goto('/#/workout')
    const captions = page.locator('.set-field>span')
    await expect(captions.first()).toHaveText('Weight (kg)')
    await page.evaluate(() => document.fonts.ready)
    for (let width = 440; width <= 540; width += 4) {
      await page.setViewportSize({ width, height: 900 })
      await expect.poll(() => captions.evaluateAll(all => all.filter(el => el.offsetWidth && el.scrollWidth <= el.clientWidth + 1).length === all.length
        && all.every(el => {
          const text = document.createRange()
          text.selectNodeContents(el)
          return new Set([...text.getClientRects()].map(r => Math.round(r.top))).size <= el.textContent.trim().split(/\s+/).length
        })), `${width}px`).toBe(true)
    }
  })
}

// The weight on the live set was sized for "92.5": "102.5" read as "102." on most phones, and at 480 px, where reps sit beside it.
for (const [name, options, weight] of [['102.5', {}, 102.5], ['102.5 with an effort column', { effort: 'rir' }, 102.5], ['102.5 per side', { side: true }, 102.5], ['a timed 102.5', { timed: true }, 102.5],
  ['102.5 and its drops in Focus', { workoutView: 'focus', drops: true }, 102.5], ['102.5 and its drops per side in Focus', { workoutView: 'focus', side: true, drops: true }, 102.5], ['1002.5', {}, 1002.5],
  ['1002.5 in the list', { workoutView: 'list', effort: 'rir' }, 1002.5], ['1002.5 per side in the list', { workoutView: 'list', effort: 'rir', side: true }, 1002.5],
  ['102.5 at the largest text', { text: 'largest' }, 102.5], ['102.5 at the largest text in the list', { text: 'largest', workoutView: 'list', effort: 'rir' }, 102.5]]) {
  test(`the live set shows the whole of ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await seedOnNextLoad(page, ({ options: { side, timed, drops, text, ...settings }, weight }) => {
      if (text) localStorage.setItem('gym_display', JSON.stringify({ text }))
      localStorage.setItem('gym_guest', '1')
      localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
      const work = () => ({ w: weight, r: 8, ...(drops && { drops: [{ w: 125.5, r: 100 }] }) })
      const set = () => ({ ...(timed ? { w: weight, sec: 120 } : work()), done: false, ...(drops && { type: 'dropset' }), ...(side && { sides: { L: work(), R: work() } }) })
      localStorage.setItem('gym_state_v1', JSON.stringify({ lang: 'en', langAuto: false, weighIn: false, sound: false, ...settings, active: {
        id: 'active', d: '2026-11-27', start: Date.now(), name: 'Test session', cur: 0,
        entries: [{ id: '0025', target: { ...(timed ? { mode: 'time', sec: 120 } : { mode: 'reps', reps: 8 }), sets: 2, weight, ...(side && { side: true }) }, sets: [set(), set()] }] } }))
    }, { options, weight })
    await page.goto('/#/workout')
    await expect(page.getByText('Test session', { exact: true }).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const numbers = page.locator(options.text ? '.setrow .num' : '[data-training-next] .num, .focus-card .num')
    await expect(numbers.and(page.locator(`[value="${weight}"]`)).first()).toBeVisible()
    for (const [width, height] of [[320, 568], [360, 760], [375, 667], [375, 812], [390, 844], [402, 874], [412, 915], [430, 932], [480, 900], [600, 960], [664, 1000], [700, 1000], [768, 1024], [1280, 800]]) {
      await page.setViewportSize({ width, height })
      await expect.poll(() => numbers.evaluateAll(all => all.filter(el => el.offsetWidth && el.scrollWidth > el.clientWidth)
        .map(el => `${innerWidth}px: ${el.value} over by ${el.scrollWidth - el.clientWidth}`))).toEqual([])
    }
  })
}
