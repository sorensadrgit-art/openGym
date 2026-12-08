// A FIT file decoder (N23), written from the published FIT protocol description (the FIT SDK's
// "Flexible and Interoperable Data Transfer Protocol"): no dependency, nothing copied from a
// parser. It turns the bytes into a list of messages, each its global message number and its
// fields by field number, the raw values unscaled; what a message means (which field is the heart
// rate, what scale the distance has) is lib/fit-health.js's business.
//
//   decodeFit(bytes) → { messages: [{ global, fields: { [num]: value } }], error? }
//
// The container: a 12- or 14-byte header (its size, the protocol and profile versions, the size of
// the records, ".FIT"), then the records, then a CRC. Several files may follow one another (a
// chained file). A record starts with one header byte:
//
//   bit 7 set     a data message with a compressed timestamp: bits 5-6 its local type, bits 0-4
//                 the low five bits of the seconds since the last full timestamp (field 253)
//   bit 6 set     a definition: bit 5 says developer fields follow; bits 0-3 the local type it defines
//   otherwise     a data message of local type bits 0-3
//
// A definition gives the architecture (0 little-endian, 1 big), the global message number, and per
// field its number, size in bytes and base type; then, with bit 5, per developer field its number,
// size and developer index. A data message is its fields in that order. Developer fields are
// skipped. A value equal to its base type's "invalid" is a field not recorded and is left out; an
// array keeps its recorded values. The CRCs are not checked: a watch file with a bad one is still
// worth reading, and nothing here trusts a value beyond its plausible range anyway.
//
// `error` is 'unrecognised' (not a FIT file), 'truncated' (the file ends inside its records: what
// came before is kept) or 'corrupt' (a data message for a local type never defined: the rest of
// that file cannot be read).

// Base type number (the low 5 bits of the base type byte): [size, signed, invalid, kind].
const BASE = {
  0: [1, false, 0xFF], 1: [1, true, 0x7F], 2: [1, false, 0xFF], 3: [2, true, 0x7FFF], 4: [2, false, 0xFFFF],
  5: [4, true, 0x7FFFFFFF], 6: [4, false, 0xFFFFFFFF], 7: [1, false, null, 'string'], 8: [4, false, null, 'float'],
  9: [8, false, null, 'float'], 10: [1, false, 0], 11: [2, false, 0], 12: [4, false, 0], 13: [1, false, 0xFF],
  14: [8, true, null, 'int64'], 15: [8, false, null, 'int64'], 16: [8, false, null, 'int64'],
}
const TIMESTAMP = 253

/** Whether the bytes at `at` start a FIT file header. */
function headerAt(b, at) {
  if (b.length - at < 12) return null
  const size = b[at]
  if (size < 12 || String.fromCharCode(b[at + 8], b[at + 9], b[at + 10], b[at + 11]) !== '.FIT') return null
  const dataSize = (b[at + 4] | (b[at + 5] << 8) | (b[at + 6] << 16) | (b[at + 7] << 24)) >>> 0
  return { size, dataSize }
}

const utf8 = typeof TextDecoder === 'function' ? new TextDecoder() : null

// One value of base type `bt` at `at`, or undefined when it is the invalid value.
function readOne(view, at, bt, little) {
  const [size, signed, invalid, kind] = BASE[bt]
  if (kind === 'float') {
    const bits = size === 4 ? view.getUint32(at, little) : null
    if (bits === 0xFFFFFFFF) return undefined
    const v = size === 4 ? view.getFloat32(at, little) : view.getFloat64(at, little)
    return Number.isFinite(v) ? v : undefined
  }
  if (kind === 'int64') {
    const v = signed ? view.getBigInt64(at, little) : view.getBigUint64(at, little)
    const n = Number(v)
    if (bt === 14 && v === 0x7FFFFFFFFFFFFFFFn) return undefined
    if (bt === 15 && v === 0xFFFFFFFFFFFFFFFFn) return undefined
    if (bt === 16 && v === 0n) return undefined
    return n
  }
  const v = size === 1 ? (signed ? view.getInt8(at) : view.getUint8(at))
    : size === 2 ? (signed ? view.getInt16(at, little) : view.getUint16(at, little))
      : signed ? view.getInt32(at, little) : view.getUint32(at, little)
  const raw = size === 1 ? view.getUint8(at) : size === 2 ? view.getUint16(at, little) : view.getUint32(at, little)
  return raw === invalid ? undefined : v
}

// A field's value: a number, a string, an array of numbers, or undefined when not recorded.
function readField(view, bytes, at, f, little) {
  const base = BASE[f.bt]
  if (!base) return undefined
  if (base[3] === 'string') {
    const raw = bytes.subarray(at, at + f.size)
    const z = raw.indexOf(0)
    const cut = raw.subarray(0, z < 0 ? raw.length : z)
    if (!cut.length) return undefined
    return utf8 ? utf8.decode(cut) : String.fromCharCode(...cut)
  }
  const width = base[0]
  if (f.size < width || f.size % width) return undefined
  if (f.size === width) return readOne(view, at, f.bt, little)
  const out = []
  for (let i = 0; i < f.size; i += width) {
    const v = readOne(view, at + i, f.bt, little)
    if (v !== undefined) out.push(v)
  }
  return out.length ? out : undefined
}

/** The messages of a FIT file (see the header). */
export function decodeFit(input) {
  const bytes = input instanceof Uint8Array ? input : input instanceof ArrayBuffer ? new Uint8Array(input) : ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : null
  if (!bytes || !headerAt(bytes, 0)) return { messages: [], error: 'unrecognised' }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const messages = []
  let at = 0
  while (true) {
    const h = headerAt(bytes, at)
    if (!h) break
    const start = at + h.size
    const end = start + h.dataSize
    const stop = Math.min(end, bytes.length)
    const defs = []
    let lastTs = null
    let p = start
    let error = null
    while (p < stop) {
      const head = bytes[p]
      if (head & 0x40 && !(head & 0x80)) {
        // A definition: reserved, architecture, global (2), field count, fields (3 each).
        if (p + 6 > stop) { error = 'truncated'; break }
        const little = bytes[p + 2] === 0
        const global = view.getUint16(p + 3, little)
        const n = bytes[p + 5]
        let q = p + 6
        const fields = []
        for (let i = 0; i < n; i++, q += 3) fields.push({ num: bytes[q], size: bytes[q + 1], bt: bytes[q + 2] & 0x1F })
        let devSize = 0
        if (head & 0x20) {
          const dn = bytes[q]
          q += 1
          for (let i = 0; i < dn; i++, q += 3) devSize += bytes[q + 1]
        }
        if (q > stop) { error = 'truncated'; break }
        defs[head & 0x0F] = { global, little, fields, devSize, size: fields.reduce((s, f) => s + f.size, 0) + devSize }
        p = q
        continue
      }
      const compressed = !!(head & 0x80)
      const local = compressed ? (head >> 5) & 0x03 : head & 0x0F
      const def = defs[local]
      if (!def) { error = 'corrupt'; break }
      // A compressed-timestamp record leaves out the timestamp field its definition may name
      // (the header carries it instead), so its payload is that much shorter.
      const list = compressed ? def.fields.filter(f => f.num !== TIMESTAMP) : def.fields
      const size = compressed ? def.devSize + list.reduce((s, f) => s + f.size, 0) : def.size
      if (p + 1 + size > stop) { error = 'truncated'; break }
      const fields = {}
      let q = p + 1
      for (const f of list) {
        if (q + f.size > bytes.length) break
        const v = readField(view, bytes, q, f, def.little)
        if (v !== undefined) fields[f.num] = v
        q += f.size
      }
      if (compressed && lastTs != null) {
        const offset = head & 0x1F
        lastTs = lastTs + ((offset - (lastTs & 0x1F)) & 0x1F)
        fields[TIMESTAMP] = lastTs
      } else if (typeof fields[TIMESTAMP] === 'number') lastTs = fields[TIMESTAMP]
      messages.push({ global: def.global, fields })
      p += 1 + size
    }
    if (!error && end > bytes.length) error = 'truncated'
    if (error) return { messages, error }
    at = end + 2
  }
  return { messages }
}
