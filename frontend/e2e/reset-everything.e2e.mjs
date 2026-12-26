// "Reset everything" as a guest, in a real browser: the dialog names each thing it deletes, and
// what the device kept beside the app's own state (KineLab's recordings and video, the WebDAV and
// openNutrition links) is really gone afterwards, for this profile only.
import { test, expect, click, enterAsGuest, openRoute } from './fixtures.mjs'

const VIDEOS = profile => `iv-motion:${profile}:kinelab_motion_media_v1`

const seed = page => page.evaluate(async dbs => {
  const set = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
  for (const p of ['guest', 'user:other']) {
    set(`iv-motion:${p}:kinelab_sessions_index_v1`, [{ id: 's1' }])
    set(`iv-motion:${p}:kinelab_session_data_s1`, { id: 's1' })
  }
  set('gym_webdav_v1', { url: 'https://dav.example/gym/', user: 'me', daily: false, owner: 'local' })
  set('capacitor-storage_webdav.password', 'secret')
  set('gym_sister_nutrition_v1.guest', { url: 'https://food.example', pairId: 'p1', days: { '2026-01-01': { kcal: 2000 } } })
  set('capacitor-storage_gym_sister_nutrition_token.gym_sister_nutrition_v1.guest.p1', 'token')
  for (const name of dbs) await new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('session_videos', { keyPath: 'sessionId' })
    r.onerror = () => reject(r.error)
    r.onsuccess = () => {
      const tx = r.result.transaction('session_videos', 'readwrite')
      tx.objectStore('session_videos').put({ sessionId: 's1', blob: 'video' })
      tx.oncomplete = () => { r.result.close(); resolve() }
    }
  })
}, [VIDEOS('guest'), VIDEOS('user:other')])

const videos = (page, name) => page.evaluate(n => new Promise((resolve, reject) => {
  const r = indexedDB.open(n)
  r.onerror = () => reject(r.error)
  r.onsuccess = () => {
    const g = r.result.transaction('session_videos').objectStore('session_videos').getAllKeys()
    g.onsuccess = () => { r.result.close(); resolve(g.result) }
  }
}), name)
const kept = page => page.evaluate(() => Object.keys(localStorage)
  .filter(k => /^iv-motion:|webdav|sister_nutrition/.test(k)).sort())

test('lists what it deletes, and deletes it for this profile only', async ({ page }) => {
  await enterAsGuest(page)
  await openRoute(page, '/home')
  await seed(page)
  await openRoute(page, '/settings/data')
  await click(page.locator('.lrow', { hasText: 'Reset everything' }))
  const dialog = page.getByRole('dialog')
  for (const item of ['Your plan, your own exercises, your gyms and your settings', 'Workouts and their records, dumbbell records included',
    'Body weight, measurements and health readings', 'Photos and videos', 'The WebDAV backup link and its password',
    'The openNutrition link and the days it read', 'KineLab recordings']) {
    await expect(dialog.getByRole('listitem').filter({ hasText: item })).toBeVisible()
  }
  await expect(dialog).toContainText('Backups already on your WebDAV server stay too. This cannot be undone.')

  // Backing out deletes nothing.
  const before = await kept(page)
  await click(dialog.getByRole('button', { name: 'Cancel' }))
  await expect(dialog).toHaveCount(0)
  expect(await kept(page)).toEqual(before)

  await click(page.locator('.lrow', { hasText: 'Reset everything' }))
  await click(page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }))
  await expect.poll(() => kept(page)).toEqual(['iv-motion:user:other:kinelab_session_data_s1', 'iv-motion:user:other:kinelab_sessions_index_v1'])
  await expect.poll(() => videos(page, VIDEOS('guest'))).toEqual([])
  expect(await videos(page, VIDEOS('user:other'))).toEqual(['s1'])
})

test('an open KineLab tab closes, so what it was recording is not saved after the reset', async ({ page, context }) => {
  await enterAsGuest(page)
  await openRoute(page, '/settings/data')
  const studio = await context.newPage()
  await studio.goto('/kinelab/index.html')
  await expect(studio.locator('#session-count-badge')).toHaveText('0')
  await click(page.locator('.lrow', { hasText: 'Reset everything' }))
  await click(page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }))
  await expect(studio).not.toHaveURL(/kinelab/)
  expect((await kept(page)).filter(k => !k.endsWith('kinelab_motion_settings_v2'))).toEqual([])   // the studio's settings stay
})

test('on the smallest phone the whole list and both buttons can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await enterAsGuest(page)
  await openRoute(page, '/settings/data')
  await click(page.locator('.lrow', { hasText: 'Reset everything' }))
  const dialog = page.getByRole('dialog')
  for (const el of [dialog.getByText('Reset everything?'), dialog.getByRole('button', { name: 'Delete everything' }), dialog.getByRole('button', { name: 'Cancel' })]) {
    await el.scrollIntoViewIfNeeded()
    await expect(el).toBeInViewport({ ratio: 0.9 })
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
