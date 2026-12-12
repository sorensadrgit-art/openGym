// GPX and TCX activity files as health records (N23 step 3, lib/health-records.js). Read as
// text with a small tag scan, no DOM and no dependency, so it runs anywhere (a worker, the tests):
// both formats are plain, and only a few of their tags matter here.
//
//   GPX (topografix.com/GPX/1/1): each <trk> is a session. Its points (<trkpt lat lon>) give the
//       start and the end (<time>), the distance (summed point to point on a sphere) and the heart
//       rate (<hr> in Garmin's TrackPointExtension, whatever the namespace prefix). The sport is
//       its <type>: a word ("running"), Strava's number ("9"), or failing both the track's name.
//   TCX (Garmin's Training Center): each <Activity Sport=…> is a session, its start the <Id>.
//       Its laps carry the totals: TotalTimeSeconds, DistanceMeters, Calories and the average and
//       highest heart rate (the average weighted by each lap's time). A lap without heart rate
//       leaves it to the track points' <HeartRateBpm>. Two laps or more are also kept one by one
//       on the activity (R12); GPX has no laps.
//
// A session's id is the one lib/addon-activity.js gave the same file, so a file imported before
// N23 is not imported twice.
import { fingerprint, sportOf } from './addon-activity.js'
import { sportOfName, LAPS_MAX, activityTitle } from './activities.js'
import { hashId } from './weigh-ins.js'

const R = 6371000
const rad = d => d * Math.PI / 180
function metres(a, b) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const text = s => String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITY[e]).trim()
const tag = (body, name) => { const m = new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${name}>`).exec(body); return m ? text(m[1]) : null }
const attr = (head, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`).exec(head); return m ? m[1] : null }
const time = v => { const t = Date.parse(v ?? ''); return Number.isFinite(t) ? t : null }
// Lowest and highest of a long list (a track can hold more points than a spread can pass).
const lo = xs => { let m = Infinity; for (const x of xs) if (x < m) m = x; return m }
const hi = xs => { let m = -Infinity; for (const x of xs) if (x > m) m = x; return m }
const hrOf = body => { const m = /<(?:\w+:)?hr>\s*(\d+(?:\.\d+)?)\s*<\/(?:\w+:)?hr>/.exec(body) || /<(?:\w+:)?HeartRateBpm[^>]*>\s*<(?:\w+:)?Value>\s*(\d+(?:\.\d+)?)/.exec(body); return m ? Number(m[1]) : null }

// Strava writes its activity type as a number in a GPX file's <type>.
const STRAVA_TYPE = { 1: 'ride', 2: 'ski', 3: 'ski', 4: 'hike', 7: 'ski', 9: 'run', 12: 'ski', 16: 'swim', 17: 'ride', 18: 'ride', 23: 'row', 53: 'run' }
function gpxSport(type, name) {
  if (type && /^\d+$/.test(type)) return STRAVA_TYPE[type] || 'other'
  if (type) return sportOf(type)
  return sportOfName(name) || 'other'
}
const TCX_SPORT = { running: 'run', biking: 'ride', other: 'other' }

/** 'gpx' or 'tcx' for the text of one of those files, else null. */
export function isTrackText(s) {
  const head = String(s || '').slice(0, 4096)
  if (/<gpx[\s>]/.test(head)) return 'gpx'
  if (/<TrainingCenterDatabase[\s>/]/.test(head)) return 'tcx'
  return null
}

const summary = (hrs) => {
  const xs = hrs.filter(v => v > 0)
  return xs.length ? { avg: Math.round(xs.reduce((a, b) => a + b, 0) / xs.length), max: hi(xs) } : null
}

function gpxSessions(s) {
  const out = []
  let skipped = 0
  for (const [trk] of s.matchAll(/<trk[\s>][\s\S]*?<\/trk>/g)) {
    const head = trk.split(/<trkseg[\s>]/)[0]
    const points = []
    for (const m of trk.matchAll(/<trkpt\s([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g)) {
      const lat = Number(attr(' ' + m[1], 'lat')), lon = Number(attr(' ' + m[1], 'lon'))
      const body = m[2] || ''
      points.push({ ll: Number.isFinite(lat) && Number.isFinite(lon) ? [lat, lon] : null, t: time(tag(body, 'time')), hr: hrOf(body) })
    }
    const times = points.map(p => p.t).filter(t => t != null)
    if (times.length < 2 || !(hi(times) > lo(times))) { skipped++; continue }
    let dist = 0, prev = null
    for (const p of points) { if (!p.ll) continue; if (prev) dist += metres(prev, p.ll); prev = p.ll }
    const start = lo(times)
    const name = tag(head, 'name')
    out.push({ start, durS: Math.round((hi(times) - start) / 1000), m: dist, hr: summary(points.map(p => p.hr)), sport: gpxSport(tag(head, 'type'), name), name })
  }
  return { out, skipped }
}

// The laps kept on the activity (lib/activities.js lapsOf, R12): two or more, at most LAPS_MAX,
// each its start after the session's, its time, distance, average heart rate and energy. TCX has
// no climb per lap.
function lapList(laps, start) {
  if (laps.length < 2 || laps.length > LAPS_MAX) return null
  return laps.map(l => ({
    ...(l.start != null ? { o: Math.round((l.start - start) / 1000) } : {}), s: Math.round(l.secs),
    ...(l.m > 0 ? { m: Math.round(l.m) } : {}), ...(l.avg > 0 ? { hr: Math.round(l.avg) } : {}), ...(l.kcal > 0 ? { kcal: Math.round(l.kcal) } : {}),
  }))
}

// The name the activity gives itself, when the writer put one there (some do, some do not). It
// sits in the activity element, before its laps.
function tcxName(body) {
  const head = body.split(/<(?:Lap|Training)\b/i)[0]
  const m = /<(?:\w+:)?name(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?name>/i.exec(head)
  return m ? text(m[1]) : null
}

function tcxSessions(s) {
  const out = []
  let skipped = 0
  for (const [, head, body] of s.matchAll(/<Activity(\s[^>]*)>([\s\S]*?)<\/Activity>/g)) {
    const laps = [...body.matchAll(/<Lap(\s[^>]*)>([\s\S]*?)<\/Lap>/g)].map(([, lh, lb]) => {
      const top = lb.replace(/<Track>[\s\S]*?<\/Track>/g, '')
      const val = name => { const m = new RegExp(`<${name}>\\s*<Value>\\s*([\\d.]+)`).exec(top); return m ? Number(m[1]) : null }
      return { start: time(attr(lh, 'StartTime')), secs: Number(tag(top, 'TotalTimeSeconds')) || 0, m: Number(tag(top, 'DistanceMeters')) || 0, kcal: Number(tag(top, 'Calories')) || 0, avg: val('AverageHeartRateBpm'), max: val('MaximumHeartRateBpm') }
    })
    const points = [...body.matchAll(/<Trackpoint>([\s\S]*?)<\/Trackpoint>/g)].map(([, b]) => ({ t: time(tag(b, 'Time')), m: Number(tag(b, 'DistanceMeters')), hr: hrOf(b) }))
    const start = time(tag(body, 'Id')) ?? laps.map(l => l.start).find(t => t != null) ?? points.map(p => p.t).find(t => t != null)
    let durS = laps.reduce((a, l) => a + l.secs, 0)
    if (!(durS > 0)) { const ts = points.map(p => p.t).filter(t => t != null); durS = ts.length > 1 ? (hi(ts) - lo(ts)) / 1000 : 0 }
    if (start == null || !(durS > 0)) { skipped++; continue }
    const lapM = laps.reduce((a, l) => a + l.m, 0)
    const m = lapM > 0 ? lapM : Math.max(0, hi(points.map(p => p.m).filter(Number.isFinite)))
    const timed = laps.filter(l => l.avg > 0 && l.secs > 0)
    const hr = timed.length
      ? { avg: Math.round(timed.reduce((a, l) => a + l.avg * l.secs, 0) / timed.reduce((a, l) => a + l.secs, 0)), ...(laps.some(l => l.max > 0) ? { max: hi(laps.map(l => l.max || 0)) } : {}) }
      : summary(points.map(p => p.hr))
    const kcal = laps.reduce((a, l) => a + l.kcal, 0)
    out.push({ start, durS: Math.round(durS), m, hr, kcal, laps: lapList(laps, start), sport: TCX_SPORT[String(attr(head, 'Sport') || '').toLowerCase()] || 'other', name: tcxName(body) })
  }
  return { out, skipped }
}

/**
 * The records of a GPX or TCX file's text: { records, skipped, source }, or { error: 'unrecognised' }
 * when it is neither. `name` the file's name (the sessions' title).
 */
export function trackRecords(input, { name = '' } = {}) {
  const s = String(input ?? '')
  const kind = isTrackText(s)
  if (!kind) return { error: 'unrecognised', records: [], skipped: 0, source: null }
  const { out, skipped } = kind === 'gpx' ? gpxSessions(s) : tcxSessions(s)
  const key = fingerprint(s)
  // The title (B13): the name the file gives itself when it has one, the file's name otherwise.
  // Display text only: trimmed, without control characters, at most TITLE_MAX characters.
  const fileTitle = activityTitle(String(name).replace(/\.(gpx|tcx)$/i, ''))
  const records = out.map((x, i) => {
    const title = activityTitle(x.name) || fileTitle
    return {
      kind: 'session', source: kind, id: 'i' + hashId(i ? `f|${key}|${i}` : `f|${key}`),
      start: x.start, durS: x.durS, sport: x.sport,
      ...(x.m > 0 ? { km: Math.round(x.m / 10) / 100 } : {}),
      ...(x.hr ? { hr: x.hr } : {}),
      ...(x.kcal > 0 ? { kcal: x.kcal } : {}),
      ...(x.laps ? { laps: x.laps } : {}),
      ...(title ? { title } : {}),
    }
  })
  return { records, skipped, source: kind }
}
