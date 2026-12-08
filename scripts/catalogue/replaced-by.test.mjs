// O11: a catalogue exercise can be retired in favour of another ("replacedBy"), and its id keeps
// resolving (the build's EXALIAS, lib/exercises.js EXIDX and canonicalExId). These tests run the
// validator on small catalogues written to a temporary folder.
//
//   node --test scripts/catalogue/replaced-by.test.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { validateCatalogue } from './validate.mjs'
import { isExercise, standsFor, aliasMap } from './entries.mjs'
import { loadCatalogue } from '../routines/lib.mjs'

const exercise = (id, name, extra = {}) => ({
  id, name, bodyPart: 'chest', equipment: 'barbell', target: 'pectorals', secondaryMuscles: ['triceps'],
  category: 'strength', description: 'A press.', instructions: ['Lie down.', 'Press.'], textSource: 'opengym', ...extra,
})

function catalogue(records, i18n = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-'))
  fs.mkdirSync(path.join(dir, 'exercises'))
  fs.mkdirSync(path.join(dir, 'i18n'))
  for (const r of records) fs.writeFileSync(path.join(dir, 'exercises', r.id + '.json'), JSON.stringify(r))
  for (const [lang, rows] of Object.entries(i18n)) fs.writeFileSync(path.join(dir, 'i18n', lang + '.json'), JSON.stringify(rows))
  return dir
}
const problemsOf = (records, i18n) => validateCatalogue(catalogue(records, i18n)).problems

const BENCH = exercise('0001', 'bench press')
const DUPLICATE = { id: '0002', replacedBy: '0001' }

test('a retired id that names an exercise of its own passes', () => {
  assert.deepEqual(problemsOf([BENCH, DUPLICATE]), [])
})

test('the replacement must be an exercise of its own', () => {
  assert.match(problemsOf([BENCH, { id: '0002', replacedBy: '0009' }]).join('\n'), /0002\.json: "replacedBy" 0009 is not an exercise/)
  assert.match(problemsOf([BENCH, { id: '0002', replacedBy: '0002' }]).join('\n'), /0002\.json: "replacedBy" 0002 is not an exercise/)
  // No chains: a retired id never stands for another retired one.
  assert.match(problemsOf([BENCH, DUPLICATE, { id: '0003', replacedBy: '0002' }]).join('\n'), /0003\.json: "replacedBy" 0002 is not an exercise/)
  // A drawing is no exercise of its own either.
  const male = exercise('0004', 'push up', { femaleVariant: '0005' })
  assert.match(problemsOf([male, { id: '0005', variantOf: '0004' }, { id: '0006', replacedBy: '0005' }]).join('\n'), /0006\.json: "replacedBy" 0005 is not an exercise/)
})

test('a retired record holds nothing but its id and its replacement', () => {
  const out = problemsOf([BENCH, { id: '0002', replacedBy: '0001', name: 'bench' }]).join('\n')
  assert.match(out, /0002\.json: a retired exercise holds only "id" and "replacedBy"/)
  assert.match(problemsOf([BENCH, { id: '0002', replacedBy: '0001', variantOf: '0001' }]).join('\n'), /holds only "id" and "replacedBy"/)
})

test('nothing points at a retired id', () => {
  const female = { id: '0003', variantOf: '0002' }
  assert.match(problemsOf([BENCH, DUPLICATE, female]).join('\n'), /0003\.json: "variantOf" 0002/)
  const male = exercise('0004', 'push up', { femaleVariant: '0002' })
  assert.match(problemsOf([BENCH, DUPLICATE, male]).join('\n'), /0004\.json: "femaleVariant" 0002/)
  assert.match(problemsOf([BENCH, DUPLICATE], { de: { '0002': { name: 'Bankdrücken' } } }).join('\n'), /i18n\/de\.json: "0002" is not an exercise id/)
})

test('a retired id and a drawing both stand for their exercise; neither is listed', () => {
  const records = [BENCH, DUPLICATE, exercise('0004', 'push up', { femaleVariant: '0005' }), { id: '0005', variantOf: '0004' }]
  assert.deepEqual(records.filter(isExercise).map(e => e.id), ['0001', '0004'])
  assert.deepEqual(records.map(standsFor), [null, '0001', null, '0004'])
  assert.deepEqual(aliasMap(records), { '0002': '0001', '0005': '0004' })
})

test('the routines library reads a retired id as its replacement', () => {
  const cat = loadCatalogue(catalogue([BENCH, DUPLICATE]))
  assert.equal(cat.has('0002'), true)
  assert.equal(cat.get('0002').n, 'bench press')
  assert.equal(cat.get('0002').eq, 'barbell')
})
