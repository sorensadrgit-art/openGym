// N23 step 3: GPX and TCX activity files as health records (lib/track-files.js). Synthetic files
// in the shapes Garmin Connect, Strava and others export; real ones are the acceptance test (D17).
import { describe, it, expect, afterEach } from 'vitest'
import { Window } from 'happy-dom'
import { SportsLib } from '@sports-alliance/sports-lib'
import { trackRecords, isTrackText } from './track-files.js'
import { activityFromPreview, sportOf } from './addon-activity.js'
import { legacyPreviewActivityFile } from './legacy-activity-preview.js'
import { importRecords } from './health-records.js'

const TZ = process.env.TZ
afterEach(() => { process.env.TZ = TZ })

// A 30-minute run going north, a point a minute, ~185 m a minute, with Garmin's heart rate extension.
function gpx({ type = 'running', hr = true, points = 31, name = 'Morning Run', extraTrk = '' } = {}) {
  const pts = Array.from({ length: points }, (_, i) => {
    const t = new Date(Date.UTC(2026, 10, 10, 6, i)).toISOString()
    const ext = hr ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${140 + (i % 10)}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : ''
    return `<trkpt lat="${(47 + i * 0.00166).toFixed(5)}" lon="8.5"><ele>400</ele><time>${t}</time>${ext}</trkpt>`
  }).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx creator="Garmin Connect" version="1.1" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <metadata><time>2026-11-10T06:00:00.000Z</time></metadata>
  <trk><name>${name}</name>${type ? `<type>${type}</type>` : ''}<trkseg>
${pts}
  </trkseg></trk>${extraTrk}
</gpx>`
}

// A 45-minute ride in two laps, as Garmin Connect exports TCX.
function tcx({ sport = 'Biking', lapHr = true } = {}) {
  const tp = (min, dist, hr) => `<Trackpoint><Time>${new Date(Date.UTC(2026, 10, 11, 17, min)).toISOString()}</Time><DistanceMeters>${dist}</DistanceMeters>${hr ? `<HeartRateBpm><Value>${hr}</Value></HeartRateBpm>` : ''}</Trackpoint>`
  const lap = (start, secs, dist, kcal, avg, max, pts) => `<Lap StartTime="${new Date(Date.UTC(2026, 10, 11, 17, start)).toISOString()}">
      <TotalTimeSeconds>${secs}</TotalTimeSeconds><DistanceMeters>${dist}</DistanceMeters><Calories>${kcal}</Calories>
      ${lapHr ? `<AverageHeartRateBpm><Value>${avg}</Value></AverageHeartRateBpm><MaximumHeartRateBpm><Value>${max}</Value></MaximumHeartRateBpm>` : ''}
      <Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>${pts}</Track></Lap>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
  <Activities><Activity Sport="${sport}"><Id>2026-11-11T17:00:00.000Z</Id>
    ${lap(0, 1500, 10000, 300, 130, 150, tp(0, 0, 120) + tp(25, 10000, 140))}
    ${lap(25, 1200, 8500, 250, 150, 172, tp(25, 10000, 145) + tp(45, 18500, 160))}
  </Activity></Activities>
</TrainingCenterDatabase>`
}

describe('GPX', () => {
  it('a run: start, duration, distance and heart rate', () => {
    const { records, source } = trackRecords(gpx(), { name: 'run.gpx' })
    expect(source).toBe('gpx')
    expect(records).toHaveLength(1)
    const [r] = records
    expect(r).toMatchObject({ kind: 'session', source: 'gpx', sport: 'run', start: Date.UTC(2026, 10, 10, 6, 0), durS: 1800, hr: { avg: 144, max: 149 }, title: 'Morning Run' })
    expect(r.km).toBeCloseTo(5.54, 1)
  })

  it('reads the sport from its type, a number Strava writes, or the track name', () => {
    expect(trackRecords(gpx({ type: 'cycling' })).records[0].sport).toBe('ride')
    expect(trackRecords(gpx({ type: '1' })).records[0].sport).toBe('ride')
    expect(trackRecords(gpx({ type: '', name: 'Lunch Swim' })).records[0].sport).toBe('swim')
    expect(trackRecords(gpx({ type: 'walking' })).records[0].sport).toBe('other')
  })

  it('names every Strava type number the sport the Addons importer gave it', async () => {
    const { StravaGPXTypes } = await import('@sports-alliance/sports-lib')
    for (const [n, type] of StravaGPXTypes.map) {
      expect([n, trackRecords(gpx({ type: String(n) })).records[0].sport]).toEqual([n, sportOf(type)])
    }
  })

  it('has no laps: GPX does not record them (R12)', () => {
    expect(trackRecords(gpx()).records[0]).not.toHaveProperty('laps')
  })

  it('a track with no heart rate has none', () => {
    expect(trackRecords(gpx({ hr: false })).records[0].hr).toBeUndefined()
  })

  it('a second track is its own session with its own id', () => {
    const second = `<trk><name>Cool down</name><type>running</type><trkseg><trkpt lat="47.1" lon="8.5"><time>2026-11-10T07:00:00Z</time></trkpt><trkpt lat="47.101" lon="8.5"><time>2026-11-10T07:10:00Z</time></trkpt></trkseg></trk>`
    const { records } = trackRecords(gpx({ extraTrk: second }))
    expect(records).toHaveLength(2)
    expect(records[0].id).not.toBe(records[1].id)
  })

  it('a long recording reads (150,000 points, past what a spread into Math.max can take)', () => {
    const [r] = trackRecords(gpx({ points: 150000 })).records
    expect(r).toMatchObject({ kind: 'session', start: Date.UTC(2026, 10, 10, 6, 0), durS: 149999 * 60, hr: { max: 149 } })
  })

  it('a long TCX with no lap distance reads its distance off the trackpoints (150,000 of them)', () => {
    const t0 = Date.UTC(2026, 10, 10, 6, 0)
    const pts = Array.from({ length: 150000 }, (_, i) => `<Trackpoint><Time>${new Date(t0 + i * 100).toISOString()}</Time><DistanceMeters>${i / 10}</DistanceMeters></Trackpoint>`).join('')
    const tcx = `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Running"><Id>${new Date(t0).toISOString()}</Id><Lap StartTime="${new Date(t0).toISOString()}"><Track>${pts}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`
    const [r] = trackRecords(tcx).records
    expect(r).toMatchObject({ kind: 'session', start: t0, km: 15 })
  })

  it('a route with no times is not a session', () => {
    const route = '<gpx version="1.1"><trk><trkseg><trkpt lat="1" lon="1"></trkpt><trkpt lat="1.1" lon="1"></trkpt></trkseg></trk></gpx>'
    expect(trackRecords(route)).toMatchObject({ records: [], skipped: 1 })
  })
})

describe('TCX', () => {
  it('a ride over two laps: their time, distance, energy and heart rate', () => {
    const { records, source } = trackRecords(tcx(), { name: 'ride.tcx' })
    expect(source).toBe('tcx')
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ kind: 'session', source: 'tcx', sport: 'ride', start: Date.UTC(2026, 10, 11, 17, 0), durS: 2700, km: 18.5, kcal: 550, hr: { avg: 139, max: 172 } })
  })

  it('works out the heart rate from the track points when the laps have none', () => {
    expect(trackRecords(tcx({ lapHr: false })).records[0].hr).toEqual({ avg: 141, max: 160 })
  })

  it('keeps each lap: its start in the session, length, distance, heart rate and energy (R12)', () => {
    expect(trackRecords(tcx()).records[0].laps).toEqual([
      { o: 0, s: 1500, m: 10000, hr: 130, kcal: 300 },
      { o: 1500, s: 1200, m: 8500, hr: 150, kcal: 250 },
    ])
    expect(trackRecords(tcx({ lapHr: false })).records[0].laps).toEqual([
      { o: 0, s: 1500, m: 10000, kcal: 300 },
      { o: 1500, s: 1200, m: 8500, kcal: 250 },
    ])
  })

  it('one lap is the session itself: no laps', () => {
    const one = tcx().replace(/<Lap StartTime="2026-11-11T17:25[\s\S]*?<\/Lap>/, '')
    const [r] = trackRecords(one).records
    expect(r.durS).toBe(1500)
    expect(r).not.toHaveProperty('laps')
  })

  it('a file with more laps than an activity keeps has none (R12)', () => {
    const lap = i => `<Lap StartTime="${new Date(Date.UTC(2026, 10, 11, 17, 0, i * 60)).toISOString()}"><TotalTimeSeconds>60</TotalTimeSeconds><DistanceMeters>250</DistanceMeters></Lap>`
    const many = `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Running"><Id>2026-11-11T17:00:00Z</Id>${Array.from({ length: 51 }, (_, i) => lap(i)).join('')}</Activity></Activities></TrainingCenterDatabase>`
    const [r] = trackRecords(many).records
    expect(r).toMatchObject({ durS: 51 * 60, km: 12.75 })
    expect(r).not.toHaveProperty('laps')
  })

  it('maps the sport, Other included', () => {
    expect(trackRecords(tcx({ sport: 'Running' })).records[0].sport).toBe('run')
    expect(trackRecords(tcx({ sport: 'Other' })).records[0].sport).toBe('other')
  })
})

describe('telling the files apart', () => {
  it('knows GPX and TCX text', () => {
    expect(isTrackText(gpx())).toBe('gpx')
    expect(isTrackText(tcx())).toBe('tcx')
    expect(isTrackText('Date,Weight\n')).toBe(null)
    expect(trackRecords('Date,Weight\n')).toMatchObject({ error: 'unrecognised', records: [] })
  })
})

describe('the same file the Addons importer took before N23', () => {
  const before = async (text, name) => activityFromPreview(await legacyPreviewActivityFile(
    { name, size: text.length, text: async () => text },
    { loadLibrary: async () => ({ SportsLib }), DOMParserCtor: (new Window()).DOMParser },
  ))
  const S0 = () => ({ unit: 'kg', workouts: [], bodyweight: [], measurements: [], activities: {}, vitals: {} })

  // The title is display text: since B13 the reader prefers the name the file gives itself (the
  // GPX track's name), so it is no longer the file's name the old importer had to use. The id is
  // what keeps the file one entry, and it is the same one.
  for (const [kind, text, name, title] of [['GPX', gpx(), 'Morning run.gpx', 'Morning Run'], ['TCX', tcx({ sport: 'Running' }), 'Evening.tcx', 'Evening']]) {
    it(`${kind}: the same id, day, start, sport and minutes, the distance within 50 m`, async () => {
      process.env.TZ = 'Europe/Zurich'
      const old = await before(text, name)
      const S = S0()
      importRecords(S, trackRecords(text, { name }).records, { now: 1 })
      const now = S.activities[old.id]
      expect(now).toBeTruthy()
      expect({ d: now.d, at: now.at, sport: now.sport, min: now.min, title: now.title }).toEqual({ d: old.d, at: old.at, sport: old.sport, min: old.min, title })
      expect(Math.abs(now.km - old.km)).toBeLessThan(0.05)
    })
  }
})
