/* The plan generator's draft for a Coach `create` job: the intake mapped onto the engine's input,
 * the plan in the Coach's create.md shape on the person's preferred weekdays, and plain notes on
 * where it falls short of what they asked. The Coach starts from it (create.md, "The draft").
 * Design: docs/superpowers/specs/2026-12-08-plan-generator-coach-design.md §4.
 */
import { buildInput, targetsOf, MAX_DAYS } from './plan-input.js';
import { generatePlan } from './plan-generator.js';
import { toCoachPlan } from './plan-coach.js';
import { POOL } from './plan-pool-data.js';
import { gymMachines, ownsNoDumbbells, benchKind } from './library.js';

const GOALS = new Set(['strength', 'muscle', 'general', 'fatloss']);
const EXPERIENCE = { new: 'never', returning: 'some', regular: 'regular' };
const MINUTE_STEPS = [20, 30, 45, 60];
// Every equipment value the pool knows: an empty Coach list is the whole library, as the Coach
// treats it today.
const ALL_KIT = [...new Set(POOL.map(e => e.eq).filter(Boolean))];
const DAY_CAP_WHY = { never: 'openGym holds a new lifter to 3 days', some: 'openGym holds a returning lifter to 4 days' };

const round1 = n => Math.round(n * 10) / 10;
const names = list => list.map(s => s.muscle.replace(/-/g, ' ')).join(', ');

function activeProfile(S) {
  if (!S?.equipFilterOn || !Array.isArray(S.equipProfiles)) return null;
  return S.equipProfiles.find(p => p && p.id === S.activeEquipId) || null;
}

/* The bench, adjustable bench and pull-up bar the engine's kitFits asks for. The Coach's equipment
   chips never hold them: the bench follows Settings (library.js benchKind), the pull-up bar the
   active equipment profile, and without one it is assumed, as the Coach's own checks assume it. */
function accessories(S) {
  const bench = benchKind(S);
  const out = bench === 'adjustable' ? ['bench', 'adjustable bench'] : bench === 'flat' ? ['bench'] : [];
  const prof = activeProfile(S);
  const hasBar = !prof || (prof.accV || 0) < 1 || (Array.isArray(prof.equipment) && prof.equipment.includes('pull-up bar'));
  if (hasBar) out.push('pull-up bar');
  return out;
}

function kitFor(S, equipment) {
  const listed = Array.isArray(equipment) ? equipment.filter(e => typeof e === 'string' && e).map(e => e.toLowerCase()) : [];
  const kit = [...new Set([...(listed.length ? listed : ALL_KIT), ...accessories(S)])];
  return ownsNoDumbbells(S) ? kit.filter(e => e !== 'dumbbell') : kit;
}

/**
 * One weekday per session, in session order, all distinct and ascending: the preferred days when
 * there are enough (spread across them), else every preferred day plus the engine's own days that
 * do not clash.
 */
export function placeDays(engineDays, preferred) {
  const n = engineDays.length;
  const want = [...new Set((Array.isArray(preferred) ? preferred : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  if (!want.length) return [...engineDays];
  if (want.length >= n) return Array.from({ length: n }, (_, i) => want[Math.floor(i * want.length / n)]);
  const out = [...want];
  for (const d of engineDays) if (out.length < n && !out.includes(d)) out.push(d);
  return out.sort((a, b) => a - b);
}

function gapsOf(asked, input, minutes, sessionMin, gen, caution, experience) {
  const gaps = [];
  if (asked > input.days) {
    const why = input.days === MAX_DAYS[experience] && DAY_CAP_WHY[experience] || 'openGym plans at most 5 days';
    gaps.push(`They asked for ${asked} days; the draft has ${input.days} (${why}). Add ${asked - input.days} days.`);
  }
  if (sessionMin > minutes) gaps.push(`The draft is built for ${minutes} minutes a session; they have ${sessionMin}. Use the extra time where it helps most, or leave it.`);
  if (gen.short.length) gaps.push(`With this time and equipment, these get fewer weekly sets than their target: ${names(gen.short)}.`);
  const none = gen.short.filter(s => s.sets < 1);
  if (none.length) gaps.push(`These get less than one hard set a week: ${names(none)}.`);
  if (caution) gaps.push('A gentler plan because they listed limitations; their limitations text still applies.');
  return gaps;
}

/**
 * The draft for a cleaned Coach profile (payload.js cleanProfile, after its equipment fallbacks):
 * { plan, covers: { days, minutes }, gaps, short: [{ muscle, weekly_sets }] }, or null when the
 * intake is not near anything the engine builds. Never throws: a create job must not fail on it.
 */
export function draftForCoach(S, profile) {
  try {
    if (!profile || typeof profile !== 'object') return null;
    const experience = EXPERIENCE[profile.experience];
    const asked = profile.daysPerWeek;
    const sessionMin = profile.sessionMin;
    if (!GOALS.has(profile.goal) || !experience || !Number.isInteger(asked) || asked < 2 || !Number.isFinite(sessionMin)) return null;
    const minutes = [...MINUTE_STEPS].reverse().find(m => m <= sessionMin);
    if (!minutes) return null;
    const caution = typeof profile.limitations === 'string' && profile.limitations.trim() !== '';
    const a = { goal: profile.goal, days: Math.min(asked, 5), minutes, equipment: 'gym', experience };
    const input = buildInput(a, caution, { kit: kitFor(S, profile.equipment), machines: gymMachines(S), targets: targetsOf(S) }, false);
    if (!input) return null;
    const gen = generatePlan(input, POOL);
    const days = placeDays(gen.sessions.map(s => s.day), profile.preferredDays);
    const placed = { ...gen, sessions: gen.sessions.map((s, i) => ({ ...s, day: days[i] })) };
    const plan = toCoachPlan(placed, {
      name: 'openGym draft',
      summary: `openGym's own draft: ${input.days} days a week, about ${gen.minutes} minutes a session.`,
    });
    return {
      plan,
      covers: { days: input.days, minutes },
      gaps: gapsOf(asked, input, minutes, sessionMin, gen, caution, experience),
      short: gen.short.map(s => ({ muscle: s.muscle, weekly_sets: round1(s.sets) })),
    };
  } catch {
    return null;
  }
}
