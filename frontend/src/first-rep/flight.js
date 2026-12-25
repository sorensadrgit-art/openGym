// The way from the opening to sign-in: the camera leaves the hero view, reads the grip, then the
// face of the weight, then the whole of it, while the light in the glass rises. Pure, so the path
// can be checked without a graphics card. Distances are the weight's own: its bar runs along z,
// its heads reach from 1.15 to 2.27 either side and are 1 in radius.

/** How the weight stands on the floor. */
export const STAND = { turn: -0.86, x: 0.08 }

// `at` where the lens is, `to` what it looks at, `via` a point the way there bends towards, to swing
// wide round the head and show its side. `wide` is the width that has to fit on a narrow screen.
const stops = [
  { at: [1, 0.75, 1.5], to: [0, 0, -1], fov: 44, light: 0.38, room: 0.35, wide: 0 },
  { at: [0.9, 0.5, 6.3], to: [0, 0, 2.2], via: [2.6, 1, 2.6], fov: 40, light: 0.66, room: 0.35, wide: 1.4 },
  { at: [-2.9, 1.3, 9.2], to: [0, 0, 0.3], fov: 40, light: 1, room: 0.9, wide: 3.5 },
]
export const STOPS = stops.length

const mix = (a, b, t) => a + (b - a) * t
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t))
const ease = t => t * t * (3 - 2 * t)

// World coordinates of the hero view, in the weight's own.
export function toWeight([x, y, z]) {
  const c = Math.cos(STAND.turn), s = Math.sin(STAND.turn)
  return [c * (x - STAND.x) - s * z, y, s * (x - STAND.x) + c * z]
}

/** How far along the way a scroll is: 0 at the opening, 1 at the last stop. `reach` is how far the
    stage stays put; the last stretch of it holds the last stop. */
export function flightAt(scrolled, reach) {
  if (!(reach > 0)) return 0
  return Math.min(1, Math.max(0, scrolled / reach))
}

/** The stop a share of the way is nearest to, 0 for the opening. */
export const stopAt = share => Math.round(share * STOPS)

/**
 * The lens at a share of the way.
 * @param {number} share 0 to 1
 * @param {{ at: number[], to: number[], fov: number, light: number, room: number }} hero the opening view, in the weight's coordinates
 * @param {{ aspect: number, rtl?: boolean }} screen
 * @returns `shift` moves the picture, as a share of the canvas, to leave the words their place
 */
export function flightPose(share, hero, { aspect, rtl = false }) {
  const way = Math.min(1, Math.max(0, share)) * STOPS
  const leg = Math.min(STOPS - 1, Math.floor(way))
  const t = ease(way - leg)
  const from = leg ? stops[leg - 1] : hero, next = stops[leg]
  const fov = mix(from.fov, next.fov, t)
  const to = mix3(from.to, next.to, t)
  let at = next.via
    ? mix3(mix3(from.at, next.via, t), mix3(next.via, next.at, t), t)
    : mix3(from.at, next.at, t)
  // On a narrow screen, step back until what the stop shows fits across.
  const wide = mix(from.wide || 0, next.wide, t)
  const far = Math.hypot(...at.map((v, i) => v - to[i]))
  const need = wide / (2 * Math.tan(fov * Math.PI / 360) * aspect)
  if (need > far) at = at.map((v, i) => to[i] + (v - to[i]) * need / far)
  const gone = Math.min(1, way) // the words of a stop are there from the first one on
  const side = aspect > 1
  return {
    at, to, fov,
    light: mix(from.light, next.light, t),
    room: mix(from.room, next.room, t),
    shift: side ? [(rtl ? 0.2 : -0.2) * ease(gone), 0] : [0, 0.13 * ease(gone)],
  }
}
