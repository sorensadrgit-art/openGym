// lib/fit-exercise-names.js is generated from the FIT profile fit-file-parser ships
// (scripts/fit-exercise-names.mjs). When the dependency moves, this says to run the script again.
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { profileNames, render } from '../../scripts/fit-exercise-names.mjs'

it('matches the FIT profile of the installed fit-file-parser', () => {
  const file = readFileSync(fileURLToPath(new URL('./fit-exercise-names.js', import.meta.url)), 'utf8')
  const names = profileNames()
  expect(Object.keys(names).length).toBeGreaterThan(40)
  expect(names.bench_press[1]).toBe('barbell_bench_press')
  expect(file, 'run node scripts/fit-exercise-names.mjs').toBe(render(names))
})
