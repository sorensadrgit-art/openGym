# Replaced-by (retired exercise ids) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O11. A catalogue exercise can be retired in favour of another (`replacedBy`), so a duplicate can leave the catalogue while old workouts, routines, imports, plan files and the MCP bridge keep resolving its id.

**Architecture:** No new resolver. The app already resolves an id that is not an exercise of its own: the build writes `EXALIAS` (today only drawings, `variantOf`), `EXIDX` looks an alias up as its exercise (non-enumerable), and `canonicalExId` rewrites incoming ids (imports, plan files, the Coach). A retired record `{ "id", "replacedBy" }` feeds that same map. One small module, `scripts/catalogue/entries.mjs`, says which records are exercises of their own and which ids stand for another, and every catalogue script uses it instead of testing `variantOf` alone.

**Tech Stack:** Node scripts (`node --test`), the generated `frontend/src/lib/exercises-data.js`.

**Spec:** `docs/architecture/OPENGYM_EVOLUTION_SPEC.md` (O11), `docs/roadmap/OPENGYM_FEATURE_INTEGRATION_ROADMAP.md` (Phase 4).

## Global Constraints

- No dependency, no schema or state migration, no media change. Nothing is retired in this PR.
- Ids already in a user's state are not rewritten (as `canonicalExId` already holds): the old id keeps resolving through `EXIDX`.
- Generated files stay generated (`build.mjs --check`).

## Decisions

- A retired record holds exactly `id` and `replacedBy`. Its replacement must be an exercise of its own: not itself, not a drawing, not retired (no chains).
- Nothing may point at a retired id: `variantOf`, `femaleVariant`, `maleVariant`, another `replacedBy`, or a row in `catalogue/i18n/`.
- `variantOf` and `replacedBy` both become `EXALIAS` entries; the app needs no change beyond comments.
- The community routines catalogue (`scripts/routines/lib.mjs`) treats a retired id like a drawing: it borrows its replacement's words.
- D1 and D2 do not touch O11.

## Tasks

- [ ] `scripts/catalogue/entries.mjs`: `isExercise(e)`, `standsFor(e)`, `aliasMap(exercises)`; test in `scripts/catalogue/replaced-by.test.mjs`.
- [ ] `validate.mjs`: accept `replacedBy` with the rules above; tests on temporary catalogue folders (a good retirement passes; a missing, chained, drawn or self replacement fails; extra fields fail; a pointer or i18n row naming a retired id fails).
- [ ] `build.mjs`, `seed-level.mjs`, `split-delts.mjs`, `i18n-parity.test.mjs`, `scripts/routines/lib.mjs`: use `entries.mjs`. `build.mjs --check` unchanged output.
- [ ] `catalogue/README.md`: document the field. CI: run the new test in the catalogue job.

## Review Focus

- A routine or workout saved with the retired id shows the replacement's name, picture and muscles (`EXIDX` alias).
- A plan file or import carrying the retired id is stored as the replacement (`canonicalExId`).
- History logged under the old id and the new one is not joined into one exercise; that is #656's merge, which the user can run. Stated in the README.
