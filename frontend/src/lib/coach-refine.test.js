/* The client runs the Coach itself when it brings its own key: the same modules the server runs
 * (api/coach/core/pipeline.js and what it calls). So a revision has to be judged the same way in
 * the browser bundle as on the server - and this test runs in the browser bundle. */
import { describe, it, expect } from 'vitest'
import { runPipeline } from '../../../api/coach/core/pipeline.js'
import { build } from '../../../api/coach/core/payload.js'

const S = {
  lang: 'en', unit: 'kg',
  routines: [{ id: 'mine', name: 'Mine', ex: [{ id: '0025', sets: 3, reps: 8 }] }],
  week: { 1: ['mine'] }, workouts: [], bodyweight: [],
  coach: { consent: { agreedAt: 'x', version: 1 }, profile: { goal: 'muscle', daysPerWeek: 1, equipment: ['barbell'] }, log: [] }
}

const ROUTINES = [
  { id: 'r0', name: 'Push', emoji: 'arm', ex: [{ id: '0025', sets: 3, mode: 'reps', reps: 8 }] },
  { id: 'r1', name: 'Pull', emoji: 'legs', ex: [{ id: '0043', sets: 3, mode: 'reps', reps: 8 }] }
]
// The proposal waiting for approval: Monday trains Push and Pull together.
const previous = {
  opengym_plan: 1, name: 'Coach routines', summary: 'Two on Monday.',
  week: { 1: ['r0', 'r1'] }, routines: ROUTINES, customEx: []
}
const payload = build(S, { handle: 'h'.repeat(16), kind: 'create', refine: 'make Pull a little shorter', previous })

const answer = monday => JSON.stringify({
  coach_contract: 1, name: 'Coach routines', summary: 'Pull is shorter.',
  week: { 0: 'rest', 1: monday, 2: 'rest', 3: 'rest', 4: 'rest', 5: 'rest', 6: 'rest' }, routines: ROUTINES
})
const stub = text => ({ spawns: false, async invoke() { return { code: 0, text } } })

describe('the client judges a revision the way the server does', () => {
  it('keeps a combined day the revision kept', async () => {
    const r = await runPipeline({ adapter: stub(answer(['r0', 'r1'])), cfg: {}, kind: 'create', payload })
    expect(r.ok).toBe(true)
    expect(r.result.bundle.week).toEqual({ 1: ['r0', 'r1'] })
  })

  it('refuses a revision that drops a routine from the combined day', async () => {
    const r = await runPipeline({ adapter: stub(answer('r0')), cfg: {}, kind: 'create', payload })
    expect(r.ok).toBe(false)
    expect(r.errors.join(' ')).toMatch(/r1/)
  })
})
