// Record plates in "Your rack" (kinetic/Rack.jsx): the standing weight record of each exercise,
// read from the `prs` a workout saved, the same list the trophy in History reads.
import { prLoad } from './anniversaries.js'
import { statsS } from './stats-exclude.js'

/**
 * `[{ exId, load, w }]`, newest record first, one per exercise: `w` the workout that set it and
 * `load` its best work set there. An exercise left out of statistics (R10) has none.
 */
export function recordPlates(S, limit = 8) {
  const list = (statsS(S)?.workouts || []).filter(w => w?.d)
    .sort((a, b) => b.d.localeCompare(a.d) || (b.end || 0) - (a.end || 0))
  const seen = new Set(), out = []
  for (const w of list) {
    for (const exId of new Set(Array.isArray(w.prs) ? w.prs : [])) {
      const load = seen.has(exId) ? 0 : prLoad(w, exId)
      if (!(load > 0)) continue
      seen.add(exId)
      out.push({ exId, load, w })
      if (out.length >= limit) return out
    }
  }
  return out
}
