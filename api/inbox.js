/* The activity inbox (R14, owner decision D18, ADR 0017): the files an upload address received,
 * kept until a signed-in device of the same profile collects them. FitoTrack and anything else
 * that can POST a GPX sends each run as it ends; the server never reads one, it only keeps it.
 *
 *   DATA_DIR/inbox/<uid>/<sha256>.<gpx|tcx|fit>   a file waiting to be collected
 *   DATA_DIR/inbox/<uid>/.tmp/<random>            a write in flight; never outlives its request
 *
 * What a file is, is decided by its first bytes and nothing else: not the name a client sends (it
 * sends none we keep), not its Content-Type. Its name is the SHA-256 of its bytes, so a retried
 * POST is the same file, and no name a client chose ever reaches the disk. Each profile holds at
 * most `maxFiles`, each at most `fileBytes`, for `days`; a file nobody collected by then goes.
 * The routes (inbox-routes.js) add who may send and who may collect. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { syncDir } from './durable.js';

const MB = 1024 * 1024;
const DAY = 86400000;
// 5 MiB: the bundled nginx's body limit for /api (web/nginx.conf.template). A GPX point is about
// 120 bytes, so that is some 40,000 points, eleven hours at one a second; FIT is far smaller.
export const INBOX_LIMITS = Object.freeze({ fileBytes: 5 * MB, maxFiles: 50, days: 30, minFreeBytes: 64 * MB });
export const INBOX_KINDS = ['gpx', 'tcx', 'fit'];
export const INBOX_ID_RE = /^[0-9a-f]{64}$/;
const NAME_RE = /^([0-9a-f]{64})\.(gpx|tcx|fit)$/;

/** ACTIVITY_UPLOADS=on turns the upload address on. Off by default: with it off every inbox
 *  route answers 404 and the app shows nothing of it. */
export function inboxConfig(env = process.env) {
  return { on: /^(1|true|yes|on)$/i.test(String(env.ACTIVITY_UPLOADS || '').trim()), ...INBOX_LIMITS };
}

export class InboxError extends Error {
  constructor(status, code, extra = {}) { super(code); this.status = status; this.code = code; this.extra = extra; }
}

// An XML file's root, after what may come before it: a byte order mark, white space, the XML
// declaration, comments and processing instructions. A DOCTYPE is not among them: no GPX or TCX
// needs one, and it is where entity tricks live. The root may carry a namespace prefix.
const XML_PRELUDE = /^﻿?(?:\s+|<\?[^>]*\?>|<!--[\s\S]*?-->)*/;
const ROOT = /^<(?:[A-Za-z_][\w.-]*:)?(gpx|TrainingCenterDatabase)[\s>/]/;

/** 'gpx', 'tcx' or 'fit' for the first bytes of a file, or null for anything else. */
export function sniffActivity(head) {
  if (!head || !head.length) return null;
  const b = Buffer.isBuffer(head) ? head : Buffer.from(head);
  // FIT: a 12 or 14 byte header, ".FIT" at 8 (the same test as frontend lib/fit-decode.js).
  if ((b[0] === 12 || b[0] === 14) && b.length >= b[0] && b.toString('latin1', 8, 12) === '.FIT') return 'fit';
  const s = b.subarray(0, 4096).toString('utf8');
  // Text has no control bytes besides tab, line feed and carriage return.
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)) return null;
  const rest = s.replace(XML_PRELUDE, '');
  const m = ROOT.exec(rest);
  if (!m) return null;
  return m[1] === 'gpx' ? 'gpx' : 'tcx';
}

/**
 * The body of `req` as a Buffer, at most `max` bytes. Past it, an InboxError 413; the rest is
 * read and thrown away so the answer reaches the client (a socket closed with unread bytes is a
 * reset), and a client that keeps sending past twice the cap is cut off.
 */
export function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0, over = false;
    const chunks = [];
    req.on('data', d => {
      size += d.length;
      if (over) { if (size > 2 * max) req.destroy(); return; }
      if (size > max) { over = true; chunks.length = 0; reject(new InboxError(413, 'too-large', { maxMB: Math.round(max / MB * 10) / 10 })); return; }
      chunks.push(d);
    });
    req.on('end', () => { if (!over) resolve(Buffer.concat(chunks)); });
    req.on('error', e => reject(Object.assign(e, { clientGone: true })));
  });
}

/** The store. `dir` is DATA_DIR/inbox; `now` is injectable so the tests can walk the clock. */
export function createInbox({ dir, limits, now = Date.now } = {}) {
  const L = { ...INBOX_LIMITS, ...(limits || {}) };
  // The same cleaning as server.js stateFile(). An id that cleans to nothing would name inbox/
  // itself, and removeUser() would then delete everybody's files.
  function safe(uid) {
    const s = String(uid ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!s) throw new Error('inbox: a profile id is required');
    return s;
  }
  const userDir = uid => path.join(dir, safe(uid));
  function ensureDir(p) {
    fs.mkdirSync(p, { recursive: true, mode: 0o700 });
    try { fs.chmodSync(p, 0o700); } catch { /* a host filesystem that refuses chmod */ }
  }
  const expired = mtimeMs => L.days > 0 && now() - mtimeMs > L.days * DAY;
  // The files of a profile as they are on disk: [{ id, kind, size, received, p }].
  function entries(uid) {
    const d = userDir(uid);
    let names = [];
    try { names = fs.readdirSync(d); } catch { return []; }
    const out = [];
    for (const name of names) {
      const m = NAME_RE.exec(name);
      if (!m) continue;
      const p = path.join(d, name);
      let st;
      try { st = fs.statSync(p); } catch { continue; }
      if (!st.isFile()) continue;
      out.push({ id: m[1], kind: m[2], size: st.size, received: Math.round(st.mtimeMs), p });
    }
    return out;
  }
  function sweep(uid) {
    let removed = 0;
    for (const e of entries(uid)) {
      if (!expired(e.received)) continue;
      try { fs.unlinkSync(e.p); removed++; } catch { /* gone already */ }
    }
    return removed;
  }
  const live = uid => { sweep(uid); return entries(uid); };
  function find(uid, id) {
    if (typeof id !== 'string' || !INBOX_ID_RE.test(id)) return null;
    return live(uid).find(e => e.id === id) || null;
  }
  function freeBytes(p) {
    try { const s = fs.statfsSync(p); return Number(s.bavail) * Number(s.bsize); }
    catch { return null; }
  }

  return {
    limits: L,
    /** Keeps `buf` for `uid`. → { id, kind, size, created } (created false: it was waiting already). */
    put(uid, buf) {
      const d = userDir(uid);
      if (!Buffer.isBuffer(buf)) throw new InboxError(400, 'bad-body');
      if (buf.length > L.fileBytes) throw new InboxError(413, 'too-large', { maxMB: Math.round(L.fileBytes / MB * 10) / 10 });
      const kind = sniffActivity(buf.subarray(0, 4096));
      if (!kind) throw new InboxError(415, 'not-activity');
      const id = crypto.createHash('sha256').update(buf).digest('hex');
      const have = live(uid);
      const same = have.find(e => e.id === id);
      if (same) return { id, kind: same.kind, size: same.size, created: false };
      if (have.length >= L.maxFiles) throw new InboxError(507, 'inbox-full', { maxFiles: L.maxFiles });
      ensureDir(dir);
      ensureDir(d);
      ensureDir(path.join(d, '.tmp'));
      const free = L.minFreeBytes > 0 ? freeBytes(d) : null;
      if (free != null && free - buf.length < L.minFreeBytes) throw new InboxError(507, 'storage-full');
      const tmp = path.join(d, '.tmp', crypto.randomBytes(12).toString('hex'));
      const dest = path.join(d, `${id}.${kind}`);
      try {
        const fd = fs.openSync(tmp, 'wx', 0o600);
        try { fs.writeFileSync(fd, buf); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        const at = now() / 1000;
        fs.utimesSync(tmp, at, at);
        fs.renameSync(tmp, dest);
        syncDir(d);
      } catch (e) {
        try { fs.unlinkSync(tmp); } catch { /* never written */ }
        if (e && e.code === 'ENOSPC') throw new InboxError(507, 'storage-full');
        throw e;
      }
      return { id, kind, size: buf.length, created: true };
    },
    /** The files waiting for `uid`, oldest first. Expired ones are removed first. */
    list(uid) {
      return live(uid).sort((a, b) => a.received - b.received || (a.id < b.id ? -1 : 1))
        .map(({ id, kind, size, received }) => ({ id, kind, size, received }));
    },
    /** { path, kind, size } of one waiting file of `uid`, or null (never another profile's). */
    file(uid, id) {
      const e = find(uid, id);
      return e ? { path: e.p, kind: e.kind, size: e.size } : null;
    },
    /** Whether a file of `uid` went. */
    remove(uid, id) {
      const e = find(uid, id);
      if (!e) return false;
      try { fs.unlinkSync(e.p); return true; } catch { return false; }
    },
    /** Every file of `uid` gone; how many. */
    clear(uid) {
      let n = 0;
      for (const e of entries(uid)) { try { fs.unlinkSync(e.p); n++; } catch { /* gone */ } }
      return n;
    },
    /** Expired files of every profile with a folder here. */
    sweepAll() {
      let removed = 0;
      let names = [];
      try { names = fs.readdirSync(dir); } catch { return { removed }; }
      for (const name of names) { if (/^[a-zA-Z0-9_-]+$/.test(name)) removed += sweep(name); }
      return { removed };
    },
    /** Account deletion: the profile's whole folder. */
    removeUser(uid) {
      fs.rmSync(userDir(uid), { recursive: true, force: true });
    },
    /** Boot: nothing is in flight yet, so every temporary file is a leftover. */
    cleanTmp() {
      let n = 0;
      let names = [];
      try { names = fs.readdirSync(dir); } catch { return 0; }
      for (const name of names) {
        const t = path.join(dir, name, '.tmp');
        let left = [];
        try { left = fs.readdirSync(t); } catch { continue; }
        for (const f of left) { try { fs.rmSync(path.join(t, f), { force: true, recursive: true }); n++; } catch { /* gone */ } }
      }
      return n;
    },
  };
}
