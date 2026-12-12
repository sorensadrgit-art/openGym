// B13: a file collected from the upload address is named by its kind alone (".gpx"), so the
// session it becomes keeps the title the file itself gives it. The id is the file's fingerprint:
// unchanged, and the same file is never imported twice. A title the person changed is never
// overwritten by a later import.
import { describe, it, expect } from 'vitest'
import { collectInbox, inboxFile } from './activity-inbox.js'
import { readHealthFile } from './health-import.js'
import { importRecords } from './health-records.js'
import { activitiesOf } from './activities.js'
import { trackRecords } from './track-files.js'

// One track of two points half an hour apart, with the name the file gives itself.
const gpx = (name = 'Evening Run') => `<?xml version="1.0" encoding="UTF-8"?>
<gpx creator="test" version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>${name}</name><type>running</type><trkseg>
    <trkpt lat="47.0000" lon="8.5000"><time>2026-11-10T06:00:00Z</time></trkpt>
    <trkpt lat="47.0100" lon="8.5000"><time>2026-11-10T06:30:00Z</time></trkpt>
  </trkseg></trk>
</gpx>`

const profile = () => ({ unit: 'kg', workouts: [], bodyweight: [], measurements: [], activities: {}, vitals: {} })

// The real way in: the file is downloaded, named by its kind, read and saved into the profile.
const collect = async (text, S) => {
  const blob = new Blob([text])
  return collectInbox([{ id: 'f1', kind: 'gpx', size: blob.size, received: 1 }], {
    account: 'u1',
    currentAccount: () => 'u1',
    fetchFile: async () => blob,
    readFile: (b, f) => readHealthFile(inboxFile(b, f.kind)),
    save: records => { const r = importRecords(S, records); return { ok: true, n: r.activities, usable: r.usable } },
    flush: async () => true,
    remove: async () => {},
  })
}

describe('a run collected from the upload address (B13)', () => {
  it('keeps the title the file itself gives it', async () => {
    const S = profile()
    const res = await collect(gpx('Evening Run'), S)
    expect(res.imported).toBe(1)
    expect(activitiesOf(S)[0].title).toBe('Evening Run')
  })

  it('the id is the file\'s, not the title\'s: the same bytes under any name keep it', async () => {
    const S = profile()
    await collect(gpx('Evening Run'), S)
    const read = trackRecords(gpx('Evening Run'), { name: 'whatever.gpx' }).records[0]
    expect(activitiesOf(S)[0].id).toBe(read.id)
  })

  it('the same file twice is one entry', async () => {
    const S = profile()
    await collect(gpx('Evening Run'), S)
    const again = await collect(gpx('Evening Run'), S)
    expect(again.imported).toBe(0)
    expect(activitiesOf(S)).toHaveLength(1)
  })

  it('a title the person changed is never overwritten by a later import', async () => {
    const S = profile()
    await collect(gpx('Evening Run'), S)
    const [a] = activitiesOf(S)
    S.activities[a.id] = { ...S.activities[a.id], title: 'My run', _ts: 2 }
    await collect(gpx('Evening Run'), S)
    expect(activitiesOf(S)).toHaveLength(1)
    expect(activitiesOf(S)[0].title).toBe('My run')
  })
})
