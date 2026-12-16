# IronVane universal experience

16 December 2026 · Frontend implementation and local verification

## Decision

Keep Home, Train, Explore, Progress and You. These are the established labels on phones and in the sidebar. The first daily action now sits under the date and the First Rep dumbbell. The scheduled, in-progress, completed, separate-session and open-day branches still use the original planner and session handlers. The estimate on a planned day uses the same exercise list and duration helper as Train.

The original audit used `95f1849b7`. The integration base advanced to `9501f5d76` during the work, including the incomplete-checkout translations and synchronous rest identity capture. The final series uses those translations unchanged and integrates synchronous rest capture with the expanded Undo action. All implementation files are in the frontend. No schema, server, API, auth, payment, MCP, deployment, dependency or exercise catalogue change is required.

## What the audit changed

| Task | Earlier path or issue | Updated path | Before → after taps |
|---|---|---|---|
| Identify today | Read Home | Read the named workout, count and duration | 0 → 0 |
| Start a scheduled session | Today row | Today row or Start | 1 → 1 |
| Complete the next set | Small tick beside several other controls | Complete set on the current row | 1 → 1 |
| Change repetitions | Reps stepper | Larger stepper or direct entry | 1 → 1 |
| Find a resistance band exercise | Explore, Filters, equipment, Done | Explore, Resistance band | 3 → 1 |
| Open saved routines | Home, Train, Routines | Home, Routines | 2 → 1 |
| Assign a routine to a rest day | Train, weekday, routine, Done | Schedule, weekday, routine, Done | 4 → 4 |
| Review the last session | Progress, All Workouts, session | Home, latest session | 3 → 1 |
| Increase text size | You, Look & Home, Text size, Large | You, Text size, Large | 4 → 3 |
| Return Home with an open workout | Minimize | Minimize | 1 → 1 |

The ten paths took 20 taps before and 14 after. This is a 30% reduction in scripted taps for this particular set of tasks. Each path starts on its relevant screen. Chromium touch emulation at 390 × 844 used a local guest, an existing routine and invented test history. Taps exclude setup, scrolling, typing, assertions and any follow-up checks. The latest session still requires scrolling. Replacing an occupied day also requires deselecting the old routine. Start still respects configured preview, weigh-in and unfinished-session decisions. A separate Resume tap restored the changed 60 kg × 9 set. History, Explore, Progress and You were checked as distinct destinations.

The accompanying inventory distinguishes source matches, newly added controls and exercised journeys. It tracks 34 route definitions including the wildcard, 26 special entries, 17 settings pages, 170 settings index records, 14 modules and 29 base search destinations. The scanner also covers dialogs, menus, KineLab controls and conditional features. Multiple entries can describe one feature. Source parity is evidence of retention, with no claim that every conditional permutation was executed.

## Navigation and accessibility

- Home now links directly to saved routines, the exercise library, schedule, progress, history and the most recent session. Repeat today calls the existing session builder and stays out of the way during a live workout. KineLab Motion remains in the training area.
- Train opens the requested section even if the last visit used another view. A Schedule shortcut puts the weekday editor before today's exercise list. Switching sections updates the current history entry. Programmes, imports, export and plan tools remain available.
- Explore retains text search, body regions, the rack, the 3D map, selection, community and the full filter sheet. The new row uses the actual resistance band, body weight, cardio and roller metadata. The catalogue distinguishes band and resistance band. If a direct query conflicts with a gym profile, the sheet and list retain the choice and offer a temporary view of all equipment.
- Progress promotes All Workouts and Records. Measurements, photos, reports and the detailed analytics remain subject to their original visibility rules. You surfaces text size, the default rest timer and equipment alongside account, search and the existing settings hierarchy.
- Search matches explicit English questions locally. It resolves favourites and recent actions against capabilities on each opening. Localized destination labels, settings, help and the ordinary exercise-text fallback remain intact. No assistant service receives the query.
- Logging keeps one focusable checkbox per ordinary set. Its accessible name includes the command, set and applicable exercise. Undo checks the session, set, progress and associated rest timer. A newer timer is preserved. The temporary tour skips this prompt to keep Next reachable. Timed rows, separate sides, numeric entry, editing, pause and finish confirmation retain their dedicated paths.

## Artwork and interaction

The original authoring pipeline lives in [the station renderer](../../frontend/scripts/station/README.md). It uses Three.js offline. Home and the rack share First Rep's generated geometry, lettering, metal and rubber surfaces. There are 15 transparent resting WebPs and 11 aligned alternate poses, 559,724 bytes in total. No third-party illustration, exercise clip or new runtime canvas is used for navigation.

The shared components in `frontend/src/kinetic/Station.jsx` own fixed image bounds, alternate pose loading, fallback and button semantics. Tile names are always visible. The lift uses perspective, a four-pixel displacement, a 95 ms press at 0.97 scale, a 185 ms crossfade and a 340 ms rotation or lift. The dumbbell settles in 380 ms. Route entry uses 290 ms with existing directional transitions, scroll handling and Motion navigation marker. The completion plate settles over 650 ms while the dialog remains operable. The existing cinematic and interactive 3D paths stay isolated. Static controls need no GSAP or WebGL startup.

Theme tokens support a 1.125 rem body, a 56 px primary target and a 48 px secondary target on new controls. Compact labels and some older controls retain smaller sizes. Large text, less motion, beginner settings and system contrast provide optional adaptations. The phone, tablet and sidebar arrangements retain safe-area and measured bottom-bar spacing. Forced colors, missing images and reduced motion keep text as the primary means of recognition.

## Verification

| Check | Result and scope |
|---|---|
| Unit and component coverage | 12,344 passed across 1,048 files. The baseline had one timer race in Focus. A synchronous rest identity and two replacement or immediate Undo tests exercise the correction. |
| Browser regression | 668 cases across Chromium, iPhone WebKit, Pixel Chromium and synthetic cloud projects. The first pass had 630 passes, 33 failures and five configured skips. After corrections 32 of those 33 passed. The final WebKit tour correction passed the six dedicated first-workout tests, including the one outstanding case. That gives 663 passing cases across runs and five skips. |
| Skips | Two browser-specific Coach interruption cases and three WebKit camera, recording or studio-return cases. No physical camera, screen-reader or hosted acceptance is inferred. |
| Accessibility | 24 Chromium axe scans on Home, Library, Plan, Progress, You and Workout. WCAG A and AA rule tags through 2.2. Zero reported violations after correcting light-theme contrast and the Plan edit label. Manual review is still needed for incomplete checks and assistive technology. |
| Reflow | 80 Chromium and WebKit checks on five primary destinations, from 320 to 2560 CSS pixels. Included landscape, tablet, compact wide, RTL, high text scale and 200% English and German samples. No document overflow or out-of-bounds text in the sampled controls. Actual hinges, screen cutouts and every locale were not tested on hardware. |
| Interaction fallback | Eight Chromium and WebKit cases covered keyboard focus, pose loading, system and in-app motion reduction, and a simulated missing station image directory. Enter opened Routines in every case. |
| Release build | Production Vite build passed. Bundle syntax passed all eight checks. First-load budget measured 875.5 kB script and 61.5 kB CSS gzipped. Locale checks covered 25 packs with 6,317 keys each and 5,019 source strings. The bundle CSS budget has little remaining room. |

### Local performance

Seven alternating pairs of fresh Chromium contexts loaded a 390 × 844 synthetic scheduled day from local Vite previews with empty HTTP caches, external requests blocked, service workers blocked and no CPU or network throttling. After loading Home, the script tapped Explore and returned to Home. These are local browser observations with concurrent work on the test Windows host. The same device and fixture were used on each side. Values below show medians and nearest-rank 75th percentiles.

| Metric | Before | After | Target |
|---|---|---|---|
| Largest contentful paint | 300 / 424 ms | 580 / 588 ms | ≤ 2,500 ms |
| First contentful paint | 108 / 156 ms | 104 / 120 ms | Informational |
| Cumulative layout shift | 0.00036 / 0.01227 | 0.00269 / 0.00269 | ≤ 0.1 |
| Longest observed interaction event per pair of taps | 32 / 32 ms | 32 / 32 ms | Field INP target ≤ 200 ms |
| Page resource transfer, median | 1,466,033 bytes | 1,579,472 bytes | Informational |
| Home art encoded, median | 53,728 bytes | 159,450 bytes | Subset of page resources |

The extra artwork raised median transfer by 113,439 bytes and median LCP by 280 ms. The notebook image became a new LCP candidate after the connection label. The local measurements stayed inside the LCP and CLS targets. Event Timing samples are a diagnostic proxy only. Field INP, sustained device frame rates and slow-network performance were not established.

## Release and rollback

The changes can be reviewed and reverted on the frontend branch. Before merge, leave the draft unmerged to keep existing builds intact. After a merge, revert the squash or the merge commit against its first parent in a new review branch. If the individual commits were retained, revert this series newest first through the asset commit. Keep the base branch's checkout translations and timer correction. Rebuild the frontend, run the test suite and refresh the normal asset cache. There is no data migration, account change or database rollback.

The local companion includes the original audit, paired images, raw observations and the exact file list. It deliberately excludes production records, third-party reference exercise imagery and service credentials. The work is ready for review. Participant studies with older adults, physical device testing, production deployment and hosted acceptance remain outside these results.
