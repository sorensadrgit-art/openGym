// The opening scene, drawn away from the page (scene.js starts this). Building its shaders and
// waiting for the graphics driver takes from a tenth of a second to a few: here that holds up
// nobody's tap or scroll.
import { createStage } from './stage.js'

// Said before the page hands its canvas over, which it can do only once. Safari 16 has workers and
// OffscreenCanvas but no WebGL in one.
function able() {
  try {
    if (typeof requestAnimationFrame !== 'function') return false
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch { return false }
}

let stage
self.onmessage = ({ data: [name, ...args] }) => {
  try {
    if (name === 'start') stage = createStage(...args, { fail: () => postMessage('fail'), rest: () => postMessage('rest') })
    else stage?.[name](...args)
  } catch { postMessage('fail') }
}
postMessage(able() ? 'ready' : 'unable')
