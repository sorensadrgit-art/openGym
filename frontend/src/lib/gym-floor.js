// Explore's map of the gym: which area of the floor an exercise is done in, which areas a gym has,
// and which of them today's workout uses. Nothing here is stored. It is all read from the active
// equipment profile (lib/equipment.js) and the plan.
import { t } from './i18n-core.js'
import { exAvailable } from './equipment.js'
import { EXIDX } from './exercises.js'
import { effectiveRoutines } from './history.js'
import { MACHINE_EQ, NO_MACHINE, machineKindOf } from './machine-kinds.js'

// In the order they are drawn. The open floor is last: it takes the room that is left.
// Labels are functions so the string check sees each t().
export const AREAS = [
  { id: 'racks', label: () => t('Racks') },
  { id: 'weights', label: () => t('Free weights') },
  { id: 'cables', label: () => t('Cables') },
  { id: 'machines', label: () => t('Machines') },
  { id: 'cardio', label: () => t('Cardio') },
  { id: 'floor', label: () => t('Open floor') },
]

// Every equipment value but the four machine ones, which go by the machine they need (areaOf).
// "rope" is a battle rope or a skipping rope; the rope on a cable is filed under "cable".
const KIT = {
  racks: ['barbell', 'olympic barbell', 'ez barbell', 'trap bar', 'landmine'],
  weights: ['dumbbell', 'kettlebell', 'weighted', 'weight plate', 'medicine ball', 'sandbag', 'clubbell', 'macebell', 'hammer', 'tire'],
  cables: ['cable'],
  cardio: ['stationary bike', 'elliptical machine', 'upper body ergometer', 'skierg machine', 'stepmill machine'],
  floor: ['body weight', 'band', 'resistance band', 'suspension trainer', 'stability ball', 'bosu ball', 'roller', 'wheel roller',
    'massage ball', 'rope'],
}
const AREA_OF = new Map(Object.entries(KIT).flatMap(([area, list]) => list.map(eq => [eq, area])))

/** The area an exercise is done in, or null for equipment the map does not know (an import's own word). */
export function areaOf(ex) {
  if (!ex) return null
  if (!MACHINE_EQ.includes(ex.eq)) return AREA_OF.get(ex.eq) || null
  // An "assisted" row can need a partner or a towel instead of a machine.
  const kind = machineKindOf(ex)
  if (kind === NO_MACHINE) return 'floor'
  if (kind === 'cardio') return 'cardio'
  return ex.eq === 'smith machine' || kind === 'smith' ? 'racks' : 'machines'
}

/**
 * The areas of the active gym, in drawing order, each with its equipment, most used first.
 * An area nothing in the gym belongs to is left out. `all` draws every area (Show all equipment).
 */
export function gymAreas(S, exercises, all = false) {
  const kit = new Map()
  for (const ex of exercises) {
    const area = areaOf(ex)
    if (!area || !(all || exAvailable(S, ex))) continue
    if (!kit.has(area)) kit.set(area, new Map())
    // A treadmill is filed as a "leverage machine", which says nothing under Cardio.
    if (MACHINE_EQ.includes(ex.eq) && area !== 'machines' && ex.eq !== 'smith machine') continue
    const count = kit.get(area)
    count.set(ex.eq, (count.get(ex.eq) || 0) + 1)
  }
  return AREAS.filter(a => kit.has(a.id))
    .map(a => ({ ...a, kit: [...kit.get(a.id)].sort((x, y) => y[1] - x[1]).map(([eq]) => eq) }))
}

/** The areas a workout uses: the one in progress, else what the plan has for `iso`. Empty on a rest day.
 *  A past day being logged is not today's workout. */
export function areasFor(S, iso) {
  const ids = S.active?.entries?.length && !S.active.backfill && !S.active.editingWorkoutId ? S.active.entries
    : S.routines?.length ? effectiveRoutines(S, iso).flatMap(r => r.ex || []) : []
  return new Set(ids.map(e => areaOf(EXIDX[e?.id])).filter(Boolean))
}
