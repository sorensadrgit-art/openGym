// Test helper: a zip built from the format (APPNOTE.TXT), with node's zlib for the deflate data.
// Its output was checked against Python's zipfile (stored and deflated entries, ZIP64 records).
import { deflateRawSync, crc32 } from 'node:zlib'

// A zip of `files` [{ name, data: Uint8Array|string, store? }]. zip64 writes the sizes and offsets
// in ZIP64 extra fields and a ZIP64 end record, as large exports do.
export function buildZip(files, { zip64 = false, comment = '' } = {}) {
  const enc = new TextEncoder()
  const chunks = [], central = []
  let off = 0
  const u16 = v => { const b = Buffer.alloc(2); b.writeUInt16LE(v); return b }
  const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b }
  const u64 = v => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b }
  for (const f of files) {
    const raw = Buffer.from(typeof f.data === 'string' ? enc.encode(f.data) : f.data)
    const data = f.store ? raw : deflateRawSync(raw)
    const name = Buffer.from(enc.encode(f.name))
    const crc = crc32(raw)
    const method = f.store ? 0 : 8
    const extra = zip64 ? Buffer.concat([u16(1), u16(16), u64(raw.length), u64(data.length)]) : Buffer.alloc(0)
    const local = Buffer.concat([u32(0x04034b50), u16(zip64 ? 45 : 20), u16(0x800), u16(method), u16(0), u16(0), u32(crc),
      u32(zip64 ? 0xffffffff : data.length), u32(zip64 ? 0xffffffff : raw.length), u16(name.length), u16(extra.length), name, extra])
    const cextra = zip64 ? Buffer.concat([u16(1), u16(24), u64(raw.length), u64(data.length), u64(off)]) : Buffer.alloc(0)
    central.push(Buffer.concat([u32(0x02014b50), u16(45), u16(zip64 ? 45 : 20), u16(0x800), u16(method), u16(0), u16(0), u32(crc),
      u32(zip64 ? 0xffffffff : data.length), u32(zip64 ? 0xffffffff : raw.length), u16(name.length), u16(cextra.length), u16(0),
      u16(0), u16(0), u32(0), u32(zip64 ? 0xffffffff : off), name, cextra]))
    chunks.push(local, data)
    off += local.length + data.length
  }
  const cd = Buffer.concat(central)
  const tail = []
  if (zip64) {
    const rec = Buffer.concat([u32(0x06064b50), u64(44), u16(45), u16(45), u32(0), u32(0), u64(files.length), u64(files.length), u64(cd.length), u64(off)])
    const loc = Buffer.concat([u32(0x07064b50), u32(0), u64(off + cd.length), u32(1)])
    tail.push(rec, loc)
  }
  const c = Buffer.from(enc.encode(comment))
  tail.push(Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(zip64 ? 0xffff : files.length), u16(zip64 ? 0xffff : files.length),
    u32(zip64 ? 0xffffffff : cd.length), u32(zip64 ? 0xffffffff : off), u16(c.length), c]))
  return new Uint8Array(Buffer.concat([...chunks, cd, ...tail]))
}

