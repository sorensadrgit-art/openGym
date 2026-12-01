import { describe, it, expect, vi } from 'vitest'
import { Window } from 'happy-dom'
import { SportsLib } from '@sports-alliance/sports-lib'
import { fileProblem, previewActivityFile, activityFromPreview } from './addon-activity.js'
import { mergeImportedActivities, activitiesOf } from './activities.js'

const gpx = '<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Walk</name><trkseg><trkpt lat="40.0" lon="-74.0"><time>2026-11-10T10:00:00Z</time></trkpt><trkpt lat="40.005" lon="-74.0"><time>2026-11-10T10:10:00Z</time></trkpt></trkseg></trk></gpx>'

describe('local activity preview', () => {
  it('rejects other file types and over-sized inputs before reading the bytes', async () => {
    expect(fileProblem({ name: 'hack.html', size: 10 })).toMatch(/GPX/)
    expect(fileProblem({ name: 'x.fit', size: 20 * 1024 * 1024 })).toMatch(/15 MB/)
    const text = vi.fn()
    await expect(previewActivityFile({ name: 'bad.txt', size: 99, text })).rejects.toThrow(/GPX/)
    expect(text).not.toHaveBeenCalled()
  })

  it('parses a real GPX file without uploading it and produces honest units', async () => {
    const file = { name: 'morning.gpx', size: gpx.length, text: async () => gpx }
    const result = await previewActivityFile(file, {
      loadLibrary: async () => ({ SportsLib }), DOMParserCtor: (new Window()).DOMParser
    })
    expect(result.kind).toBe('GPX')
    expect(result.distanceKm).toBeCloseTo(0.56, 1)
    expect(result.durationMinutes).toBe(10)
    expect(result.filename).toBe('morning.gpx')
    expect(result.localOnly).toBe(true)
    // sports-lib GPX has no getStartDate; the first trackpoint time is the start.
    expect(result.startedAt).toBe(Date.parse('2026-11-10T10:00:00Z'))
    const rec = activityFromPreview(result, { timeZone: 'UTC' })
    expect(rec.d).toBe('2026-11-10')
    expect(rec.at).toBe(Date.parse('2026-11-10T10:00:00Z'))
  })

  it('passes TCX and FIT to their appropriate library importers', async () => {
    const event = { getFirstActivity: () => ({
      getDistance: () => ({ getValue: () => 1000 }),
      getDuration: () => ({ getValue: () => 120 })
    }) }
    const imports = { importFromTCX: vi.fn(async () => event), importFromFit: vi.fn(async () => event) }
    const opts = { loadLibrary: async () => ({ SportsLib: imports }), DOMParserCtor: (new Window()).DOMParser }
    const tcx = await previewActivityFile({ name: 'trip.tcx', size: 20, text: async () => '<TrainingCenterDatabase />' }, opts)
    expect(tcx.durationMinutes).toBe(2)
    expect(imports.importFromTCX).toHaveBeenCalledTimes(1)
    const fit = await previewActivityFile({ name: 'watch.fit', size: 10, arrayBuffer: async () => new ArrayBuffer(10) }, opts)
    expect(fit.distanceKm).toBe(1)
    expect(imports.importFromFit).toHaveBeenCalledTimes(1)
  })
})

describe('importing a previewed activity into S.activities (ADR 0001/0002)', () => {
  const preview = over => ({ kind: 'FIT', filename: 'watch.fit', distanceM: 5000, durationS: 1800, startedAt: Date.parse('2026-11-10T10:00:00Z'), sport: 'run', distanceKm: 5, durationMinutes: 30, localOnly: true, ...over })

  it('extracts sport and start date from the library activity', async () => {
    const event = { getFirstActivity: () => ({
      getDistance: () => ({ getValue: () => 5000 }),
      getDuration: () => ({ getValue: () => 1800 }),
      getSport: () => 'Running',
      getStartDate: () => new Date('2026-11-10T10:00:00Z'),
    }) }
    const opts = { loadLibrary: async () => ({ SportsLib: { importFromFit: async () => event } }), DOMParserCtor: (new Window()).DOMParser }
    const r = await previewActivityFile({ name: 'watch.fit', size: 10, arrayBuffer: async () => new ArrayBuffer(10) }, opts)
    expect(r.sport).toBe('run')
    expect(r.startedAt).toBe(Date.parse('2026-11-10T10:00:00Z'))
    expect(r.durationS).toBe(1800)
    expect(r.distanceM).toBe(5000)
  })

  it('builds a valid import record with a stable id and src import', () => {
    const a = activityFromPreview(preview(), { timeZone: 'UTC' })
    expect(a).toMatchObject({ d: '2026-11-10', sport: 'run', min: 30, km: 5, src: 'import', title: 'watch' })
    expect(a.id).toMatch(/^i/)
    expect(a.at).toBe(Date.parse('2026-11-10T10:00:00Z'))
  })

  it('the same file yields the same id (re-import never duplicates)', () => {
    const a = activityFromPreview(preview(), { timeZone: 'UTC' })
    const b = activityFromPreview(preview(), { timeZone: 'UTC' })
    expect(a.id).toBe(b.id)
    const S = {}
    expect(mergeImportedActivities(S, [a])).toBe(1)
    expect(mergeImportedActivities(S, [b])).toBe(0)
    expect(activitiesOf(S)).toHaveLength(1)
  })

  it('an unknown sport is other, never a silent guess', () => {
    const a = activityFromPreview(preview({ sport: 'underwater-basket-weaving' }), { timeZone: 'UTC' })
    expect(a.sport).toBe('other')
  })

  it('no usable duration means no record', () => {
    expect(activityFromPreview(preview({ durationS: 0 }), { timeZone: 'UTC' })).toBe(null)
    expect(activityFromPreview(null)).toBe(null)
    expect(activityFromPreview(preview({ durationS: 20 }), { timeZone: 'UTC' })).toBe(null)   // rounds to 0 min
  })

  it('walking is other, not a guessed hike', async () => {
    const event = { getFirstActivity: () => ({
      getDistance: () => ({ getValue: () => 1000 }),
      getDuration: () => ({ getValue: () => 1800 }),
      getSport: () => 'Walking',
    }) }
    const opts = { loadLibrary: async () => ({ SportsLib: { importFromFit: async () => event } }), DOMParserCtor: (new Window()).DOMParser }
    const r = await previewActivityFile({ name: 'walk.fit', size: 10, arrayBuffer: async () => new ArrayBuffer(10) }, opts)
    expect(r.sport).toBe('other')
  })

  it('a removed activity is not brought back by re-import', () => {
    const a = activityFromPreview(preview(), { timeZone: 'UTC' })
    const S = {}
    mergeImportedActivities(S, [a])
    S.activities[a.id] = { _ts: Date.now() }   // a stamped removal, the way History deletes
    expect(mergeImportedActivities(S, [a])).toBe(0)
    expect(activitiesOf(S)).toHaveLength(0)
  })
})
