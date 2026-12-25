// The page's side of the opening scene: it watches the canvas and passes on the visitor's lift.
// The drawing (stage.js) runs in a worker where the browser can do that, else right here.
import './stage.css'

const calls = ['view', 'grip', 'lift', 'fly', 'complete', 'finish', 'dispose']

function look(canvas, inView) {
  return {
    width: canvas.clientWidth, height: canvas.clientHeight, dpr: devicePixelRatio,
    visible: inView && !document.hidden,
    revealed: !!canvas.closest('[data-auth=true]'),
    rtl: document.documentElement.dir === 'rtl',
    innerWidth, innerHeight
  }
}

// `start(view, fail)` puts the drawing side up and returns it.
function createWatched(canvas, { fail }, start) {
  let inView = true, stage
  const update = () => stage?.view(look(canvas, inView))
  const resize = new ResizeObserver(update)
  const visibility = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; update() })
  const reveal = new MutationObserver(update)
  const lost = () => fail()
  function dispose() {
    visibility.disconnect()
    resize.disconnect()
    reveal.disconnect()
    document.removeEventListener('visibilitychange', update)
    canvas.removeEventListener('webglcontextlost', lost)
    stage?.dispose()
    stage = null
  }
  stage = start(look(canvas, inView))
  canvas.addEventListener('webglcontextlost', lost)
  document.addEventListener('visibilitychange', update)
  resize.observe(canvas)
  visibility.observe(canvas)
  const screen = canvas.closest('.first-rep')
  if (screen) reveal.observe(screen, { attributes: true, attributeFilter: ['data-auth'] })
  return { ...Object.fromEntries(calls.map(name => [name, (...args) => stage?.[name](...args)])), dispose }
}

// A worker that has loaded and can draw, or null: no worker, no WebGL in one, or it failed to load.
function startWorker() {
  if (typeof Worker !== 'function' || !HTMLCanvasElement.prototype.transferControlToOffscreen) return null
  return new Promise(resolve => {
    let worker
    try { worker = new Worker(new URL('./scene-worker.js', import.meta.url), { type: 'module' }) } catch { resolve(null); return }
    const no = () => { worker.terminate(); resolve(null) }
    worker.onerror = no
    worker.onmessage = ({ data }) => { if (data === 'ready') resolve(worker); else no() }
  })
}

/** Loads the drawing side. `createScene` puts it on a canvas; `discard` is for one that is not needed after all. */
export async function open() {
  const worker = await startWorker()
  if (!worker) {
    const { createStage } = await import('./stage.js')
    return { createScene: (canvas, hooks) => createWatched(canvas, hooks, view => createStage(canvas, view, hooks)), discard() {} }
  }
  const discard = () => worker.terminate()
  return {
    discard,
    createScene: (canvas, hooks) => createWatched(canvas, hooks, view => {
      worker.onerror = () => hooks.fail()
      worker.onmessage = ({ data }) => hooks[data]?.()
      const surface = canvas.transferControlToOffscreen()
      worker.postMessage(['start', surface, view], [surface])
      const remote = Object.fromEntries(calls.map(name => [name, (...args) => worker.postMessage([name, ...args])]))
      return { ...remote, dispose: discard }
    })
  }
}
