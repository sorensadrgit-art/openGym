# IronVane adaptive UX: paired visual evidence

This index makes the same four application screens comparable at each requested width. The
baseline is `main` at `6750dde06abb44872ad07de51be8197a43890738`. The after images represent
the adaptive UX working tree; use its capture manifest and the integration report for the
tested build and final acceptance status.

Read the [implementation and verification report](../../IRONVANE-ADAPTIVE-UX.md) alongside
the images. A screenshot documents the rendered state shown; it does not establish successful
authentication, data persistence, provider availability, complete accessibility or production
deployment.

## Capture provenance

| Property | Recorded setup |
|---|---|
| Profile | One saved synthetic [`buildDemoState` fixture](fixture.json), reused for both builds; no real user data |
| Presentation | Dark theme, IronVane accent, English, exercise media disabled, seasonal decoration off |
| Browser | Chromium 158.0.8127.0 from temporary `@sparticuz/chromium` 158.0.1; application dependency files unchanged |
| Runtime | Node 24.22.3 |
| Readiness | Screen heading visible, fonts ready, two animation frames, scrolled to the top |
| Image format | PNG at CSS-pixel scale, viewport capture; these are not full-page captures |
| Isolation | Existing media-safe fixture, `media-src 'none'`, service workers off, trace/video off |
| Exercise media | Catalogue clips, photos and demos replaced before capture; blank media areas are intentional |
| Baseline provenance | [before/manifest.json](before/manifest.json) |
| Final after provenance | [after/manifest.json](after/manifest.json), including build, fixture and individual image hashes |

The same capture script saves `scrollWidth`, viewport bounds, application bounds, navigation
bounds and font readiness in each metrics JSON. Those values are exact observations for the
recorded fixture and viewport. They are not user task timings, frame-rate measurements or a
general performance benchmark.

The 320px screenshot uses a 740px height. The responsive acceptance suite separately exercises
320×640. The index retains that distinction so a taller screenshot is not presented as proof
of the shorter viewport case.

## Core screen comparisons

Each pair uses the same width, height, route and synthetic profile.

| Viewport | Today | Plan | Library | Progress |
|---|---|---|---|---|
| 320 × 740 | [Before](before/320-home.png) · [After](after/320-home.png) | [Before](before/320-plan.png) · [After](after/320-plan.png) | [Before](before/320-library.png) · [After](after/320-library.png) | [Before](before/320-stats.png) · [After](after/320-stats.png) |
| 390 × 844 | [Before](before/390-home.png) · [After](after/390-home.png) | [Before](before/390-plan.png) · [After](after/390-plan.png) | [Before](before/390-library.png) · [After](after/390-library.png) | [Before](before/390-stats.png) · [After](after/390-stats.png) |
| 768 × 1024 | [Before](before/768-home.png) · [After](after/768-home.png) | [Before](before/768-plan.png) · [After](after/768-plan.png) | [Before](before/768-library.png) · [After](after/768-library.png) | [Before](before/768-stats.png) · [After](after/768-stats.png) |
| 1024 × 768 | [Before](before/1024-home.png) · [After](after/1024-home.png) | [Before](before/1024-plan.png) · [After](after/1024-plan.png) | [Before](before/1024-library.png) · [After](after/1024-library.png) | [Before](before/1024-stats.png) · [After](after/1024-stats.png) |
| 1440 × 900 | [Before](before/1440-home.png) · [After](after/1440-home.png) | [Before](before/1440-plan.png) · [After](after/1440-plan.png) | [Before](before/1440-library.png) · [After](after/1440-library.png) | [Before](before/1440-stats.png) · [After](after/1440-stats.png) |
| 1920 × 1080 | [Before](before/1920-home.png) · [After](after/1920-home.png) | [Before](before/1920-plan.png) · [After](after/1920-plan.png) | [Before](before/1920-library.png) · [After](after/1920-library.png) | [Before](before/1920-stats.png) · [After](after/1920-stats.png) |
| 2560 × 1440 | [Before](before/2560-home.png) · [After](after/2560-home.png) | [Before](before/2560-plan.png) · [After](after/2560-plan.png) | [Before](before/2560-library.png) · [After](after/2560-library.png) | [Before](before/2560-stats.png) · [After](after/2560-stats.png) |

## New feature directory

The baseline has no equivalent shell directory, so these are after-only examples.

| Viewport | Evidence |
|---|---|
| 390 × 844 | [Phone directory](after/390-navigator.png) |
| 1440 × 900 | [Desktop directory](after/1440-navigator.png) |

The directory uses the existing sheet, local Settings/Learn index and current module, session,
server and role rules. Its screenshots show the default available destinations; empty, loading,
error, focused, unavailable and keyboard states are covered by the implementation tests and
separately reported browser cases.

## Measured layout records

| Viewport width | Baseline metrics | After metrics |
|---|---|---|
| 320px | [JSON](before/320-metrics.json) | [JSON](after/320-metrics.json) |
| 390px | [JSON](before/390-metrics.json) | [JSON](after/390-metrics.json) |
| 768px | [JSON](before/768-metrics.json) | [JSON](after/768-metrics.json) |
| 1024px | [JSON](before/1024-metrics.json) | [JSON](after/1024-metrics.json) |
| 1440px | [JSON](before/1440-metrics.json) | [JSON](after/1440-metrics.json) |
| 1920px | [JSON](before/1920-metrics.json) | [JSON](after/1920-metrics.json) |
| 2560px | [JSON](before/2560-metrics.json) | [JSON](after/2560-metrics.json) |

## What to review

- **Training priority:** Home keeps the heading and training action first. Body exploration
  follows the enabled feedback cards instead of preceding them.
- **Reading order:** Desktop Home uses row-aligned grid placement in DOM order. Short cards
  leave space below them; dense packing and visual reordering are intentionally absent.
- **Useful width:** Plan's exercise list and schedule share the desktop workspace. Progress
  places its monthly summary beside the exercise chart. Text and controls keep readable bounds.
- **Navigation adaptation:** The same five primary destinations occupy a bottom bar below
  1000px, a compact labelled rail at 1024px and an expanded sidebar at larger widths.
- **Ultrawide restraint:** Home uses three columns at 2560px while the exercise, form and chart
  workspaces retain maximum widths.
- **Discoverability:** The new Search entry has an existing-component appearance and leads to
  verified capabilities without taking over workout logging.
- **Preference continuity:** The palette is refined through shared dark-theme tokens; the
  app's light/system theme and custom accent preferences remain supported by existing logic.

## Limits and final capture status

These images use Chromium viewport emulation. They are not physical phone, foldable hinge,
notch, on-device keyboard, assistive-technology or Safari screenshots. They do not replace the
separate browser-engine and accessibility results. No pixel-diff acceptance threshold or
real-user task-time improvement is claimed.

Initial after captures were used to inspect the layout and identify the narrow keyboard-hint
issue. All 30 after images were refreshed after the final source corrections: measured preview
space, consistent Page margin containment, Settings-context parity, Library query handoff and
explicit CardHead label spacing. The [after manifest](after/manifest.json) records the final
build index SHA-256 beginning `97839d38422598ca`, the same fixture hash as the baseline, and each
image's full hash.

All seven final capture cases passed their overflow, media-isolation, external-request and
uncaught-page-error checks. This is the capture result only. The separate full browser matrix
and aggregate acceptance results are recorded in the
[implementation report](../../IRONVANE-ADAPTIVE-UX.md). No image in this folder is production
evidence.

## Machine-readable acceptance records

| Record | Contents |
|---|---|
| [source-manifest.json](source-manifest.json) | SHA-256 fingerprints of changed frontend source and tests |
| [unit-api-mcp-results.json](unit-api-mcp-results.json) | Baseline/final unit tests, MCP, API results and reruns |
| [browser-results.json](browser-results.json) | All 389 project memberships, initial failures, staging correction, isolated tour rerun and existing skips |
| [static-checks.json](static-checks.json) | Commands, exit statuses and durations for 13 supplementary gates |
| [bundle-metrics.json](bundle-metrics.json) | Baseline/final gzip sizes, unchanged budgets and build index hashes |

The full local release gate is blocked by the recorded API environment failures. The browser
matrix also retains an initial tour replay failure despite its isolated passing rerun. These
limits are part of the acceptance record; the screenshots do not override them.
