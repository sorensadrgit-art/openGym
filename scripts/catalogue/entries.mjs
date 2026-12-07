// Which catalogue records are exercises of their own, and which ids only stand for another:
//   variantOf   a drawing of the exercise on a female figure (catalogue/README.md)
//   replacedBy  a retired exercise, e.g. a duplicate, whose id must keep resolving (O11)
// Both become EXALIAS in the generated exercises-data.js: lib/exercises.js looks such an id up as
// its exercise (EXIDX) and stores incoming ones as it (canonicalExId).

/** True for an exercise of its own: listed, searched, translated. */
export const isExercise = e => !!e && !e.variantOf && !e.replacedBy

/** The id this record stands for, or null for an exercise of its own. */
export const standsFor = e => e?.variantOf || e?.replacedBy || null

/** `{ [id]: id it stands for }`, sorted by id, for EXALIAS. */
export const aliasMap = exercises => Object.fromEntries(exercises.filter(standsFor).map(e => [e.id, standsFor(e)]).sort())
