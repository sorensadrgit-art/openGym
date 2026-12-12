// N23 step 2: the FIT decoder, written from the published FIT protocol (lib/fit-decode.js). The
// files are made with lib/fit-export.js's encoder, or byte by byte where the encoder writes
// nothing of the kind (big-endian, compressed timestamps, developer fields).
import { describe, it, expect } from 'vitest'
import { decodeFit } from './fit-decode.js'
import { encodeFit, fitCrc } from './fit-export.js'

// A complete file around `data` (the records), with a 12-byte header and both CRCs.
function wrap(data) {
  const head = new Uint8Array(12)
  const v = new DataView(head.buffer)
  head[0] = 12; head[1] = 0x20
  v.setUint16(2, 2132, true)
  v.setUint32(4, data.length, true)
  head.set([0x2E, 0x46, 0x49, 0x54], 8)
  const file = new Uint8Array(12 + data.length + 2)
  file.set(head, 0); file.set(data, 12)
  const crc = fitCrc(file.subarray(0, 12 + data.length))
  file[file.length - 2] = crc & 0xFF; file[file.length - 1] = crc >> 8
  return file
}
const le16 = n => [n & 0xFF, n >> 8]
const le32 = n => [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, n >>> 24]

describe('decodeFit', () => {
  it('reads back what the encoder wrote, leaving out the fields not recorded', () => {
    const file = encodeFit([
      { global: 0, fields: [[0, 'enum', 4], [1, 'uint16', 1], [3, 'uint32z', 123456], [4, 'uint32', 1000]] },
      { global: 18, fields: [[2, 'uint32', 900], [9, 'uint32', 812345], [16, 'uint8', 151], [17, 'uint8', undefined]] },
      { global: 23, fields: [[27, 'string', 'Forerunner', 12]] },
    ])
    const { messages, error } = decodeFit(file)
    expect(error).toBeUndefined()
    expect(messages).toEqual([
      { global: 0, fields: { 0: 4, 1: 1, 3: 123456, 4: 1000 } },
      { global: 18, fields: { 2: 900, 9: 812345, 16: 151 } },
      { global: 23, fields: { 27: 'Forerunner' } },
    ])
  })

  it('reads a big-endian definition', () => {
    // def local 0, arch 1 (big-endian), global 20, one field: 7 (power) uint16
    const data = [0x40, 0, 1, 0, 20, 1, 7, 2, 0x84, 0x00, 0x01, 0x02]
    expect(decodeFit(wrap(data)).messages).toEqual([{ global: 20, fields: { 7: 258 } }])
  })

  it('works out a compressed timestamp from the last full one', () => {
    const data = [
      0x40, 0, 0, ...le16(20), 2, 253, 4, 0x86, 3, 1, 0x02,   // def 0: record, timestamp + heart rate
      0x00, ...le32(1000), 120,                             // t 1000, 120 bpm
      0x41, 0, 0, ...le16(20), 1, 3, 1, 0x02,                 // def 1: record, heart rate only
      0x80 | (1 << 5) | 13, 125,                            // compressed: offset 13 → t 1005
      0x80 | (1 << 5) | 2, 130,                             // offset 2 wraps past 31 → t 1026
    ]
    expect(decodeFit(wrap(data)).messages).toEqual([
      { global: 20, fields: { 253: 1000, 3: 120 } },
      { global: 20, fields: { 253: 1005, 3: 125 } },
      { global: 20, fields: { 253: 1026, 3: 130 } },
    ])
  })

  it('reads compressed records whose definition starts with the timestamp, which they leave out', () => {
    const data = [
      0x40, 0, 0, ...le16(20), 2, 253, 4, 0x86, 3, 1, 0x02,   // def 0: record, timestamp + heart rate
      0x00, ...le32(1000), 120,                             // t 1000
      0x80 | (0 << 5) | (1005 & 0x1F), 125,                 // compressed with def 0: no timestamp bytes
      0x80 | (0 << 5) | (1006 & 0x1F), 126,
    ]
    const { messages, error } = decodeFit(wrap(data))
    expect(error).toBeUndefined()
    expect(messages).toEqual([
      { global: 20, fields: { 253: 1000, 3: 120 } },
      { global: 20, fields: { 253: 1005, 3: 125 } },
      { global: 20, fields: { 253: 1006, 3: 126 } },
    ])
  })

  it('skips developer fields and reads on', () => {
    const data = [
      0x60 | 2, 0, 0, ...le16(20), 1, 3, 1, 0x02, 1, 0, 2, 0,  // def 2 with one 2-byte developer field
      0x02, 140, 0xAA, 0xBB,
      0x02, 141, 0xCC, 0xDD,
    ]
    expect(decodeFit(wrap(data)).messages.map(m => m.fields[3])).toEqual([140, 141])
  })

  it('reads an array field, without its unrecorded values', () => {
    const data = [0x40, 0, 0, ...le16(78), 1, 0, 6, 0x84, 0x00, ...le16(800), ...le16(810), 0xFF, 0xFF]
    expect(decodeFit(wrap(data)).messages[0].fields).toEqual({ 0: [800, 810] })
  })

  it('reads signed and floating point values', () => {
    const f = new DataView(new ArrayBuffer(4)); f.setFloat32(0, 1.5, true)
    const data = [0x40, 0, 0, ...le16(20), 2, 0, 4, 0x85, 2, 4, 0x88, 0x00, ...le32(0xFFFFFFFE), ...new Uint8Array(f.buffer)]
    expect(decodeFit(wrap(data)).messages[0].fields).toEqual({ 0: -2, 2: 1.5 })
  })

  it('keeps what it read from a cut-off file and says so', () => {
    const file = encodeFit([{ global: 20, fields: [[3, 'uint8', 120]] }, { global: 20, fields: [[3, 'uint8', 121]] }])
    const cut = decodeFit(file.slice(0, file.length - 4))
    expect(cut.messages.map(m => m.fields[3])).toEqual([120])
    expect(cut.error).toBe('truncated')
  })

  it('reads chained files one after the other', () => {
    const a = encodeFit([{ global: 20, fields: [[3, 'uint8', 100]] }])
    const b = encodeFit([{ global: 20, fields: [[3, 'uint8', 101]] }])
    const both = new Uint8Array(a.length + b.length); both.set(a); both.set(b, a.length)
    expect(decodeFit(both).messages.map(m => m.fields[3])).toEqual([100, 101])
  })

  it('says bytes that are not a FIT file are not one', () => {
    expect(decodeFit(new TextEncoder().encode('Date,Exercise\n')).error).toBe('unrecognised')
    expect(decodeFit(new Uint8Array(0)).error).toBe('unrecognised')
    expect(decodeFit(null).error).toBe('unrecognised')
  })

  it('stops on data for a local type that was never defined', () => {
    const data = [0x40, 0, 0, ...le16(20), 1, 3, 1, 0x02, 0x00, 120, 0x05, 1]
    const out = decodeFit(wrap(data))
    expect(out.messages.length).toBe(1)
    expect(out.error).toBe('corrupt')
  })
})
