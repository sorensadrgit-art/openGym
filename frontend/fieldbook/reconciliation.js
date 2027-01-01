const seed = { unit: 'kg', _ts: 100, workouts: [], routines: [] }
const accountB = { unit: 'kg', _ts: 100, workouts: [], routines: [
  { id: 'routine-b', name: 'Account B control routine', ex: [] },
] }
const workout = {
  id: 'workout-a', d: '2026-09-01', entries: [{ id: '0001', sets: [{ w: 20, r: 8, done: true }] }],
}
const routine = { id: 'routine-a', name: 'Synthetic routine', ex: [] }
const active = {
  id: 'active-local-a2', d: '2026-09-01', start: 1788264000000, routineIds: [],
  name: 'Synthetic active session', bw: null, cur: 0, workoutView: 'cards',
  entries: [{
    id: '0025', target: { mode: 'reps', sets: 2, reps: 8, rest: 90 }, plan: null,
    sets: [{ w: 60, r: 8, done: false }, { w: 60, r: 8, done: false }],
  }],
}

const a1Edit = { ...seed, _ts: 200, workouts: [workout] }
const a2Edit = { ...seed, _ts: 300, routines: [routine], active }
const final = { ...seed, _ts: 300, workouts: [workout], routines: [routine] }
const localMerge = { ...final, active }
const initial = { rev: 1, wid: 'W1', state: seed }
const afterA1 = { rev: 2, wid: 'W2', state: { ...a1Edit, _wid: 'W2' } }
const accepted = { rev: 3 }
const afterRetry = { rev: 3, wid: null, state: final }
const firstBase = { stamped: true, baseRev: 1, baseWid: 'W1' }
const first = { a1: firstBase, a2: firstBase }
const conflict = { status: 409, body: { error: 'conflict', rev: 2, state: afterA1.state } }
const retry = { stamped: true, baseRev: 2, baseWid: 'W2' }

function fixed(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) fixed(child)
    Object.freeze(value)
  }
  return value
}

function frame(title, note, serverView, a1, a2, detail = {}) {
  return { title, note, serverView, a1, a2, accountB, pending: false, readback: null, ...detail }
}

export const reconciliationSteps = fixed([
  frame('Seed', 'A1 and A2 start at the same empty account A snapshot.', initial, seed, { ...seed, active }),
  frame('Pending local edit', 'A1 adds a workout. A2 adds an empty routine. Both first writes use the same base.', initial, a1Edit, a2Edit, {
    pending: true, first,
  }),
  frame('409 received', 'A1 is accepted at revision 2. A2 receives the current snapshot; receipt alone changes no server data.', afterA1, afterA1.state, a2Edit, {
    pending: true, conflict,
  }),
  frame('Merged', 'The A2 view has both sample records. Its server base has not changed.', afterA1, afterA1.state, localMerge, {
    pending: true,
  }),
  frame('Retried', 'A2 retries against the new base. The accepted write is separate from a fresh read.', afterRetry, afterA1.state, localMerge, {
    retry, accepted,
  }),
  frame('Readback', 'A fresh read shows exactly one workout and one routine. The active session stays A2-local.', afterRetry, final, localMerge, {
    readback: { rev: 3, state: final },
  }),
])

export function projectReconciliation({ a2 }) {
  return {
    routines: a2.routines,
    history: a2.workouts.map(item => {
      const { w, r } = item.entries[0].sets[0]
      return { id: item.id, date: item.d, name: 'Synthetic workout', w, r }
    }),
  }
}
