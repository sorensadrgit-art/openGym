// Read-only SQLite reader, written from the published file format (sqlite.org/fileformat2.html),
// for the Health Connect and Gadgetbridge exports (N23 step 7, decision D14: no dependency).
// It walks table b-trees and decodes records; it never writes, runs SQL or reads the journal/WAL.
// Enough for exported databases: rowid tables, WITHOUT ROWID tables (an index b-tree: Gadgetbridge
// keys its sample tables that way), overflow pages, UTF-8 and UTF-16 text, columns added by ALTER
// TABLE. Not read: virtual tables.
// Integers beyond 2^53 come back as the nearest Number. A damaged file throws { code: 'corrupt' }
// rather than loop or read past the end.

const MAGIC = 'SQLite format 3\u0000'

const fail = (code, msg) => Object.assign(new Error(msg || code), { code })

export function isSqlite(bytes) {
  if (!bytes || bytes.length < 100) return false
  for (let i = 0; i < 16; i++) if (bytes[i] !== MAGIC.charCodeAt(i)) return false
  return true
}

/** Open a database held in memory. Returns { tableNames, has, columns, rootPage, rows }. */
export function openSqlite(bytes) {
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes)
  if (!isSqlite(bytes)) throw fail('notSqlite')
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const raw = dv.getUint16(16)
  const pageSize = raw === 1 ? 65536 : raw
  if (pageSize < 512 || pageSize > 65536 || (pageSize & (pageSize - 1))) throw fail('corrupt', 'page size')
  const usable = pageSize - bytes[20]
  if (usable < 480) throw fail('corrupt', 'reserved space')
  const enc = dv.getUint32(56)
  const decoder = new TextDecoder(enc === 2 ? 'utf-16le' : enc === 3 ? 'utf-16be' : 'utf-8')
  const pageCount = Math.floor(bytes.length / pageSize)

  const pageAt = n => {
    if (!(n >= 1 && n <= pageCount)) throw fail('corrupt', 'page ' + n + ' out of range')
    return (n - 1) * pageSize
  }

  // A varint at `p`: returns [value, length]. Nine bytes at most; the ninth uses all eight bits.
  const varint = p => {
    let v = 0
    for (let i = 0; i < 8; i++) {
      if (p + i >= bytes.length) throw fail('corrupt', 'varint')
      const b = bytes[p + i]
      v = v * 128 + (b & 0x7f)
      if (b < 0x80) return [v, i + 1]
    }
    if (p + 8 >= bytes.length) throw fail('corrupt', 'varint')
    return [v * 256 + bytes[p + 8], 9]
  }

  // The whole payload of a cell, joining its overflow pages when it has them. Table leaves and
  // index pages keep different amounts on the page.
  const payload = (p, size, index) => {
    const maxLocal = index ? Math.floor((usable - 12) * 64 / 255) - 23 : usable - 35
    if (size <= maxLocal) {
      if (p + size > bytes.length) throw fail('corrupt', 'cell')
      return bytes.subarray(p, p + size)
    }
    const minLocal = Math.floor((usable - 12) * 32 / 255) - 23
    let local = minLocal + ((size - minLocal) % (usable - 4))
    if (local > maxLocal) local = minLocal
    if (p + local + 4 > bytes.length) throw fail('corrupt', 'cell')
    const out = new Uint8Array(size)
    out.set(bytes.subarray(p, p + local))
    let got = local
    let next = dv.getUint32(p + local)
    const seen = new Set()
    while (got < size) {
      if (seen.has(next)) throw fail('corrupt', 'overflow loop')
      seen.add(next)
      const at = pageAt(next)
      const take = Math.min(usable - 4, size - got)
      out.set(bytes.subarray(at + 4, at + 4 + take), got)
      got += take
      next = dv.getUint32(at)
    }
    return out
  }

  // Decode a record. `want` is a list of column indexes to decode (null: all). Returns an array
  // indexed by column; columns past the record's end (added later) are left undefined.
  const record = (rec, want) => {
    const rv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength)
    let hp = 0
    const vint = () => {
      let v = 0
      for (let i = 0; i < 9; i++) {
        if (hp >= rec.length) throw fail('corrupt', 'record header')
        const b = rec[hp++]
        if (i === 8) return v * 256 + b
        v = v * 128 + (b & 0x7f)
        if (b < 0x80) return v
      }
      return v
    }
    const headerSize = vint()
    if (headerSize > rec.length) throw fail('corrupt', 'record header')
    const out = []
    let body = headerSize
    let col = 0
    const need = want ? new Set(want) : null
    while (hp < headerSize) {
      const t = vint()
      const len = t >= 12 ? (t - 12) >> 1 : t <= 4 ? t : t === 5 ? 6 : t === 6 || t === 7 ? 8 : 0
      if (body + len > rec.length) throw fail('corrupt', 'record body')
      if (!need || need.has(col)) out[col] = value(rec, rv, t, body, len)
      body += len
      col++
    }
    return out
  }
  const value = (rec, rv, t, p, len) => {
    switch (t) {
      case 0: return null
      case 1: return rv.getInt8(p)
      case 2: return rv.getInt16(p)
      case 3: return (rv.getInt8(p) * 65536) + rv.getUint16(p + 1)
      case 4: return rv.getInt32(p)
      case 5: return rv.getInt16(p) * 4294967296 + rv.getUint32(p + 2)
      case 6: return Number(rv.getBigInt64(p))
      case 7: return rv.getFloat64(p)
      case 8: return 0
      case 9: return 1
      default:
        if (t < 12) throw fail('corrupt', 'serial type ' + t)
        return t & 1 ? decoder.decode(rec.subarray(p, p + len)) : rec.slice(p, p + len)
    }
  }

  // Every row of the b-tree rooted at `root`: yields [rowid, payload], in row id order for a table
  // b-tree. An index b-tree (WITHOUT ROWID) yields [null, payload] in key order; its inner pages
  // hold entries of their own, read between their children.
  function* walk(root) {
    const stack = [root]
    const seen = new Set()
    while (stack.length) {
      const n = stack.pop()
      if (typeof n !== 'number') { yield n; continue }
      if (seen.has(n)) throw fail('corrupt', 'page loop')
      seen.add(n)
      const at = pageAt(n)
      const h = n === 1 ? at + 100 : at
      const type = bytes[h]
      const cells = dv.getUint16(h + 3)
      if (type === 13) {
        for (let i = 0; i < cells; i++) {
          const c = at + dv.getUint16(h + 8 + i * 2)
          if (c >= at + pageSize) throw fail('corrupt', 'cell pointer')
          const [size, a] = varint(c)
          const [rowid, b] = varint(c + a)
          yield [rowid, payload(c + a + b, size)]
        }
      } else if (type === 5) {
        // Children pushed right to left so the left-most is read first.
        stack.push(dv.getUint32(h + 8))
        for (let i = cells - 1; i >= 0; i--) {
          const c = at + dv.getUint16(h + 12 + i * 2)
          if (c + 4 > at + pageSize) throw fail('corrupt', 'cell pointer')
          stack.push(dv.getUint32(c))
        }
      } else if (type === 10) {
        for (let i = 0; i < cells; i++) {
          const c = at + dv.getUint16(h + 8 + i * 2)
          if (c >= at + pageSize) throw fail('corrupt', 'cell pointer')
          const [size, a] = varint(c)
          yield [null, payload(c + a, size, true)]
        }
      } else if (type === 2) {
        stack.push(dv.getUint32(h + 8))
        for (let i = cells - 1; i >= 0; i--) {
          const c = at + dv.getUint16(h + 12 + i * 2)
          if (c + 4 > at + pageSize) throw fail('corrupt', 'cell pointer')
          const [size, a] = varint(c + 4)
          stack.push([null, payload(c + 4 + a, size, true)])
          stack.push(dv.getUint32(c))
        }
      } else {
        throw fail('corrupt', 'page type ' + type)
      }
    }
  }

  // sqlite_master lives on page 1: (type, name, tbl_name, rootpage, sql).
  const tables = new Map()
  for (const [, rec] of walk(1)) {
    const [type, name, , root, sql] = record(rec, null)
    if (type !== 'table' || typeof name !== 'string' || name.startsWith('sqlite_')) continue
    const def = parseCreate(sql || '')
    // Where each column sits in the stored record: declared order, except that a WITHOUT ROWID
    // table stores its primary key columns first.
    const pkIdx = def.withoutRowid ? def.pk.map(c => def.columns.indexOf(c)).filter(i => i >= 0) : []
    const order = [...pkIdx, ...def.columns.map((_, i) => i).filter(i => !pkIdx.includes(i))]
    const pos = []
    order.forEach((col, at) => { pos[col] = at })
    tables.set(name, { name, root, ...def, pos })
  }

  const get = name => {
    const t = tables.get(name)
    if (!t) throw fail('noTable', name)
    if (!t.root) throw fail('unsupported', 'virtual table')
    return t
  }

  return {
    tableNames: () => [...tables.keys()],
    has: name => tables.has(name),
    columns: name => (tables.get(name)?.columns || []).slice(),
    rootPage: name => tables.get(name)?.root,
    /** Rows of a table as objects. `cols` limits them to those columns (unknown names: undefined). */
    * rows(name, cols) {
      const t = get(name)
      const names = cols || t.columns
      const idx = names.map(c => t.columns.indexOf(c))
      const want = cols ? idx.filter(i => i >= 0).map(i => t.pos[i]) : null
      for (const [rowid, rec] of walk(t.root)) {
        const vals = record(rec, want)
        const row = {}
        for (let k = 0; k < names.length; k++) {
          const i = idx[k]
          if (i < 0) { row[names[k]] = undefined; continue }
          let v = vals[t.pos[i]]
          if (i === t.rowidCol && (v === null || v === undefined)) v = rowid
          row[names[k]] = v === undefined ? null : v
        }
        yield row
      }
    },
  }
}

// Column names, the INTEGER PRIMARY KEY column (stored as the row id) and WITHOUT ROWID, from a
// CREATE TABLE statement. A light tokenizer: quoted names ("", ``, [], ''), nested brackets.
export function parseCreate(sql) {
  const open = sql.indexOf('(')
  if (open < 0) return { columns: [], rowidCol: -1, withoutRowid: false, pk: [] }
  const parts = []
  let depth = 0, cur = '', q = null, i = open + 1
  for (; i < sql.length; i++) {
    const ch = sql[i]
    if (q) { cur += ch; if (ch === q) q = null; continue }
    if (ch === '"' || ch === '`' || ch === "'") { q = ch; cur += ch; continue }
    if (ch === '[') { q = ']'; cur += ch; continue }
    if (ch === '(') depth++
    if (ch === ')') { if (depth === 0) break; depth-- }
    if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; continue }
    cur += ch
  }
  parts.push(cur.trim())
  const tail = sql.slice(i + 1)
  const withoutRowid = /\bWITHOUT\s+ROWID\b/i.test(tail)
  const unquote = s => {
    const m = /^(?:"((?:[^"]|"")*)"|`((?:[^`]|``)*)`|\[([^\]]*)\]|'((?:[^']|'')*)'|([^\s(]+))/.exec(s)
    if (!m) return ['', s]
    const name = m[1] != null ? m[1].replace(/""/g, '"') : m[2] != null ? m[2].replace(/``/g, '`') : m[3] != null ? m[3] : m[4] != null ? m[4].replace(/''/g, "'") : m[5]
    return [name, s.slice(m[0].length).trim()]
  }
  const columns = [], types = []
  let rowidCol = -1, tablePk = null, pk = []
  for (const p of parts) {
    if (!p) continue
    const head = /^(CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN)\b/i.exec(p)
    if (head) {
      const m = /PRIMARY\s+KEY\s*\(([^)]*)\)/i.exec(p)
      if (m) {
        const cols = m[1].split(',').map(s => unquote(s.trim()))
        pk = cols.map(c => c[0])
        if (cols.length === 1 && !/\bDESC\b/i.test(cols[0][1])) tablePk = cols[0][0]
      }
      continue
    }
    const [name, rest] = unquote(p)
    columns.push(name)
    const type = (/^([A-Za-z][A-Za-z0-9_ ]*?)(?=\s*(\(|\bPRIMARY\b|\bNOT\b|\bNULL\b|\bDEFAULT\b|\bUNIQUE\b|\bCHECK\b|\bREFERENCES\b|\bCOLLATE\b|\bCONSTRAINT\b|\bGENERATED\b|\bAS\b|$))/i.exec(rest)?.[1] || '').trim()
    types.push(type.toUpperCase())
    if (/\bPRIMARY\s+KEY\b/i.test(rest)) {
      pk = [name]
      if (type.toUpperCase() === 'INTEGER' && !/\bPRIMARY\s+KEY\s+DESC\b/i.test(rest)) rowidCol = columns.length - 1
    }
  }
  if (rowidCol < 0 && tablePk != null) {
    const i = columns.indexOf(tablePk)
    if (i >= 0 && types[i] === 'INTEGER') rowidCol = i
  }
  return { columns, rowidCol: withoutRowid ? -1 : rowidCol, withoutRowid, pk }
}
