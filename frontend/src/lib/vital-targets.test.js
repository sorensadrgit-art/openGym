// R9 (D20): the person's own daily step and nightly sleep targets, read, entered and set.
import { describe, expect, it } from 'vitest'
import { vitalTargets, readStepsTarget, readSleepTarget, setVitalTargets, STEPS_TARGET_MAX, SLEEP_TARGET_MAX_MIN } from './vital-targets.js'

describe('vitalTargets', () => {
  it('is empty until set: no suggested or default values', () => {
    expect(vitalTargets({})).toEqual({ steps: null, sleepMin: null })
    expect(vitalTargets(null)).toEqual({ steps: null, sleepMin: null })
  })
  it('reads each target on its own', () => {
    expect(vitalTargets({ stepsGoal: 10000 })).toEqual({ steps: 10000, sleepMin: null })
    expect(vitalTargets({ sleepGoalMin: 450 })).toEqual({ steps: null, sleepMin: 450 })
  })
  it('ignores a stored value that is not a target (a fraction, out of bounds, text)', () => {
    for (const bad of [0, -5, 1.5, '9000', STEPS_TARGET_MAX + 1, NaN]) expect(vitalTargets({ stepsGoal: bad }).steps).toBe(null)
    for (const bad of [0, -1, 7.5, '420', SLEEP_TARGET_MAX_MIN + 1]) expect(vitalTargets({ sleepGoalMin: bad }).sleepMin).toBe(null)
  })
})

describe('readStepsTarget', () => {
  it('a whole number of steps', () => {
    expect(readStepsTarget('10000')).toEqual({ ok: true, value: 10000 })
    expect(readStepsTarget(' 8200 ')).toEqual({ ok: true, value: 8200 })
    expect(readStepsTarget(String(STEPS_TARGET_MAX))).toEqual({ ok: true, value: STEPS_TARGET_MAX })
  })
  it('empty or 0 clears it', () => {
    expect(readStepsTarget('')).toEqual({ ok: true, value: null })
    expect(readStepsTarget('  ')).toEqual({ ok: true, value: null })
    expect(readStepsTarget('0')).toEqual({ ok: true, value: null })
  })
  it('anything else is refused', () => {
    for (const bad of ['-1', '1.5', 'abc', String(STEPS_TARGET_MAX + 1)]) expect(readStepsTarget(bad).ok, bad).toBe(false)
  })
})

describe('readSleepTarget', () => {
  it('hours and minutes, stored in minutes', () => {
    expect(readSleepTarget('7', '30')).toEqual({ ok: true, value: 450 })
    expect(readSleepTarget('8', '')).toEqual({ ok: true, value: 480 })
    expect(readSleepTarget('', '45')).toEqual({ ok: true, value: 45 })
    expect(readSleepTarget('16', '0')).toEqual({ ok: true, value: SLEEP_TARGET_MAX_MIN })
  })
  it('both empty, or 0 h 0 min, clears it', () => {
    expect(readSleepTarget('', '')).toEqual({ ok: true, value: null })
    expect(readSleepTarget('0', '0')).toEqual({ ok: true, value: null })
  })
  it('anything else is refused', () => {
    for (const [h, m] of [['-1', '0'], ['7.5', ''], ['7', '60'], ['7', '1.5'], ['x', ''], ['16', '1'], ['17', '']]) {
      expect(readSleepTarget(h, m).ok, `${h} h ${m} min`).toBe(false)
    }
  })
})

describe('setVitalTargets', () => {
  it('sets each target as one setting of its own', () => {
    const s = {}
    setVitalTargets(s, { steps: 10000, sleepMin: 450 })
    expect(s).toEqual({ stepsGoal: 10000, sleepGoalMin: 450 })
  })
  it('clearing one removes it and leaves the other', () => {
    const s = { stepsGoal: 10000, sleepGoalMin: 450, unit: 'kg' }
    setVitalTargets(s, { steps: null, sleepMin: 450 })
    expect(s).toEqual({ sleepGoalMin: 450, unit: 'kg' })
    expect('stepsGoal' in s).toBe(false)
  })
  it('an unchanged target is not written again', () => {
    const s = { stepsGoal: 10000 }
    setVitalTargets(s, { steps: 10000, sleepMin: null })
    expect(s).toEqual({ stepsGoal: 10000 })
  })
})
