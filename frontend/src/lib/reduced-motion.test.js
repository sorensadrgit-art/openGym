// Two kinds of motion get past the app-wide "less motion" rule in index.css without anyone
// noticing: a scroll a script asks to glide, and an animated ::before or ::after.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { glideOrJump } from './scroll-top.js'

const SRC = join(import.meta.dirname, '..')
const code = readdirSync(SRC, { recursive: true })
  .filter(f => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f))

afterEach(() => vi.unstubAllGlobals())

it('glides, or jumps with less motion', () => {
  const say = matches => vi.stubGlobal('window', { matchMedia: () => ({ matches }) })
  say(false)
  expect(glideOrJump()).toBe('smooth')
  say(true)
  expect(glideOrJump()).toBe('auto')
})

// Every line that may say 'smooth', and why. Anything else goes through glideOrJump().
const ALLOWED = [
  ['lib/scroll-top.js', "(reducedMotion() ? 'auto' : 'smooth')"],
  ['lib/scroll-top.js', "win.scrollTo({ top: 0, left: 0, behavior: 'smooth' })"], // after its own check
  ['components/Tour.jsx', "reduced ? 'auto' : 'smooth'"],
  ['views/Workout.jsx', "still ? { block: 'start' } :"],
  ['views/Workout.jsx', 'glide && !still ?'],
  ['first-rep/FirstRep.jsx', 'STOPS, behavior:'], // the opening's flight is not there with less motion
]

it('starts no gliding scroll without asking whether the person wants less motion', () => {
  const unasked = code.flatMap(f => readFileSync(join(SRC, f), 'utf8').split('\n')
    .filter(line => /['"`]smooth['"`]/.test(line))
    .filter(line => !ALLOWED.some(([file, text]) => f.replaceAll('\\', '/') === file && line.includes(text)))
    .map(line => f + ': ' + line.trim()))
  expect(unasked).toEqual([])
})

it("does not ask Motion's own hook, which hears the phone but not the app's setting", () => {
  expect(code.filter(f => readFileSync(join(SRC, f), 'utf8').includes('useReducedMotion'))).toEqual([])
})

it('puts no pseudo-element inside :is(), :where() or :not(), where browsers drop it without a word', () => {
  const sheets = readdirSync(SRC, { recursive: true }).filter(f => f.endsWith('.css'))
  const dropped = sheets.filter(f => /:(is|where|not)\((?:[^()]|\([^()]*\))*::/.test(readFileSync(join(SRC, f), 'utf8')))
  expect(dropped).toEqual([])
})

it('stills ::before and ::after as well with the system setting', () => {
  const css = readFileSync(join(SRC, 'index.css'), 'utf8')
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\{\*,::before,::after\{animation:none!important;transition:none!important\}\}/)
})
