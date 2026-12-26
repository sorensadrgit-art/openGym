// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ view: null, key: 'k', left: null, webdav: vi.fn(async () => {}), unlink: vi.fn(async () => true), studio: vi.fn(async () => {}) }))
vi.mock('./webdav-run.js', () => ({ forgetWebdav: m.webdav, webdavView: () => m.view }))
vi.mock('./sister-nutrition.js', () => ({ unlink: m.unlink, loadLink: () => m.left, nutritionProfileKey: () => m.key }))
vi.mock('./studio-recordings.js', () => ({ forgetStudioRecordings: m.studio }))
import { forgetDeviceData } from './reset-device.js'
import { saveConfig, onConfigChange } from './webdav.js'

beforeEach(() => { localStorage.clear(); m.view = { url: 'x' }; m.key = 'k'; m.left = null; vi.clearAllMocks() })

it('forgets the WebDAV link, the openNutrition link and the KineLab recordings', async () => {
  expect(await forgetDeviceData()).toBe(true)
  for (const f of [m.webdav, m.unlink, m.studio]) expect(f).toHaveBeenCalledTimes(1)
})

it('leaves WebDAV settings another account made on this device', async () => {
  m.view = { url: 'x', foreign: true }
  expect(await forgetDeviceData()).toBe(true)
  expect(m.webdav).not.toHaveBeenCalled()
  expect(m.unlink).toHaveBeenCalledTimes(1)
})

it('says so when one cannot be deleted, and still deletes the others', async () => {
  m.studio.mockRejectedValueOnce(new Error('blocked'))
  expect(await forgetDeviceData()).toBe(false)
  expect(m.webdav).toHaveBeenCalledTimes(1)
  expect(m.unlink).toHaveBeenCalledTimes(1)
})

it('does not claim a link is gone while it is still there, or out of reach', async () => {
  saveConfig({ url: 'https://dav.example/gym/', user: 'me' })      // a storage that refused the delete
  expect(await forgetDeviceData()).toBe(false)
  saveConfig(null)
  m.left = { url: 'https://food.example' }
  expect(await forgetDeviceData()).toBe(false)
  m.left = null
  m.key = null
  localStorage.setItem('gym_user', '{"id":"a"}')
  expect(await forgetDeviceData()).toBe(false)
})

it('another tab hears that the WebDAV settings went, so it cannot write them back', () => {
  saveConfig({ url: 'https://dav.example/gym/', user: 'me' })
  const seen = vi.fn()
  const stop = onConfigChange(seen)
  localStorage.removeItem('gym_webdav_v1')
  window.dispatchEvent(new StorageEvent('storage', { key: 'gym_webdav_v1' }))
  expect(seen).toHaveBeenLastCalledWith(null)
  stop()
  window.dispatchEvent(new StorageEvent('storage', { key: 'gym_webdav_v1' }))
  expect(seen).toHaveBeenCalledTimes(1)
})
