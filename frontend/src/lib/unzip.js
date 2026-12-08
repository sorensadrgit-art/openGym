// Read one file out of a zip on this device (N23 step 7: the Health Connect export is a zip; an
// Apple Health export.zip can be read the same way). Written from the format (PKWARE APPNOTE.TXT):
// the central directory at the end, ZIP64 sizes and offsets, stored and deflated entries. The
// deflate data goes through the browser's DecompressionStream('deflate-raw'), so no dependency;
// browsers without it (Safari before 16.4) get canUnzip() === false and ask for the unzipped file.
// Only the parts of the file that are needed are read (Blob.slice), so a big export is never held
// whole.

const fail = (code, msg) => Object.assign(new Error(msg || code), { code, unzip: true })

export const isZip = bytes => !!bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4

export function canUnzip() {
  try { return typeof DecompressionStream === 'function' && !!new DecompressionStream('deflate-raw') } catch { return false }
}

const slice = async (blob, from, to) => new Uint8Array(await blob.slice(from, to).arrayBuffer())
const u64 = (dv, p) => dv.getUint32(p, true) + dv.getUint32(p + 4, true) * 4294967296

/** The entries of a zip: [{ name, method, size, csize, offset, flags }]. Rejects { code: 'notZip' }. */
export async function zipEntries(blob) {
  const len = blob.size
  // The end record is in the last 22 bytes plus a comment of up to 65535.
  const tailFrom = Math.max(0, len - 65557)
  const tail = await slice(blob, tailFrom, len)
  const tv = new DataView(tail.buffer)
  let e = -1
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tv.getUint32(i, true) === 0x06054b50 && i + 22 + tv.getUint16(i + 20, true) <= tail.length) { e = i; break }
  }
  if (e < 0) throw fail('notZip')
  let count = tv.getUint16(e + 10, true)
  let cdSize = tv.getUint32(e + 12, true)
  let cdOff = tv.getUint32(e + 16, true)
  if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) {
    // ZIP64: a locator just before the end record points at the ZIP64 end record.
    if (e < 20 || tv.getUint32(e - 20, true) !== 0x07064b50) throw fail('notZip', 'zip64 locator')
    const recAt = u64(tv, e - 12)
    const rec = await slice(blob, recAt, recAt + 56)
    const rv = new DataView(rec.buffer)
    if (rec.length < 56 || rv.getUint32(0, true) !== 0x06064b50) throw fail('notZip', 'zip64 record')
    count = u64(rv, 32); cdSize = u64(rv, 40); cdOff = u64(rv, 48)
  }
  if (cdOff + cdSize > len) throw fail('notZip', 'central directory')
  const cd = await slice(blob, cdOff, cdOff + cdSize)
  const cv = new DataView(cd.buffer)
  const utf8 = new TextDecoder()
  const latin = new TextDecoder('latin1')
  const out = []
  let p = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || cv.getUint32(p, true) !== 0x02014b50) throw fail('notZip', 'central entry')
    const flags = cv.getUint16(p + 8, true)
    const method = cv.getUint16(p + 10, true)
    let csize = cv.getUint32(p + 20, true)
    let size = cv.getUint32(p + 24, true)
    const nameLen = cv.getUint16(p + 28, true), extraLen = cv.getUint16(p + 30, true), commentLen = cv.getUint16(p + 32, true)
    let offset = cv.getUint32(p + 42, true)
    const nameBytes = cd.subarray(p + 46, p + 46 + nameLen)
    const name = (flags & 0x800 ? utf8 : latin).decode(nameBytes)
    // ZIP64 extra field (id 1): the 64-bit values, in this order, for the fields that are 0xffffffff.
    let x = p + 46 + nameLen
    const xEnd = x + extraLen
    while (x + 4 <= xEnd) {
      const id = cv.getUint16(x, true), sz = cv.getUint16(x + 2, true)
      if (id === 1) {
        let q = x + 4
        if (size === 0xffffffff) { size = u64(cv, q); q += 8 }
        if (csize === 0xffffffff) { csize = u64(cv, q); q += 8 }
        if (offset === 0xffffffff) { offset = u64(cv, q); q += 8 }
      }
      x += 4 + sz
    }
    if (!name.endsWith('/')) out.push({ name, method, size, csize, offset, flags })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

/** A ReadableStream of the entry's bytes. Rejects { code: 'zip' } where this browser cannot inflate. */
export async function entryStream(blob, entry) {
  if (entry.flags & 1) throw fail('unsupported', 'encrypted')
  if (entry.method !== 0 && entry.method !== 8) throw fail('unsupported', 'compression method ' + entry.method)
  const head = await slice(blob, entry.offset, entry.offset + 30)
  const hv = new DataView(head.buffer)
  if (head.length < 30 || hv.getUint32(0, true) !== 0x04034b50) throw fail('corrupt', 'local header')
  const start = entry.offset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true)
  if (start + entry.csize > blob.size) throw fail('corrupt', 'entry past the end')
  const raw = blob.slice(start, start + entry.csize).stream()
  if (entry.method === 0) return raw
  if (!canUnzip()) throw fail('zip')
  return raw.pipeThrough(new DecompressionStream('deflate-raw'))
}

/** The whole entry as bytes; checks its length. Rejects { code: 'corrupt' } on damaged data. */
export async function entryBytes(blob, entry) {
  const out = new Uint8Array(entry.size)
  let n = 0
  try {
    const reader = (await entryStream(blob, entry)).getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (n + value.length > out.length) throw fail('corrupt', 'longer than its size')
      out.set(value, n)
      n += value.length
    }
  } catch (e) {
    throw e.unzip ? e : fail('corrupt', e.message)
  }
  if (n !== entry.size) throw fail('corrupt', 'shorter than its size')
  return out
}
