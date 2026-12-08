# Exercise text provenance (O10) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O10, minimal under decision D1's default. Every exercise says where its text came from, and that mark can no longer drift from the record of what openGym shipped up to v1.3.

**Architecture:** `textSource` stays a single field (`exercisedb` or `opengym`). `validate.mjs` requires it on every exercise of its own and refuses it on a drawing. The CLI and `build.mjs` also check it against `frontend/src/lib/catalogue-v13-ids.json`, the committed list of the 1,324 v1.3 ids: `exercisedb` marks exactly those. A test keeps the count in NOTICE.md and `catalogue/README.md` in step.

**Tech Stack:** Node scripts (`node --test`).

**Spec:** `docs/architecture/OPENGYM_EVOLUTION_SPEC.md` (O10), `docs/roadmap/OPENGYM_FEATURE_INTEGRATION_ROADMAP.md` (Phase 4, decision D1).

## Global Constraints

- D1 default: keep the ExerciseDB-derived text as it is, and add no new ExerciseDB-chain data. The spec makes the per-field record (title, author, source URL, licence) conditional on D1 calling for it. It does not, so that record is not built.
- No dependency, no state change, no media change, no new user-facing text.

## Finding

The catalogue marked 1,323 exercises `exercisedb`, but NOTICE.md says 1,324. The missing one is 3221 "half knee bends (male)". It is in the v1.3 list, but its steps and description were rewritten and its mark set to `opengym`. Its name and muscles are still ExerciseDB's, so it goes back to `exercisedb`; its text stays as it is. NOTICE.md now says the steps come from ExerciseDB "unless since rewritten".

## Decisions

- Improving an old exercise's text keeps its `exercisedb` mark: the name and muscles still came from there. A clean-room rewrite that drops the mark would be a new owner decision (D1's "rewrite over time" option), and would change this rule.
- The v1.3 check is an option of `validateCatalogue` (`{ classic }`). The CLI and the build pass the real list; unit tests pass their own, so fixtures can use any id.

## Tasks

- [x] `scripts/catalogue/text-source.test.mjs`: the values, required on exercises and refused on drawings, the v1.3 rule both ways, a retired v1.3 id is exempt, the real catalogue passes, and the NOTICE/README count matches.
- [x] `validate.mjs`: `TEXT_SOURCES`, `CLASSIC_IDS`, the rules; `build.mjs` and the CLI pass `CLASSIC_IDS`.
- [x] 3221 marked `exercisedb`; `api/coach/core/library-data.js` regenerated (3221 now sorts with the v1.3 exercises).
- [x] NOTICE.md, `catalogue/README.md`, a CI step, and CI paths for the v1.3 list and NOTICE.md.
- [x] Verify: catalogue tests, `validate`, `build --check`, coach assets, media, frontend, api and mcp suites.
