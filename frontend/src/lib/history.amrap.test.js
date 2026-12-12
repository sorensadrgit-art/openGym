// N7: a last set taken to failure is written the way programmes write it, "3 × 5+": at least five,
// then as many as you can. Notation only; the rows and the progression are what they were.
import { describe, it, expect } from 'vitest'
import { setsRepsOf } from './history.js'

const plain = s => s.replace(/[⁦-⁩]/g, '')

describe('setsRepsOf: the AMRAP "+"', () => {
  it('adds a plus to the reps of a slot whose last set goes to failure', () => {
    expect(plain(setsRepsOf({ mode: 'reps', sets: 3, reps: 5, lastToFailure: true }))).toBe('3 × 5+')
  })

  it('adds it after a rep range', () => {
    expect(plain(setsRepsOf({ mode: 'reps', sets: 3, reps: 12, repsMin: 8, lastToFailure: true }))).toBe('3 × 8–12+')
  })

  it('adds it to a hold: at least 45 seconds, then as long as you can', () => {
    expect(plain(setsRepsOf({ mode: 'time', sets: 2, sec: 45, lastToFailure: true }))).toBe('2 × 0:45+')
  })

  it('leaves cardio and distance as they were', () => {
    expect(plain(setsRepsOf({ mode: 'cardio', sets: 1, min: 20, lastToFailure: true }))).toBe('1 × 20 min')
    expect(plain(setsRepsOf({ mode: 'distance', sets: 3, m: 40, lastToFailure: true }))).toBe('3 × 40 m')
  })

  it('leaves a pyramid as the pyramid it is', () => {
    const p = plain(setsRepsOf({ mode: 'reps', pyramid: [{ r: 12 }, { r: 8 }, { r: 6 }], lastToFailure: true }))
    expect(p).not.toMatch(/\+$/)
  })

  it('writes no plus without the flag', () => {
    expect(plain(setsRepsOf({ mode: 'reps', sets: 3, reps: 5 }))).toBe('3 × 5')
  })
})
