// @vitest-environment happy-dom
// The page's side of the opening scene: the drawing goes to a worker where one can draw, and stays
// on the page everywhere else. No WebGL here; stage.js itself is exercised by e2e/first-rep.e2e.mjs.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { open } from './scene.js'

const stage = vi.hoisted(() => ({ made: vi.fn(), view: vi.fn(), grip: vi.fn(), lift: vi.fn(), complete: vi.fn(), finish: vi.fn(), dispose: vi.fn() }))
vi.mock('./stage.js', () => ({ createStage: (...args) => { stage.made(...args); return stage } }))

let answer, workers, screen, canvas
class FakeWorker {
  constructor() {
    workers.push(this)
    this.sent = []
    queueMicrotask(() => (answer === 'error' ? this.onerror(new Event('error')) : this.onmessage({ data: answer })))
  }
  postMessage(data, transfer) { this.sent.push({ data, transfer }) }
  terminate() { this.stopped = true }
}
const hooks = () => ({ fail: vi.fn(), rest: vi.fn() })
const surface = { offscreen: true }

beforeEach(() => {
  answer = 'ready'
  workers = []
  vi.clearAllMocks()
  vi.stubGlobal('Worker', FakeWorker)
  HTMLCanvasElement.prototype.transferControlToOffscreen = vi.fn(() => surface)
  screen = document.body.appendChild(document.createElement('div'))
  screen.className = 'first-rep'
  screen.dataset.auth = 'false'
  canvas = screen.appendChild(document.createElement('canvas'))
})
afterEach(() => {
  delete HTMLCanvasElement.prototype.transferControlToOffscreen
  vi.unstubAllGlobals()
  screen.remove()
})

it('hands the canvas to the worker and passes the lift on', async () => {
  const { createScene } = await open()
  const scene = createScene(canvas, hooks())
  const [worker] = workers
  expect(worker.sent[0].data).toEqual(['start', surface, expect.objectContaining({ revealed: false, visible: true })])
  expect(worker.sent[0].transfer).toEqual([surface])
  scene.grip()
  scene.lift(0.5)
  expect(worker.sent.slice(-2).map(m => m.data)).toEqual([['grip'], ['lift', 0.5]])
  scene.dispose()
  expect(worker.stopped).toBe(true)
  const count = worker.sent.length
  scene.finish()
  expect(worker.sent).toHaveLength(count)
  expect(stage.made).not.toHaveBeenCalled()
})

it('reports what the worker says, and its crash or a lost context, as the scene would', async () => {
  const { createScene } = await open()
  const h = hooks()
  createScene(canvas, h)
  workers[0].onmessage({ data: 'rest' })
  expect(h.rest).toHaveBeenCalledOnce()
  workers[0].onmessage({ data: 'fail' })
  workers[0].onerror(new Event('error'))
  canvas.dispatchEvent(new Event('webglcontextlost'))
  expect(h.fail).toHaveBeenCalledTimes(3)
})

it('tells the worker when the sign-in panel opens beside the canvas', async () => {
  const { createScene } = await open()
  const scene = createScene(canvas, hooks())
  screen.dataset.auth = 'true'
  await vi.waitFor(() => expect(workers[0].sent.at(-1).data).toEqual(['view', expect.objectContaining({ revealed: true })]))
  scene.dispose()
})

it.each([['cannot draw', 'unable'], ['fails to load', 'error']])('draws on the page when the worker %s', async (_, reply) => {
  answer = reply
  const { createScene } = await open()
  expect(workers[0].stopped).toBe(true)
  createScene(canvas, hooks()).lift(1)
  expect(canvas.transferControlToOffscreen).not.toHaveBeenCalled()
  expect(stage.made).toHaveBeenCalledWith(canvas, expect.objectContaining({ visible: true }), expect.anything())
  expect(stage.lift).toHaveBeenCalledWith(1)
})

it('draws on the page in a browser that cannot hand a canvas over', async () => {
  delete HTMLCanvasElement.prototype.transferControlToOffscreen
  const { createScene } = await open()
  expect(workers).toHaveLength(0)
  createScene(canvas, hooks()).dispose()
  expect(stage.dispose).toHaveBeenCalledOnce()
})

it('stops a worker that turned out not to be needed', async () => {
  const { discard } = await open()
  discard()
  expect(workers[0].stopped).toBe(true)
})
