// N23 step 7: reading one file out of a zip on the device (the Health Connect export is a zip).
// The zips come from __fixtures__/build-zip.js.
import { describe, it, expect } from 'vitest'
import { isZip, canUnzip, zipEntries, entryBytes, entryStream } from './unzip.js'
import { buildZip } from './__fixtures__/build-zip.js'

const asFile = (bytes, name = 'export.zip') => Object.assign(new Blob([bytes]), { name })
const text = u => new TextDecoder().decode(u)
const big = Uint8Array.from({ length: 300000 }, (_, i) => (i * 31 + (i >> 8)) & 255)

describe('unzip', () => {
  it('knows a zip by its first bytes', () => {
    expect(isZip(buildZip([{ name: 'a.txt', data: 'x' }]))).toBe(true)
    expect(isZip(new TextEncoder().encode('SQLite format 3'))).toBe(false)
    expect(canUnzip()).toBe(true)
  })

  it('lists the entries and reads stored and deflated ones back', async () => {
    const zip = asFile(buildZip([
      { name: 'health_connect_export.db', data: big },
      { name: 'notes/ä.txt', data: 'Grüße', store: true },
    ], { comment: 'made on a phone' }))
    const list = await zipEntries(zip)
    expect(list.map(e => [e.name, e.size])).toEqual([['health_connect_export.db', big.length], ['notes/ä.txt', 7]])
    expect(await entryBytes(zip, list[0])).toEqual(big)
    expect(text(await entryBytes(zip, list[1]))).toBe('Grüße')
  })

  it('reads ZIP64 sizes and offsets', async () => {
    const zip = asFile(buildZip([{ name: 'a.txt', data: 'first' }, { name: 'b.bin', data: big }], { zip64: true }))
    const list = await zipEntries(zip)
    expect(list.map(e => [e.name, e.size])).toEqual([['a.txt', 5], ['b.bin', big.length]])
    expect(await entryBytes(zip, list[1])).toEqual(big)
  })

  it('streams an entry for files too big to hold at once', async () => {
    const zip = asFile(buildZip([{ name: 'export.xml', data: '<HealthData>' + 'x'.repeat(200000) + '</HealthData>' }]))
    const [e] = await zipEntries(zip)
    const reader = (await entryStream(zip, e)).getReader()
    let n = 0, first = null
    for (;;) { const { done, value } = await reader.read(); if (done) break; first ??= value; n += value.length }
    expect(n).toBe(e.size)
    expect(text(first.subarray(0, 12))).toBe('<HealthData>')
  })

  it('says the file is not a zip, or that it is damaged', async () => {
    await expect(zipEntries(asFile(new TextEncoder().encode('just some text, no zip here')))).rejects.toMatchObject({ code: 'notZip' })
    const bytes = buildZip([{ name: 'a.bin', data: big }])
    const cut = asFile(bytes.slice(0, 2000))
    await expect(zipEntries(cut)).rejects.toMatchObject({ code: 'notZip' })
    const bad = bytes.slice()
    bad.fill(0, 100, 400) // inside the deflate data
    const list = await zipEntries(asFile(bad))
    await expect(entryBytes(asFile(bad), list[0])).rejects.toMatchObject({ code: 'corrupt' })
  })
})
