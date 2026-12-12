// B13: a FIT file carries no activity name of its own (the profile has no field for one), so a
// session keeps the title the file name gives it, as it always did. The id is the file's
// fingerprint, whatever the file is called.
import { describe, it, expect } from 'vitest'
import { encodeFit, fitTime } from './fit-export.js'
import { fitRecords } from './fit-health.js'

const T0 = Date.UTC(2026, 10, 1, 7, 0)
const fileId = () => ({ global: 0, fields: [[0, 'enum', 4], [1, 'uint16', 1], [2, 'uint16', 3415], [3, 'uint32z', 99], [4, 'uint32', fitTime(T0)]] })

// A run of half an hour, the way a watch closes one.
const runFile = () => encodeFit([
  fileId(),
  { global: 18, fields: [[253, 'uint32', fitTime(T0) + 1800], [2, 'uint32', fitTime(T0)], [5, 'enum', 1], [6, 'enum', 0], [7, 'uint32', 1800000], [8, 'uint32', 1800000], [9, 'uint32', 100000]] },
])

describe('the title of a FIT session (B13)', () => {
  it('the file name is the title: a FIT file has no name of its own to read', () => {
    expect(fitRecords(runFile(), { name: 'Morning run.fit' }).records[0].title).toBe('Morning run')
  })

  it('no file name: no title, so the sport label shows', () => {
    expect(fitRecords(runFile(), { name: '.fit' }).records[0]).not.toHaveProperty('title')
  })

  it('the id comes from the file, not from its name', () => {
    expect(fitRecords(runFile(), { name: 'a.fit' }).records[0].id).toBe(fitRecords(runFile(), { name: 'b.fit' }).records[0].id)
  })
})
