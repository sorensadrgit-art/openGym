// @vitest-environment happy-dom
// Each Coach request carries the device's local date (`date`), so the Coach is told the day, the
// programme week and the month the app shows, not the server's UTC date (api/coach/core/payload.js
// deviceDate). Pinned here in Zurich just after midnight, when UTC is still on the day before.
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ calls: [] }))
vi.mock('./api.js', () => ({
  api: vi.fn(async (path, opts) => {
    if (path === '/api/coach/disclosure') return {}
    mocks.calls.push({ path, body: opts?.body ? JSON.parse(opts.body) : null })
    return { job: { id: 'j' + mocks.calls.length } }
  }),
  remoteAuth: vi.fn(() => null),
}))

import { requestReview, requestPlan, refinePlan, requestDebrief, askCoach, requestAdapt } from './coach-api.js'
import { DEF, useStore } from '../store/useStore.js'

const TZ = process.env.TZ
beforeAll(() => {
  process.env.TZ = 'Europe/Zurich'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-25T23:30:00Z'))
})
afterAll(() => {
  vi.useRealTimers()
  if (TZ === undefined) delete process.env.TZ
  else process.env.TZ = TZ
})
beforeEach(() => {
  mocks.calls = []
  useStore.setState({
    S: { ...structuredClone(DEF), active: { id: 'a1', d: '2026-10-26', start: Date.now(), entries: [{ id: '0025', sets: [{ w: 60, r: 5 }] }] } },
    user: null, config: null, ready: true,
  })
})

test('every Coach request says what day it is on this device', async () => {
  await requestReview('note')
  await requestPlan({ goal: 'muscle' })
  await refinePlan('fewer days')
  await requestDebrief('w1')
  await askCoach('How many sets?')
  await requestAdapt({ entry: 0, reason: 'busy' })
  expect(mocks.calls.map(c => c.path)).toEqual(['/api/coach/review', '/api/coach/plan', '/api/coach/plan', '/api/coach/debrief', '/api/coach/ask', '/api/coach/adapt'])
  for (const c of mocks.calls) expect(c.body.date, c.path).toBe('2026-10-26')
})
