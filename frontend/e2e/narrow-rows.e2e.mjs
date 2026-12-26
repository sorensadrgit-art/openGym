// Rows, titles and notes that ran out of their box on a phone, found by measuring some 200 screens
// (2026-12-25). Each check asks the same two things: nothing is wider than the screen, and no text
// is cut, covered or broken in the middle of a word.
import { expect, seedOnNextLoad, EX } from './fixtures.mjs'
import { test, mediaSafeOptions } from './media-safe-fixtures.mjs'

test.use({ ...mediaSafeOptions, reducedMotion: 'reduce' })

const DAY = '2026-11-10'
const at = Date.parse(DAY + 'T18:00:00')
const URL_NOTE = 'https://www.example-clinic.com/exercises/shoulder/rehabilitation-programme-week-12?page=4711'
const side = () => ({ w: 62.5, r: 10, done: true, sides: { L: { w: 62.5, r: 10, done: true }, R: { w: 57.5, r: 9, done: true } } })
const drops = { w: 352.5, r: 8, done: true, type: 'dropset', drops: [{ w: 302.5, r: 8 }, { w: 252.5, r: 10 }] }
const past = { id: 'p', d: DAY, start: at, end: at + 3_600_000, name: 'Push', prs: [], entries: [
  { id: EX.bench, target: { mode: 'reps' }, sets: [drops] }, { id: EX.row, target: { mode: 'reps', side: true }, sets: [side(), side()] },
  { id: '2197', target: { mode: 'cardio' }, sets: [{ min: 75, speed: 8.5, incline: 12, level: 10, hr: 150, done: true }] }] }

async function open(page, route, { width = 390, height = 740, text = '', ...extra } = {}) {
  await page.setViewportSize({ width, height })
  await seedOnNextLoad(page, ({ s, text }) => {
    localStorage.setItem('gym_guest', '1')
    localStorage.setItem('gym_tour_v1', JSON.stringify({ done: 1 }))
    if (text) localStorage.setItem('gym_display', JSON.stringify({ text }))
    localStorage.setItem('gym_state_v1', JSON.stringify(s))
  }, { text, s: { lang: 'en', langAuto: false, unit: 'kg', theme: 'dark', gifSize: 'off', weighIn: false, sound: false,
    seasonal: { halloween: 'off', christmas: 'off' }, modules: { nutrition: true, forge: true }, workouts: [past], ...extra } })
  await page.goto('/#' + route)
  await page.evaluate(() => document.fonts.ready)
}
/** Words of the matched elements that take two lines, and text that leaves its element or the screen. */
const faults = locator => locator.evaluateAll(els => els.flatMap(el => {
  const out = []
  const box = el.getBoundingClientRect()
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    for (const m of n.data.matchAll(/[^\s-]+/g)) {
      const r = document.createRange()
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length)
      const rects = [...r.getClientRects()].filter(b => b.width > 0)
      if (!n.data.includes('://') && new Set(rects.map(b => Math.round(b.top))).size > 1) out.push('split: ' + m[0])
      if (rects.some(b => b.right > Math.min(innerWidth, box.right) + 1 || b.left < Math.max(0, box.left) - 1)) out.push('cut: ' + m[0])
    }
  }
  return out
}))

test('the ways to count a programme\'s weeks stand side by side or below each other, never over each other', async ({ page }) => {
  await open(page, '/plan/prog/g', { programmes: { g: { id: 'g', name: 'Base', at: 1, weeks: [{}, {}], days: { 1: ['r'] } } }, routines: [{ id: 'r', name: 'Push', ex: [{ id: EX.bench, sets: 2, reps: 8 }] }] })
  const names = page.locator('.seg-words button')
  await expect(names).toHaveCount(3)
  for (const width of [320, 390, 480]) {
    await page.setViewportSize({ width, height: 740 })
    expect(await faults(names), width + ' px').toEqual([])
  }
})

test('a past workout shows both sides and every drop inside its sheet', async ({ page }) => {
  await open(page, '/history', { width: 320 })
  await page.getByText('Push', { exact: true }).first().click()
  const sheet = page.locator('.sheet')
  await expect(sheet.locator('.wd-set').first()).toBeVisible()
  expect(await sheet.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  expect(await faults(sheet.locator('.wd-set'))).toEqual([])
})

for (const [look, route, width, lang] of [['blocks', '/measurements', 390, 'en'], ['bold', '/measurements', 320, 'en'], ['glass', '/nutrition', 320, 'de'], ['blocks', '/nutrition', 390, 'en']]) {
  test(`the title of ${route} keeps its words whole (${look}, ${lang}, ${width} px)`, async ({ page }) => {
    await open(page, route, { width, look, lang })
    await expect(page.locator('html')).toHaveAttribute('data-look', look)
    await expect(page.locator('.hdr h1')).toBeVisible()
    expect(await faults(page.locator('.hdr h1'))).toEqual([])
  })
}

test('the Forge\'s section names keep their words whole', async ({ page }) => {
  await open(page, '/forge')
  const names = page.locator('.iv-forge nav button')
  await expect(names.first()).toBeVisible()
  expect(await faults(names)).toEqual([])
})

for (const view of ['cards', 'focus']) {
  test(`a note with a web address and a long gym name stay inside the workout (${view})`, async ({ page }) => {
    const gym = { id: 'g', name: 'Universitätssporthalle Kreuzberg am Südstern', eq: ['barbell', 'body weight'] }
    await open(page, '/workout', { width: 320, workoutView: view, equipProfiles: [gym, { id: 'h', name: 'Home', eq: ['dumbbell'] }], activeEquipId: 'g',
      routines: [{ id: 'r', name: 'Push', ex: [{ id: EX.bench, sets: 2, reps: 8, note: URL_NOTE }] }],
      active: { id: 'live', d: DAY, name: 'Push', start: Date.now() - 60_000, cur: 0, routineId: 'r', routineIds: ['r'],
        entries: [{ id: EX.bench, rid: 'r', target: { id: EX.bench, sets: 2, reps: 8, note: URL_NOTE }, sets: [{ w: 60, r: 8, done: false }, { w: 60, r: 8, done: false }] }] } })
    const note = page.locator(view === 'focus' ? '.focus-note' : '.exnote').filter({ hasText: 'example-clinic' }).first()
    await expect(note).toBeVisible()
    expect(await faults(note)).toEqual([])
    const name = page.locator('.whdr-gym > span')
    await expect(name).toHaveCount(1)
    // Too long for its line: it ends in an ellipsis, not in the middle of a letter.
    expect(await name.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true)
    await expect(name).toHaveCSS('text-overflow', 'ellipsis')
  })
}

test('the routine editor leaves the name a row of its own at 320 px', async ({ page }) => {
  await open(page, '/plan/r/r', { width: 320, routines: [{ id: 'r', name: 'Upper body strength', ex: [{ id: EX.bench, sets: 2, reps: 8 }] }] })
  const name = page.getByRole('textbox', { name: 'Routine name', exact: true })
  await expect(name).toBeVisible()
  expect(await name.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

/* Second pass, 2026-12-25: screens nobody had measured, and large text on ordinary phones, which no
   width query can see. */
const heavy = { ...past, entries: [{ id: EX.bench, target: { mode: 'reps' }, sets: [{ w: 402.5, r: 3, done: true }] }] }
const LARGE = 'largest'
/** The language arrives a moment after the screen: measure its words, not the English ones. */
const translated = (page, lang) => lang === 'en' ? null : expect(page.getByText('Progress', { exact: true })).toHaveCount(0)

for (const [lang, width, text] of [['en', 320, ''], ['ru', 320, ''], ['en', 360, LARGE]]) {
  test(`the muscle map's exercises keep their words whole (${lang}, ${width} px, text ${text || 'normal'})`, async ({ page }) => {
    await open(page, '/muscles', { width, lang, text, workouts: [heavy], fav: [EX.bench] })
    await page.locator('.mx-groups .chip').first().click()
    const row = page.locator('.mx-row').filter({ has: page.locator('.tag') }).first()
    await expect(row).toBeVisible()
    await translated(page, lang)
    expect(await faults(row)).toEqual([])
  })
}

for (const [lang, width, text] of [['ru', 320, ''], ['ru', 390, LARGE], ['en', 320, LARGE]]) {
  test(`the session builder's buttons stay on the screen (${lang}, ${width} px, text ${text || 'normal'})`, async ({ page }) => {
    await open(page, '/muscles', { width, lang, text })
    await page.locator('.mx-groups .chip').first().click()
    await page.locator('[data-build-session]').click()
    const buttons = page.locator('.sb-actions button')
    await expect(buttons).toHaveCount(3)
    await translated(page, lang)
    expect(await faults(buttons)).toEqual([])
    expect(await page.locator('.sheet').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  })
}

for (const [route, lang, width, what] of [['look', 'en', 390, '.seg-inline button'], ['look', 'ru', 390, '.seg-inline button'], ['themes', 'en', 320, '.sp-title'],
  ['look', 'de', 390, '.sp-back'], ['integrations', 'ru', 360, '.intg-act']]) {
  test(`settings/${route} keeps ${what} whole with the largest text (${lang}, ${width} px)`, async ({ page }) => {
    await open(page, '/settings/' + route, { width, lang, text: LARGE })
    const el = page.locator(what)
    await expect(el.first()).toBeVisible()
    await expect(page.locator('html')).toHaveClass(/text-big/)
    await translated(page, lang)
    expect(await faults(el)).toEqual([])
    if (what === '.sp-title') expect(await el.evaluate(e => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1) // no "..."
  })
}

test('every switch in Add-ons stays on the screen with the largest text in German', async ({ page }) => {
  await open(page, '/settings/modules', { width: 320, lang: 'de', text: LARGE })
  const switches = page.locator('.lrow > .sw')
  await expect(switches.first()).toBeVisible()
  await translated(page, 'de')
  expect(await switches.evaluateAll(els => els.filter(e => e.getBoundingClientRect().right > innerWidth).map(e => e.closest('.lrow').textContent))).toEqual([])
})

for (const [width, text] of [[320, ''], [390, LARGE]]) {
  test(`the whole hint of an exercise note can be read (${width} px, text ${text || 'normal'})`, async ({ page }) => {
    await open(page, '/plan/r/r', { width, text, routines: [{ id: 'r', name: 'Push', ex: [{ id: EX.bench, sets: 2, reps: 8 }] }] })
    await page.locator('.item .item-open').first().click()
    const note = page.locator('textarea.note-hint')
    await expect(note).toBeVisible()
    // A placeholder has no size of its own: the same words, typed, show what it needs.
    expect(await note.evaluate(el => { el.value = el.placeholder; return el.scrollHeight - el.clientHeight })).toBeLessThanOrEqual(0)
  })
}

test('a long name in a trainer\'s request leaves both buttons on the screen', async ({ page }) => {
  await open(page, '/home', { width: 320 })
  await expect(page.locator('#app h1').first()).toBeVisible()
  await page.evaluate(() => {
    document.querySelector('#app').innerHTML = `<div class="sect-b"><div class="lrow tr-req"><span class="lrow-i">M</span>
      <span class="lrow-m"><span class="lrow-t">Mei Lin</span><span class="lrow-s">Key numbers, Workouts, Plans &amp; routines</span></span>
      <button class="btn sm tinted">Confirm</button><button class="btn sm ghost">Not now</button></div></div>`
  })
  expect(await faults(page.locator('.tr-req'))).toEqual([])
})

// Both are as long as the server lets a title be (60 characters, api/library/config.js).
const TITLES = ['Four-day upper lower for busy weeks in a very small home gym', 'Rückenfreundliche Ganzkörpertrainingseinheiten für Schichtar']
async function community(page, { items = [], ...extra }) {
  const json = body => route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  const state = { lang: 'en', langAuto: false, ageBand: 'adult', modules: { community: true }, routines: extra.routines || [] }
  await page.route('**/api/**', json({}))
  await page.route('**/api/me', json({ user: { id: 'u_ben', name: 'Ben' } }))
  await page.route('**/api/config', json({ signed_in: true, shared: { types: ['exercise', 'tip', 'plan'], review: false, consent: { kind: 'library', v: 1, hash: 'h' } } }))
  await page.route('**/api/shared?*', json({ items, next: null }))
  await page.route('**/api/data', json({ rev: 1, state }))
  await open(page, '/community', { ...state, ...extra })
}
for (const [width, text] of [[390, ''], [320, ''], [390, 'largest']]) {
  test(`a Community title is there to its last word (${width} px, text ${text || 'normal'})`, async ({ page }) => {
    const items = TITLES.map((title, i) => ({ id: 's_' + String(i).repeat(16), type: 'tip', title, desc: '', lang: 'en', status: 'live', version: 1, rev: 1, at, createdAt: at,
      stats: { imports: 12 }, by: { id: 'u_mei', name: 'Mei Lin', avatar: null }, payload: { exId: EX.bench, exName: 'barbell bench press', text: 'Elbows in.' } }))
    await community(page, { items, width, text })
    const titles = page.locator('.com-card .tt')
    await expect(titles).toHaveText(TITLES)
    // A cut line is some 20 px; a tight line height alone can round to 1.
    const hidden = await titles.evaluateAll(els => els.map(el => Math.max(el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth)))
    expect(Math.max(...hidden)).toBeLessThanOrEqual(2)
    expect(await page.locator('.com-card .btn').evaluateAll(els => els.every(b => b.getBoundingClientRect().right <= innerWidth))).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test('Share stays on the screen beside a long name of your own', async ({ page }) => {
  await community(page, { width: 320, routines: [{ id: 'r', name: TITLES[0], ex: [{ id: EX.bench, sets: 3, reps: 8 }] }] })
  await page.getByRole('button', { name: 'Share yours' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Plans' }).click()
  const row = page.locator('.com-own-row').filter({ hasText: TITLES[0] })
  await expect(row.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
  expect(await row.getByRole('button').evaluate(b => b.getBoundingClientRect().right)).toBeLessThanOrEqual(320)
  expect(await row.locator('.tt').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2)
})
