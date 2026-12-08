// lib/fit-exercise-names.js is generated from the FIT profile fit-file-parser ships
// (scripts/fit-exercise-names.mjs). When the dependency moves, this says to run the script again.
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { profileNames, profileCategories, render } from '../../scripts/fit-exercise-names.mjs'
import { FIT_CATEGORY_NAMES } from './fit-exercise-names.js'

it('matches the FIT profile of the installed fit-file-parser', () => {
  const file = readFileSync(fileURLToPath(new URL('./fit-exercise-names.js', import.meta.url)), 'utf8')
  const names = profileNames()
  expect(Object.keys(names).length).toBeGreaterThan(40)
  expect(names.bench_press[1]).toBe('barbell_bench_press')
  expect(file, 'run node scripts/fit-exercise-names.mjs').toBe(render(names, profileCategories()))
})

it('names the exercise categories by their number, for the FIT decoder (N23)', () => {
  expect(FIT_CATEGORY_NAMES[0]).toBe('bench_press')
  expect(FIT_CATEGORY_NAMES[28]).toBe('squat')
  expect(FIT_CATEGORY_NAMES[65534]).toBe('unknown')
  expect(FIT_CATEGORY_NAMES[48]).toBeUndefined()
})
