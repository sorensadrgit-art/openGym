/* Where a running programme stands: which week of the block, and for one whose weeks move on by
 * sessions done (R7) how many of this week's are done.
 *
 * A hand copy of frontend/src/lib/programmes.js programmeStatus (with sessionsPerWeek and the
 * count behind it), because the api cannot import the frontend. The Coach payload (payload.js
 * programmesOut) reads it, so the Coach is told the same week the app shows. Change both sides
 * together: frontend/src/lib/programme-week-parity.test.js runs the two over the same profiles.
 *
 * Read-only and pure: dates are calendar dates (YYYY-MM-DD), so the arithmetic is done at noon
 * UTC and a clock change cannot move a day. `today` is the caller's date.
 */
const REST = 'rest';
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isISO = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const count = v => Math.max(0, Math.round(Number(v)) || 0);
const MAX_WEEKS = 16;

const noon = iso => Date.parse(iso + 'T12:00:00Z');
const isoAt = ms => new Date(ms).toISOString().slice(0, 10);
// The first day of the week `iso` is in, for a week that starts on weekday `ws` (getDay index).
const weekKey = (iso, ws) => { const t = noon(iso); return isoAt(t - ((new Date(t).getUTCDay() - ws + 7) % 7) * 86400000); };
const weeksBetween = (a, b, ws) => Math.round((noon(weekKey(b, ws)) - noon(weekKey(a, ws))) / (7 * 86400000));

// The schedule a programme runs by, as the app normalises it: a loop when it has a session, else weekdays.
function scheduleOf(p) {
  const seq = Array.isArray(p.sequence) ? p.sequence.filter(x => typeof x === 'string' && x) : [];
  if (seq.some(x => x !== REST)) return { sequence: seq };
  const days = {};
  if (isMap(p.days)) {
    for (const d of [0, 1, 2, 3, 4, 5, 6]) {
      const ids = [].concat(p.days[d] ?? []).filter(x => typeof x === 'string' && x);
      if (ids.length) days[d] = ids;
    }
  }
  return { days };
}
const slotsOf = sch => (sch.sequence ? sch.sequence : Object.keys(sch.days).sort().flatMap(d => sch.days[d]));
const routinesIn = w => (Array.isArray(w?.routineIds) ? w.routineIds : (w?.routineId ? [w.routineId] : []));

function sessionsSince(S, ids, from, to, before) {
  let n = 0;
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    const d = w?.d;
    if (!isISO(d) || d < from.d || d > to || (before && d >= before)) continue;
    if (d === from.d && Number.isFinite(from.ts) && Number.isFinite(w.start) && w.start < from.ts) continue;
    n += new Set(routinesIn(w).filter(id => ids.has(id))).size;
  }
  return n;
}

/**
 * `{ week, weeks, done, paused, advance, sessions?: { done, of }, again? }` for the running
 * programme on `today`, as the app's programmeStatus reads it; null with none running or its
 * programme gone.
 */
export function programmeWeek(S, today) {
  const run = S?.programme;
  if (!isMap(run) || !isISO(run.startedOn) || !isISO(today)) return null;
  const p = isMap(S.programmes) && typeof run.id === 'string' ? S.programmes[run.id] : null;
  if (!isMap(p) || typeof p.id !== 'string' || !p.id) return null;
  const ws = S.weekStart === 0 ? 0 : 1;
  const paused = isISO(run.pausedOn);
  const at = paused && run.pausedOn < today ? run.pausedOn : today;
  const advance = p.advance === 'sessions' ? 'sessions' : 'calendar';
  const f = run.from;
  const mark = isMap(f) && isISO(f.d) ? { week: Math.max(1, count(f.week)), n: count(f.n), d: f.d, ...(Number.isFinite(f.ts) ? { ts: f.ts } : {}) } : null;
  const weeks = Math.max(1, Math.min(MAX_WEEKS, Array.isArray(p.weeks) ? p.weeks.length : 0));
  let week, sessions = null, again = false;
  if (advance === 'sessions') {
    const have = new Set((Array.isArray(S.routines) ? S.routines : []).map(r => r?.id));
    const slots = slotsOf(scheduleOf(p)).filter(id => id !== REST && have.has(id));
    const of = Math.max(1, slots.length);
    const from = mark || { week: 1, n: 0, d: run.startedOn };
    const n = from.n + sessionsSince(S, new Set(slots), from, at, paused ? run.pausedOn : null);
    week = from.week + Math.floor(n / of);
    sessions = { done: n % of, of };
  } else if (mark) {
    const since = weeksBetween(mark.d, at, ws);
    week = mark.week + Math.max(0, since);
    again = since < 0;
  } else {
    week = Math.max(1, weeksBetween(run.startedOn, at, ws) + 1);
  }
  const done = week > weeks;
  return {
    week: Math.min(week, weeks), weeks, done, paused, advance,
    ...(sessions && !done ? { sessions } : {}),
    ...(again && !done ? { again: true } : {})
  };
}
