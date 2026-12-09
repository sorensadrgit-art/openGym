import { byOverlap, sameTarget, isOwnExercise, muscleSlugs } from './similar-exercises.js'

// Reviewed catalogue IDs only: names alone also match stretches, holds and different movements.
// shortcut: unclassified movements use a labelled muscle/type fallback; extend families after review.
export const SUBSTITUTE_FAMILIES = {
  'flat press': ['0025', '0289', '1254', '0151', '0576', '0577', '0748', '0662'],
  'incline press': ['0047', '0314', '4544', '0169', '0757'],
  'decline press': ['0033', '0301', '0753'],
  'overhead press': ['0997', '0219', '0405', '0587', '1454', '0603', '0765', '0766'],
  row: ['3899', '0027', '3859', '3896', '0861', '0293', '1350', '1359'],
  'vertical pull': ['0198', '1326', '0652'],
  deadlift: ['4618', '0032', '0157', '0300', '3322', '0578', '0752'],
  'romanian deadlift': ['0085', '6552', '1459', '4861'],
  squat: ['1004', '0042', '3593', '3349', '2966', '0413', '0533', '10673', '1595', '0770', '1197'],
  lunge: ['0054', '3351', '0336'],
  curl: ['4063', '0031', '0868', '0294', '5857', '4336'],
  'hammer curl': ['0897', '0166', '0313'],
  pushdown: ['1502', '0201'],
  'lying triceps extension': ['0061', '0187', '0351'],
  'leg curl': ['0911', '6161', '0586', '0599'],
  'calf raise': ['0894', '1372', '1375', '0417', '5854', '0605'],
  'lateral raise': ['0907', '0178', '0334', '3740', '0584'],
}

const familyOf = new Map(Object.entries(SUBSTITUTE_FAMILIES).flatMap(([family, ids]) => ids.map(id => [id, family])))

// The caller applies equipment/search filters and favourite order before asking for suggestions.
export function suggestedSubstitutes(list, exercise) {
  const family = !exercise?.custom && familyOf.get(exercise?.id)
  if (!family || !exercise.tg) return []
  return list.filter(candidate => !candidate.custom && candidate.id !== exercise.id &&
    candidate.tg === exercise.tg && familyOf.get(candidate.id) === family).slice(0, 3)
}

/**
 * The kind of exercise a substitute has to be (the catalogue's `cat`). Your own exercises have no
 * type (the form asks for none), so it is read from what they say (N20, #199): cardio by its body
 * part, body-weight work as the catalogue's calisthenics, anything else as strength. Without a
 * body part or a type there is nothing to go on.
 */
export function substituteTypeOf(ex) {
  if (ex?.cat) return ex.cat
  if (!isOwnExercise(ex) || !ex.bp) return ''
  return ex.bp === 'cardio' ? 'cardio' : ex.eq === 'body weight' ? 'calisthenics' : 'strength'
}

// Every muscle an exercise names. Between two catalogue exercises in the catalogue's own words, as
// always; with one of your own involved as the map's muscles (similar-exercises.js sameTarget).
const namedMuscles = ex => [ex.tg, ex.mg, ...(ex.sm || []), ...(isOwnExercise(ex) ? [...(ex.primaries || []), ...(ex.secondaries || [])] : [])]
  .filter(m => typeof m === 'string' && m)
const asSlugs = names => names.flatMap(muscleSlugs)

// Prefer the same type and primary muscle, then related muscles, then a labelled type change.
// Within each, the most muscles in common first (similar-exercises.js muscleOverlap, O4); a tie
// keeps the caller's order, which already put its equipment and favourites first. Your own
// exercises take part on the same terms, both ways (N20): what decides is the muscles and the
// type, and the caller's list has already left out what the gym's kit cannot do.
export function relatedSubstitutes(list, exercise) {
  const type = substituteTypeOf(exercise)
  if (!exercise?.tg || !type) return []
  const candidates = list.filter(candidate => candidate && candidate.id !== exercise.id)
  const sameType = candidates.filter(candidate => substituteTypeOf(candidate) === type)
  const sameMuscle = sameType.filter(candidate => sameTarget(candidate, exercise))
  if (sameMuscle.length) return byOverlap(sameMuscle, exercise).slice(0, 3)
  const named = namedMuscles(exercise)
  const words = new Set(named)
  const slugs = new Set(asSlugs(named))
  const own = isOwnExercise(exercise)
  const related = sameType.filter(candidate => (own || isOwnExercise(candidate)
    ? asSlugs(namedMuscles(candidate)).some(muscle => slugs.has(muscle))
    : namedMuscles(candidate).some(muscle => words.has(muscle))))
  return byOverlap(related.length ? related : candidates.filter(candidate => sameTarget(candidate, exercise)), exercise).slice(0, 3)
}
