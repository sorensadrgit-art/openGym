// B13: an embedded GPX/TCX activity name is the session's title. It is stranger text than the
// person's own (it comes from a file), so it is display text only: trimmed, clamped, and never
// anything but text. The file name is next, the localized sport label last. The id never changes.
import { describe, it, expect } from 'vitest'
import { trackRecords } from './track-files.js'

// One track of two points half an hour apart, the shape Garmin Connect and Strava write.
const gpx = (name = 'Morning Run') => `<?xml version="1.0" encoding="UTF-8"?>
<gpx creator="test" version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>${name === null ? '' : `<name>${name}</name>`}<type>running</type><trkseg>
    <trkpt lat="47.0000" lon="8.5000"><time>2026-11-10T06:00:00Z</time></trkpt>
    <trkpt lat="47.0100" lon="8.5000"><time>2026-11-10T06:30:00Z</time></trkpt>
  </trkseg></trk>
</gpx>`

// One activity of one lap, the shape Garmin Connect writes for a TCX. The name is a child of the
// activity, before its laps.
const tcx = (name = null) => `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities><Activity Sport="Running"><Id>2026-11-11T17:00:00.000Z</Id>${name === null ? '' : `<Name>${name}</Name>`}
    <Lap StartTime="2026-11-11T17:00:00.000Z"><TotalTimeSeconds>1500</TotalTimeSeconds><DistanceMeters>10000</DistanceMeters><Calories>300</Calories></Lap>
  </Activity></Activities>
</TrainingCenterDatabase>`

describe('the title of an imported track (B13)', () => {
  it('a GPX track name is the title', () => {
    expect(trackRecords(gpx(), { name: 'run.gpx' }).records[0].title).toBe('Morning Run')
  })

  it('a TCX activity name is the title', () => {
    expect(trackRecords(tcx('Evening Ride'), { name: 'ride.tcx' }).records[0].title).toBe('Evening Ride')
  })

  it('no name: the file name is the title', () => {
    expect(trackRecords(gpx(null), { name: 'run.gpx' }).records[0].title).toBe('run')
    expect(trackRecords(tcx(), { name: 'ride.tcx' }).records[0].title).toBe('ride')
  })

  it('a name of only spaces is no name: the file name is the title', () => {
    expect(trackRecords(gpx('   '), { name: 'run.gpx' }).records[0].title).toBe('run')
  })

  it('no name and no file name: no title at all, so the sport label shows', () => {
    expect(trackRecords(gpx(null), { name: '' }).records[0]).not.toHaveProperty('title')
    expect(trackRecords(tcx(), { name: '' }).records[0]).not.toHaveProperty('title')
  })

  it('a long name is clamped to 80 characters', () => {
    expect(trackRecords(gpx('x'.repeat(300)), { name: 'run.gpx' }).records[0].title).toHaveLength(80)
    expect(trackRecords(tcx('x'.repeat(300)), { name: 'ride.tcx' }).records[0].title).toHaveLength(80)
  })

  it('control characters are out of the title', () => {
    expect(trackRecords(gpx('Morning\u0000Run'), { name: 'run.gpx' }).records[0].title).toBe('Morning Run')
    expect(trackRecords(tcx('Evening\nRide'), { name: 'ride.tcx' }).records[0].title).toBe('Evening Ride')
  })

  it('the name is kept as text, markup and all: it is shown, never run', () => {
    expect(trackRecords(gpx('<script>alert(1)</script>'), { name: 'run.gpx' }).records[0].title).toBe('<script>alert(1)</script>')
  })

  it('the id comes from the file, not from the title: the same bytes under another name keep it', () => {
    const a = trackRecords(gpx(), { name: 'run.gpx' }).records[0]
    const b = trackRecords(gpx(), { name: '.gpx' }).records[0]
    expect(b.id).toBe(a.id)
  })

  it('two tracks keep their own names', () => {
    const second = '<trk><name>Cool down</name><type>running</type><trkseg><trkpt lat="47.1000" lon="8.5000"><time>2026-11-10T07:00:00Z</time></trkpt><trkpt lat="47.1010" lon="8.5000"><time>2026-11-10T07:10:00Z</time></trkpt></trkseg></trk>'
    const { records } = trackRecords(gpx().replace('</trk>', '</trk>' + second))
    expect(records.map(r => r.title)).toEqual(['Morning Run', 'Cool down'])
  })
})
