// R12: the laps of an imported run or ride (lib/activities.js `laps`) as the rows of the activity
// sheet's table. Each lap's moving time, its distance and its pace in the profile's distance unit
// (per km, or per mile with mph or a profile in pounds: lib/distance.js distUnitOf), the way a
// cardio set's pace and the records list show it. A ride shows speed instead, as cyclists read a
// lap. A lap with no distance has no pace. Two laps or more, else no table.
import { fmtSec } from './history.js'
import { distUnitOf, distLabel, toDist } from './distance.js'
import { fmtPaceSec } from './motion-records.js'
import { speedUnitOf, speedLabel, toSpeed } from './speed.js'
import { fmtNum, fmtPlate } from './format.js'

/**
 * { rate: 'pace' | 'speed', hasHr, rows: [{ n, time, dist, rate, hr }] } for activity `a` in the
 * units of profile `S`, or null when it has fewer than two laps. `dist` and `rate` are '' for a
 * lap with no distance, `hr` null for one with no heart rate.
 */
export function lapTable(a, S) {
  const laps = Array.isArray(a?.laps) ? a.laps : []
  if (laps.length < 2) return null
  const unit = distUnitOf(S)
  const speedUnit = speedUnitOf(S)
  const rate = a.sport === 'ride' ? 'speed' : 'pace'
  const rows = laps.map((l, i) => {
    const s = Number(l?.s) || 0, km = (Number(l?.m) || 0) / 1000
    const moved = km > 0 && s > 0
    return {
      n: i + 1,
      time: fmtSec(s),
      // To ten metres, a hundredth of a mile: a 1 km auto-lap is 0.62 mi, not 0.6.
      dist: km > 0 ? `${fmtPlate(toDist(km, unit))} ${distLabel(unit)}` : '',
      rate: !moved ? '' : rate === 'speed'
        ? `${fmtNum(Math.round(toSpeed(km / (s / 3600), speedUnit) * 10) / 10)} ${speedLabel(speedUnit)}`
        : fmtPaceSec(s / km, unit),
      hr: Number(l?.hr) > 0 ? Number(l.hr) : null,
    }
  })
  return { rate, hasHr: rows.some(r => r.hr != null), rows }
}
