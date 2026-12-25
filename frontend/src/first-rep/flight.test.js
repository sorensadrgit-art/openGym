import { describe, expect, it } from 'vitest'
import { STOPS, flightAt, flightPose, stopAt, toWeight } from './flight.js'

const hero = { at: toWeight([0, 3.4, 9.8]), to: toWeight([0, 0.1, 0]), fov: 34, light: 0.16, room: 1 }
const phone = { aspect: 390 / 844 }, desk = { aspect: 16 / 9 }
const steps = Array.from({ length: 301 }, (_, i) => i / 300)

describe('the way from the opening to sign-in', () => {
  it('starts at the opening view exactly, and ends still', () => {
    const start = flightPose(0, hero, phone)
    hero.at.forEach((v, i) => expect(start.at[i]).toBeCloseTo(v, 9))
    expect(start).toMatchObject({ fov: 34, light: 0.16, room: 1, shift: [0, 0] })
    expect(flightPose(1.4, hero, phone)).toEqual(flightPose(1, hero, phone))
  })

  it('never passes through the weight', () => {
    for (const screen of [phone, desk]) for (const share of steps) {
      const { at: [x, y, z] } = flightPose(share, hero, screen)
      const deep = Math.abs(z), r = Math.hypot(x, y)
      if (deep > 1 && deep < 2.45) expect(r, `share ${share}`).toBeGreaterThan(1.12)
      else if (deep <= 1) expect(r, `share ${share}`).toBeGreaterThan(0.4)
      expect(y, 'above the floor').toBeGreaterThan(-0.5)
    }
  })

  it('moves without a jump, and the light only rises', () => {
    for (const screen of [phone, desk]) {
      let last = flightPose(0, hero, screen)
      for (const share of steps.slice(1)) {
        const now = flightPose(share, hero, screen)
        expect(Math.hypot(...now.at.map((v, i) => v - last.at[i]))).toBeLessThan(0.3)
        expect(now.light).toBeGreaterThanOrEqual(last.light)
        last = now
      }
      expect(last.light).toBe(1)
    }
  })

  it('leaves the words their place: above them on a phone, beside them on a wide screen, mirrored in Arabic', () => {
    expect(flightPose(0.5, hero, phone).shift).toEqual([0, 0.13])
    expect(flightPose(0.5, hero, desk).shift).toEqual([-0.2, 0])
    expect(flightPose(0.5, hero, { ...desk, rtl: true }).shift).toEqual([0.2, 0])
  })

  it('reads the way from the scroll', () => {
    expect([flightAt(-20, 900), flightAt(450, 900), flightAt(2000, 900), flightAt(300, 0)]).toEqual([0, 0.5, 1, 0])
    expect([0, 0.1, 1 / 3, 0.6, 1].map(stopAt)).toEqual([0, 0, 1, 2, STOPS])
  })
})
