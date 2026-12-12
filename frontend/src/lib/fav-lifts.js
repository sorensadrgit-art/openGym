// The favourite lifts on Home (round 2, N5): the exercises starred as favourites (S.favEx,
// lib/favourites.js), each with its best estimated 1RM, what that best gained over the last few
// weeks, and its goal (lib/ex-goals.js). Only lifts with an estimate are listed: an assistance
// machine, a timed hold or cardio has none, and a lift never logged has nothing to show yet.
// Weights in the profile's unit, as stored; the card shows them in each exercise's own.
import { favIds } from './favourites.js'
import { e1rmSeries, formulaOf } from './onerm.js'
import { goalProgress } from './ex-goals.js'
import { isStatsExcluded } from './stats-exclude.js'

/** At most this many lifts on the card. */
export const FAV_LIFTS_MAX = 5
/** The gain is counted over this many weeks. */
export const FAV_LIFTS_WEEKS = 8

const WEEK_MS = 7 * 86400000

/**
 * `[{ id, best, gain, goal }]` in the order the lifts were starred: `best` the best estimated 1RM,
 * `gain` what it rose over the last `weeks` weeks (null without a best from before them), `goal`
 * the goalProgress result or null.
 */
export function favLiftRows(S, { now = Date.now(), max = FAV_LIFTS_MAX, weeks = FAV_LIFTS_WEEKS, formula = formulaOf(S) } = {}) {
  const out = []
  const since = now - weeks * WEEK_MS
  for (const id of favIds(S)) {
    if (out.length >= max) break
    // A lift left out of statistics and records (R10, lib/stats-exclude.js) shows no best here.
    if (isStatsExcluded(S, id)) continue
    const pts = e1rmSeries(S, id, formula)
    if (!pts.length) continue
    let best = 0, before = 0
    for (const p of pts) {
      if (p.y > best) best = p.y
      if (p.t < since && p.y > before) before = p.y
    }
    if (!(best > 0)) continue
    out.push({ id, best, gain: before > 0 ? Math.max(0, best - before) : null, goal: goalProgress(S, id, { now, formula }) })
  }
  return out
}
