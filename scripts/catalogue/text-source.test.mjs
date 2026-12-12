// O10: where an exercise's text came from. Every exercise of its own says so in "textSource":
// "exercisedb" for the exercises openGym shipped up to v1.3 (their names, muscles and steps came
// from ExerciseDB v1 under MIT, NOTICE.md), "opengym" for everything written since. The v1.3 list
// (frontend/src/lib/catalogue-v13-ids.json) decides which is which, so the mark cannot drift.
//
//   node --test scripts/catalogue/text-source.test.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { validateCatalogue, TEXT_SOURCES, CLASSIC_IDS } from './validate.mjs'
import { isExercise } from './entries.mjs'

const exercise = (id, name, extra = {}) => ({
  id, name, bodyPart: 'chest', equipment: 'barbell', target: 'pectorals', secondaryMuscles: ['triceps'],
  category: 'strength', description: 'A press.', instructions: ['Lie down.', 'Press.'], textSource: 'opengym', ...extra,
})
function problemsOf(records, options) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-'))
  fs.mkdirSync(path.join(dir, 'exercises'))
  fs.mkdirSync(path.join(dir, 'i18n'))
  for (const r of records) fs.writeFileSync(path.join(dir, 'exercises', r.id + '.json'), JSON.stringify(r))
  return validateCatalogue(dir, options).problems.join('\n')
}

test('an exercise names its text source, from the known list', () => {
  assert.deepEqual(TEXT_SOURCES, ['exercisedb', 'opengym'])
  assert.equal(problemsOf([exercise('0001', 'bench press')]), '')
  const { textSource, ...unmarked } = exercise('0001', 'bench press')
  assert.match(problemsOf([unmarked]), /0001\.json: "textSource" must be one of: exercisedb, opengym/)
  assert.match(problemsOf([exercise('0001', 'bench press', { textSource: 'wger' })]), /"textSource" must be one of/)
  // A drawing has no text of its own.
  const male = exercise('0002', 'push up', { femaleVariant: '0003' })
  assert.match(problemsOf([male, { id: '0003', variantOf: '0002', textSource: 'opengym' }]), /0003\.json: a drawing has no text of its own, so no "textSource"/)
})

test('"exercisedb" marks exactly the exercises openGym shipped up to v1.3', () => {
  const classic = new Set(['0001'])
  assert.equal(problemsOf([exercise('0001', 'bench press', { textSource: 'exercisedb' }), exercise('0002', 'push up')], { classic }), '')
  assert.match(problemsOf([exercise('0001', 'bench press')], { classic }),
    /0001\.json: shipped before v1\.4\.0, its name and muscles come from ExerciseDB: "textSource" is "exercisedb"/)
  assert.match(problemsOf([exercise('0002', 'push up', { textSource: 'exercisedb' })], { classic }),
    /0002\.json: not in the v1\.3 catalogue, so its text is openGym's: "textSource" is "opengym"/)
  // A retired v1.3 exercise is a pointer now, with no text to mark.
  assert.equal(problemsOf([{ id: '0001', replacedBy: '0002' }, exercise('0002', 'push up')], { classic }), '')
})

test('the catalogue marks the v1.3 exercises, and NOTICE.md counts them', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
  const { exercises, problems } = validateCatalogue(path.join(root, 'catalogue'), { classic: CLASSIC_IDS })
  assert.deepEqual(problems, [])
  // Every v1.3 exercise still in the library is marked; a retired one is a pointer with no mark.
  const live = exercises.filter(e => CLASSIC_IDS.has(e.id) && isExercise(e)).length
  assert.equal(exercises.filter(e => e.textSource === 'exercisedb').length, live)
  // NOTICE.md counts what openGym shipped, which retiring an exercise later does not change.
  const count = CLASSIC_IDS.size.toLocaleString('en')
  for (const file of ['NOTICE.md', 'catalogue/README.md'])
    assert.match(fs.readFileSync(path.join(root, file), 'utf8'), new RegExp(`the (?:original )?${count}\\b`), file)
})
