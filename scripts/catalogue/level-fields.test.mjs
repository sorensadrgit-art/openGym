// O6: an exercise's level and movement pattern can be set in its own catalogue record. The record
// wins over the name rules in seed-level.mjs; a form guide (content/exercise-guides.js) must agree
// with it. build.mjs writes the result to frontend/src/content/exercise-levels.js.
//
//   node --test scripts/catalogue/level-fields.test.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { validateCatalogue, LEVELS, PATTERNS } from './validate.mjs'
import { seedLevels, classify } from './seed-level.mjs'
import { PATTERNS as GUIDE_PATTERNS } from '../../frontend/src/content/exercise-guides.js'
import { LEVELS as APP_LEVELS } from '../../frontend/src/lib/experience.js'
import { EXERCISE_LEVELS } from '../../frontend/src/content/exercise-levels.js'

const exercise = (id, name, extra = {}) => ({
  id, name, bodyPart: 'back', equipment: 'body weight', target: 'lats', secondaryMuscles: ['biceps'],
  category: 'calisthenics', description: 'A pull.', instructions: ['Hang.', 'Pull.'], textSource: 'opengym', ...extra,
})
function problemsOf(records) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-'))
  fs.mkdirSync(path.join(dir, 'exercises'))
  fs.mkdirSync(path.join(dir, 'i18n'))
  for (const r of records) fs.writeFileSync(path.join(dir, 'exercises', r.id + '.json'), JSON.stringify(r))
  return validateCatalogue(dir).problems.join('\n')
}

test('the validator knows the same levels and patterns as the app', () => {
  assert.deepEqual(LEVELS, APP_LEVELS)
  assert.deepEqual(PATTERNS, GUIDE_PATTERNS)
})

test('a record may set its level and pattern, both or neither, from the known lists', () => {
  assert.equal(problemsOf([exercise('0001', 'muscle up', { level: 'advanced', pattern: 'pull-v' })]), '')
  assert.match(problemsOf([exercise('0001', 'muscle up', { level: 'advanced' })]), /"level" and "pattern" go together/)
  assert.match(problemsOf([exercise('0001', 'muscle up', { pattern: 'pull-v' })]), /"level" and "pattern" go together/)
  assert.match(problemsOf([exercise('0001', 'muscle up', { level: 'expert', pattern: 'pull-v' })]), /"level" must be one of: beginner, intermediate, advanced/)
  assert.match(problemsOf([exercise('0001', 'muscle up', { level: 'advanced', pattern: 'carry' })]), /"pattern" must be one of: squat, lunge/)
  // A drawing takes its exercise's level; it has none of its own.
  const male = exercise('0002', 'pull up', { femaleVariant: '0003' })
  assert.match(problemsOf([male, { id: '0003', variantOf: '0002', level: 'advanced', pattern: 'pull-v' }]), /0003\.json: a drawing takes its exercise's level and pattern/)
})

test('the record outranks the name rules, and its drawing follows it', () => {
  assert.equal(classify({ name: 'muscle up', target: 'lats' }), null)
  const { levels } = seedLevels([
    { id: 'a', name: 'muscle up', category: 'calisthenics', target: 'lats', level: 'advanced', pattern: 'pull-v' },
    { id: 'b', name: 'barbell deadlift', category: 'strength', target: 'glutes', level: 'advanced', pattern: 'hinge' },
    { id: 'c', variantOf: 'a' },
  ])
  assert.deepEqual(levels.a, { level: 'advanced', pattern: 'pull-v' })
  assert.deepEqual(levels.b, { level: 'advanced', pattern: 'hinge' }) // the rules alone say intermediate
  assert.deepEqual(levels.c, levels.a)
})

test('a record that disagrees with its form guide stops the build', () => {
  // 0025 has a guide (barbell bench press: intermediate, push-h).
  assert.throws(() => seedLevels([{ id: '0025', name: 'barbell bench press', category: 'strength', target: 'pectorals', level: 'beginner', pattern: 'push-h' }]),
    /0025: the catalogue says beginner push-h, its form guide intermediate push-h/)
  assert.doesNotThrow(() => seedLevels([{ id: '0025', name: 'barbell bench press', category: 'strength', target: 'pectorals', level: 'intermediate', pattern: 'push-h' }]))
})

test('the reviewed exercises are classified in the app', () => {
  for (const [id, level, pattern] of [
    ['0631', 'advanced', 'pull-v'], ['5801', 'intermediate', 'pull-v'], ['0058', 'intermediate', 'hinge'],
    ['0339', 'beginner', 'isolation'], ['2707', 'advanced', 'push-v'], ['2458', 'intermediate', 'squat'],
  ]) assert.deepEqual(EXERCISE_LEVELS[id], { level, pattern }, id)
  // Carries, get-ups and jumps fit none of the patterns and stay unclassified on purpose.
  for (const id of ['2133', '4057', '1600']) assert.equal(EXERCISE_LEVELS[id], undefined, id)
})
