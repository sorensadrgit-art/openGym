# IronVane universal adaptive UX: evidence, implementation and verification

## Status and scope

| Item | Record |
|---|---|
| Baseline | `main`, `6750dde06abb44872ad07de51be8197a43890738`, the merge of PR #241 |
| Inspection date | 2026-12-09 UTC / 2026-12-08 America/New_York |
| Working branch | `next/ironvane-universal-adaptive-ux` |
| Authorization | Owner-requested repository audit, adaptive UX design, implementation and verification |
| Delivery | Implemented and verified as a draft-PR candidate on `sorensadrgit-art/openGym`; owner reviews and merges |
| Deployment | No deployment or production promotion is part of this work |
| Evidence distinction | Sections 1–4 describe the inspected baseline. Sections 5–7 describe the implemented source and its preservation rules. Section 8 and the linked evidence distinguish captured observations from final acceptance results. |

The mission is to make the existing application easier to find, read and operate across phone,
foldable, tablet, laptop, desktop and ultrawide viewports. Logging a workout, finding an exercise
and understanding progress remain the primary journeys. The implementation improves the current
React application and its components; it does not introduce a new framework, backend, account
system, training model or parallel mobile application.

Read this with [AGENTS.md](../../AGENTS.md), [NEXT-STEPS.md](NEXT-STEPS.md),
[START-HERE.md](START-HERE.md), [CLAUDE.md](../../CLAUDE.md) and the relevant
[ADRs](adr/). This document records the owner's new task; the historical roadmap queue does not
replace that authorization.

## 1. Evidence map and stack audit

The slash-command brief is treated as a sequence of deliverables: repository evidence, stack
constraints, wireframes, tokens/components, responsive behavior, dashboard hierarchy, states,
accessibility, motion and verification. These names do not imply that a renderer, measurement or
test ran.

| Concern | Source of truth | Consequence for this change |
|---|---|---|
| Application/runtime | `frontend/package.json`, `frontend/vite.config.js` | React 19 + Vite, plain JavaScript, Router and Zustand stay. Reuse installed `motion`, Three.js, ECharts and MediaPipe only where already appropriate. |
| Entry and routes | `frontend/src/App.jsx` | Hash routes, lazy screens, authentication, exit-edit guard, scroll restoration and cloud lifecycle stay intact. |
| Persistent domain state | `frontend/src/store/useStore.js` | `S` remains the one profile state; local persistence, ownership and stamped sync remain its responsibility. |
| Ephemeral UI | `frontend/src/store/useUI.js`, `components/Modals.jsx` | Reuse the sheet/dialog, toast and timer systems; discovery does not need new persisted preferences. |
| Navigation | `components/TabBar.jsx`, `TabBar.css`, `lib/nav.js` | Keep the five-position navigation, including the central Start/Resume action. Extend its route understanding rather than duplicating navigation per device. |
| Existing discovery | `lib/app-help.js`, `views/settings-pages.js`, `lib/tour.js` | Reuse local indexed help/settings matching, translations, keyword folding and visibility rules. No remote search provider. |
| Visual system | `frontend/src/index.css`, `lib/accent.js`, `lib/look.js` | Extend semantic tokens and adaptive layout variables; preserve dark/light/system, accent and look choices. |
| Module visibility | `frontend/src/lib/modules.js` | Every new feature entry uses `isOn(S, id)` and current configuration. Hiding a module never deletes its data. |
| API | `api/server.js`, `api/openapi.yaml`, `frontend/src/lib/api.js` | Plain `node:http`; 151 documented path entries at baseline. Existing JSON request/error contracts remain unchanged. |
| Training storage | `api/server.js`, `api/durable.js` | `DATA_DIR/db.json` and `state-<uid>.json`; temp write, fsync, rename and directory sync. No database migration. |
| Sync | `frontend/src/lib/sync-merge.js`, `api/sync-stamps.js` | Revision/409 retry, field stamps, tombstones and intentional frontend/API parity remain untouched. |
| Hosted identity | `frontend/src/lib/cloud/`, `api/oidc/`, `supabase/README.md` | Supabase identity/profile/billing is beside the API. Workouts are not in Supabase. |
| Edition boundary | `lib/edition.js`, `lib/edition.test.js`, ADR 0008 | Cloud imports stay dynamic and gated; default build has no hosted account code or new third-party calls. |
| Assistant integrations | `mcp/src/server.js`, `api/tokens.js`, `api/oauth.js` | 22 MCP tools at baseline, separately scoped. Core workout UI never depends on their availability. |
| Universal web decision | `adr/0016-universal-web-app.md` | One PWA; no reintroduction of removed native shells, native mirrors or watch bridges. |
| Media | `NOTICE.md`, `adr/0009-media-licence.md`, `catalogue/media/NOTICE.md` | Preserve attribution/licences and the 180px restriction. Licensed exercise media is not sent to models. |
| Verification | `frontend/e2e/`, `frontend/bundle-budget.json`, `scripts/web-acceptance.sh` | Extend existing suites; preserve network isolation, Safari 15.5 syntax and bundle guards. |

Some older prose in `CLAUDE.md` and `docs/product/DATA_CONTRACTS.md` still describes native
mirrors. ADR 0016 and the current source supersede those statements. The December 6 feature
inventory is useful as an index, but several of its planned entries have since shipped in
PRs #210 through #241. Current source, rather than an old status label, determines availability.

### Contract boundaries

| Boundary | Requirement |
|---|---|
| Local save versus cloud sync | Reuse `useStore`'s `sync.status`: `local`, `auth`, `offline`, `error`, `held`, `pending`, `ok`. Do not announce server success when only local persistence has occurred. |
| Edits | Use existing store actions and pure helpers; no direct replacement of serialized profile state for a UI preference. |
| Optional collections | Read `nutritionEntries`, `importedActivities`, `providerLinks`, `hydrationEntries` through `visibleOptionalEntries`; retained tombstoned rows are not live UI data. |
| Newer maps | Preserve `exGoals`, `vitals`, `periodGoals` and matching frontend/API stamp rules. Use `periodGoalsOf`/`withPeriodGoal`; deleting a goal must not reveal a hidden duplicate. |
| Numeric input | Blank input and `validity.badInput` are distinct. A partial `-` or `1e` must not clear a saved target. |
| Workout semantics | Existing helpers decide main work, mobility/cool-down exclusions, missed attempts, progression, PRs, units and routine variants. Dashboard layout does not recalculate them independently. |
| Cloud sessions | `cloud/server-link.js` and `cloud/link-watch.js` keep the hosted identity and API profile aligned across tabs, sign-out and reload. Shell work must preserve their lifetime. |
| Module/server/role gates | A route's existence is not permission or availability. Use current module choices, server config and authenticated roles before displaying actionable directory entries. |
| Translation | Use `t()` and the existing 25-pack checks; preserve pt-BR overrides, RTL, long labels and locale-aware display. |

## 2. Complete application route map at baseline

All listed paths are hash routes, for example `/#/library`. `App.jsx` renders `Login` in place
when there is neither a signed-in API user nor a guest profile. The Cloud `/account` screen is a
special entry before that gate. Query strings and location state are part of existing journeys
and must survive navigation from search results.

| Route | Screen and capability | Existing entry path or relationship | Availability |
|---|---|---|---|
| `/home` | Today dashboard, current plan, start/resume, enabled contextual cards | Today navigation | Core |
| `/checkin` | Gym check-in and membership cards | Today/check-in controls | `checkin` module |
| `/plan` | Routines, weekly scheduling and rotation | Plan navigation | Core |
| `/plan/r/:id` | Edit a routine and its slots | Plan routine action | Core, selected routine |
| `/plan/programmes` | Multi-week programmes | Plan/programme controls | Core |
| `/plan/prog/:id` | Programme editor | Programme action | Core, selected programme |
| `/workout` | Active, backfilled or edited workout | Start/Resume; History edit | Core; active session owns full screen |
| `/stats` | Progress, exercise trends, records, goals, enabled body/health cards | Progress navigation | Core with module-gated sections |
| `/history` | Workout and activity history, review/edit/repeat | Progress/history controls | Core |
| `/library` | Exercise search, filters, favourites and selection | Library navigation | Core |
| `/muscles` | Muscle explorer and exercises | Library or Progress body map | Core; origin changes parent navigation |
| `/community` | Shared exercises/plans/sounds on this server | Library/integration controls | `community` route gate; screen also requires server support |
| `/structural-balance` | Strength/balance comparison | Progress | Core route; relevant module/readiness rules remain in screen |
| `/tools` | Training calculators and tools | Progress | Core |
| `/start` | Find my plan/onboarding | First-run and plan actions | Core |
| `/learn` | Guides, playable learning sessions and skill ladders | Existing learning/help links | Core |
| `/journal` | Notes/journal folders | Existing Today/Progress links | Core |
| `/progress-photos` | Progress photos and comparisons | Body/Progress | `body` module |
| `/measurements` | Body measurements and typed custom fields | Body/Progress | `body` module |
| `/nutrition` | Nutrition screen | Nutrition card/module | `nutrition` module, opt-in |
| `/addons` | Extension Lab: anatomy, activity import, trends, food, movement and progression tools | Settings integrations and existing links | Core route; individual features have their own gates |
| `/connect/:id` | Assistant OAuth consent request | External assistant handoff | API session and valid consent request; kept through sign-in |
| `/assistants` | Connect the app to an assistant subscription | Settings integration/help entry | Screen's existing account/server rules |
| `/settings` | Settings root and account overview | Today settings control | Core; beginner root may be shortened |
| `/app-help` | App help via SettingsRoute | Settings/help | Core |
| `/settings/:page` | Indexed settings section | Settings or search with highlighted row | Page and row visibility rules |
| `/coach` | Coach conversation and validated proposals | Coach cards/actions | `coach` module; screen checks server/provider availability |
| `/coach/intake` | Coach intake | Coach planning flow | `coach` module and screen checks |
| `/coach/proposal` | Compatibility redirect to `/coach` | Existing/deep link | `coach` module |
| `/admin` | Server administration | Account/admin entry | `user.admin`; waits for boot before redirecting |
| `/trainer` | Trainer/gym dashboard | Authorized account/trainer controls | Signed-in route; screen checks config/roles |
| `/trainer/m/:id` | Trainer member details | Trainer dashboard | Signed-in route; screen and API check scope |
| `/account` | Hosted account, email confirmation/reset and hosted consent | Cloud login/email/OIDC | Cloud build only, including before API login |
| `*` | Redirect to `/home` | Unknown or unavailable route | Existing catch-all |

The directory must not manufacture parameterized destinations such as a member, routine or
OAuth request id. Those remain contextual actions. Search may open a verified parent screen;
it must preserve the existing screen's validation and permission checks.

### Settings subroutes

`views/settings-pages.js` owns the following page ids, search labels and predicates. The
directory delegates matching to this index instead of maintaining another list of settings.

| Page id | Purpose | Gate or parent |
|---|---|---|
| `modules` | Feature choices and presets | Core |
| `workout` | Workout presentation and controls | Core |
| `alerts` | Timer sounds/alerts | Capability-dependent rows |
| `reminders` | Workout/check-in reminders | Signed-in; push capability for applicable rows |
| `plan` | Plan and schedule settings | Core |
| `units` | Units, language and display precision | Core |
| `equipment` | Equipment profiles, active gym, bars/plates/stacks | Core |
| `look` | Theme, accent, Home, icons | Core |
| `integrations` | Available connections | Rows retain server/module rules |
| `data` | Backup, export, import and storage | Capability/account-dependent rows |
| `about` | App/update/install information | Browser-specific install help |
| `account` | Profile, identity and session controls | Signed-in/guest-specific rows |
| `advanced` | Fine-tuning | Under Workout |
| `voice` | Spoken cue settings | Under Timer alerts |
| `api-tokens` | Scoped API/MCP credentials | Integrations module, signed-in, server tokens on, not demo |
| `trainer` | Trainer/gym sharing | Signed-in, server trainers on, not demo |
| `themes` | Seasonal theme choices | Seasonal module, under Look |

## 3. Verified capability map

This map groups related implemented behavior by the journey that exposes it. It does not treat
provider configuration, physical-device behavior or named review of educational content as
verified simply because the implementation exists.

| Journey | Implemented capability families | Main evidence |
|---|---|---|
| Start and complete training | Routine or selected exercise start, resume, card/list/compact layouts, guided flow, pause, rest timer, warm-ups, plate math, set shorthand, RIR/RPE, supersets/circuits/EMOM/intervals, timed/distance/cardio logging, notes/media/tags, finish/undo | `views/Workout.jsx`, `components/StartSheets.jsx`, `lib/workout-model.js`, `lib/finish-workout.js`, `store/useCircuit.js` |
| Choose exercises | Catalogue and custom entries, ranked/typo-tolerant search, muscle/equipment/type/level/pattern filters, favourites, aliases, substitution, merge, selected-exercise workout start, list/grid view | `views/Library.jsx`, `lib/exercises.js`, `lib/equipment.js`, `lib/similar-exercises.js`, `sheets.jsx` |
| Plan training | Routine create/copy/archive/folder/reorder/share, schedule/day override, rotation queue, programmes, variants, starter plans, deterministic Find my plan, Coach proposal preview | `views/Plan.jsx`, `views/Programmes.jsx`, `lib/planner.js`, `lib/rotation.js`, `lib/programmes.js`, `api/coach/core/plan-generator.js` |
| Read progress | Exercise history/e1RM, volume/time/distance, strength and structural balance, heatmap, weekly muscle sets, recovery, cardio goals, per-exercise goals and period goals | `views/Stats.jsx`, `views/History.jsx`, `lib/onerm.js`, `lib/muscle-targets.js`, `lib/period-goals.js` |
| Review or repair a log | Workout details, past logging, edit, repeat, save as routine, export, deletion/undo | `lib/session-edit.js`, `lib/session-repeat.js`, `components/RoutineFromWorkout.jsx`, `sheets.jsx` |
| Track body/context | Weigh-ins and goal/rate, measurements/custom units, progress photos, daily check-in, vitals and file imports, notes/journal | `views/Measurements.jsx`, `views/ProgressPhotos.jsx`, `views/Journal.jsx`, `lib/vitals.js`, `lib/health-import.js` |
| Food and hydration | Opt-in diary, portions and totals, targets, barcode lookup, hydration, imported nutrition records, optional NutriTrace/Open Food Facts paths | `views/Nutrition.jsx`, `components/FoodDiary.jsx`, `components/nutrition/`, `api/food-lookup.js` |
| Learn | Glossary, guides, playable sessions, skill ladders, tour, load-finding and first-use help | `views/Learn.jsx`, `views/Onboarding.jsx`, `components/Term.jsx`, `lib/learn-sessions.js` |
| Inspect movement/anatomy | 2D muscle map, lazy 3D anatomy with fallback, mannequin demos, opt-in on-device movement lab, progression explanation | `components/AnatomyViewer.jsx`, `components/MovementLab.jsx`, `components/ProgressionLab.jsx`, `views/Addons.jsx` |
| Get Coach help | Plan/review/ask/adapt/debrief/help, consent, quota/provider feedback, validated preview and explicit apply | `api/coach/`, `components/CoachActions.jsx`, `views/CoachChat.jsx` |
| Connect and share | Scoped MCP/OAuth, assistant directory, calendar feed, optional webhooks/provider links, server community and trainer/studio sharing | `mcp/src/server.js`, `api/integrations/`, `api/trainers/`, `api/library/` |
| Maintain account/data | Passkeys/password/OIDC/guest, Cloud identity, cross-tab isolation, export/restore, media and WebDAV backup, sync feedback, sign-out/delete | `store/useStore.js`, `lib/cloud/`, `views/Settings.jsx`, `lib/backup*.js` |
| Personalize | Dark/light/system theme, accent, density/look, language/units, equipment, Home cards, modules/presets, sounds, seasonal extras | `lib/modules.js`, `lib/accent.js`, `views/settings-pages.js` |

### Optional-module map

| Group | Module ids | Default and preservation rule |
|---|---|---|
| Training | `effort`, `plates`, `strength`, `videos`, `checkin`, `bodyfocus` | Existing missing choices stay on; `checkin` retains its legacy preference fallback. |
| Body and health | `body`, `nutrition`, `health` | Nutrition is opt-in/off by default; other missing choices stay on. |
| Extras | `motivation`, `coach`, `integrations`, `community`, `seasonal` | Existing missing choices stay on; server-dependent capabilities retain additional gates. |

The core log/plan/history/library/basic-progress paths are not modules. Disabling a module
removes its surfaces, search hits and relevant work without removing the stored history.
Modules can still be found through the existing Settings index so the user can change choices.

## 4. Source-based UX findings

These are inspected code findings, not screenshot or usability-study conclusions. Runtime
evidence must confirm their effect and the correction before it is reported as verified.

| ID | Baseline observation | Evidence | Implemented correction |
|---|---|---|---|
| UX-01 | The five-position navigation exposes core tasks; secondary capabilities are spread across cards, Settings, Learn and Extension Lab. Local app-help matching exists but is not a persistent shell entry. | `TabBar.jsx`, `lib/app-help.js`, `views/settings-pages.js` | Added `AppNavigator`: one searchable, availability-aware directory for existing destinations and Settings/Learn matches. |
| UX-02 | The parent-tab map omits several secondary routes, so they have no corresponding primary navigation indication. | `TabBar.jsx` `PARENT` | Centralized the complete route-parent classification in `lib/app-navigation.js`, with deep-link regression cases. |
| UX-03 | Home uses CSS multi-column flow above 1240px. Its visual fill order can differ from the row-by-row order a wide-screen user expects. | `index.css` `.narrow.iv-home { columns:2 }` | Replaced columns with a DOM-order grid. The heading and training card precede optional nutrition; BodyFocus follows training feedback. |
| UX-04 | Widths and fixed-action positioning are local literals. Library's fixed CTA is centered at viewport `left:50%` while desktop reserves a 240px sidebar. | `Library.css`, `TabBar.css`, `index.css` | Added central layout tokens and responsive widths; fixed actions account for the sidebar, RTL and the measured rest-timer height. |
| UX-05 | Lazy routes use blank Suspense fallbacks. An accessible Skeleton component already exists. | `App.jsx`, `lib/lazy-view.jsx`, `components/Skeleton.jsx` | Added `RouteLoading` using the existing status-labelled Skeleton, including the Addons route. Lazy component identity remains stable. |
| UX-06 | CardHead's primary button includes visible eyebrow/title/subtitle but names itself with only the title. Home has a recorded axe `label-content-name-mismatch` exemption. | `components/CardHead.jsx`, `e2e/a11y.e2e.mjs` | Included all visible label text in reading order and removed the Home exemption. Added a dedicated accessible-name regression. |
| UX-07 | Existing responsive matrix stops at 1920px and does not cover Plan/Progress in that matrix. | `e2e/responsive-acceptance.e2e.mjs` | Extended the same harness to 2560px, Plan, Progress, Home order and preview geometry; added directory interaction coverage. |
| UX-08 | Profile and server availability rules are already detailed and testable; copying their logic into a separate search list would drift. | `modules.js`, `settings-pages.js`, `api/config`, `lib/app-help.js` | Reused current module/server/role predicates and the existing help index. Search receives the same live profile and supported-device context as Settings. |

## 5. UX and adaptive layout decisions

### Information hierarchy

1. **Training now:** Today, current session, Start/Resume and the existing workout picker remain
   the shortest path. No new confirmation precedes logging a set.
2. **Plan and discover:** Plan and Library remain primary. Existing contextual actions perform
   routine changes, exercise selection and filtering.
3. **Read progress:** Progress retains real data and existing selectors; History, measurements,
   photos and goals are reachable through existing actions and the directory.
4. **Find a capability:** The directory opens existing destinations and matching Settings rows,
   with useful local search. It does not generate plans, mutate data or imply a server is ready.
5. **Stay oriented:** Secondary routes highlight their primary section. Parameterized actions
   keep their screen-level context and existing back behavior.

The shell directory entry is hidden during an active full-screen workout and on the Coach
conversation, where the existing session controls/composer own the viewport. A keyboard shortcut
must honor the same visibility and modal rules, and must not steal editing keystrokes. Closing
the directory returns focus to its opener. Search result navigation closes the sheet using the
existing modal lifecycle and preserves result query/location state.

When a query belongs in the exercise catalogue, the Library exit carries that text through
`location.state.librarySearch` to the existing Library search. The handoff initializes or updates
that field without clearing already selected exercises or gym filters, and does not add an
exercise or write training data. Existing Library matching remains the search authority.

The implemented shared parent map in `lib/app-navigation.js` is:

| Primary section | Secondary routes assigned to it |
|---|---|
| Today (`home`) | Root, `checkin`, `settings` and children, `account`, `app-help`, `trainer` and children, `admin`, `nutrition`, `connect` and children, `assistants` |
| Plan (`plan`) | `plan` and children, `start`, `coach` and children |
| Library (`library`) | `library`, `muscles`, `learn`, `community`, `addons` |
| Progress (`stats`) | `stats`, `history`, `journal`, `structural-balance`, `tools`, `progress-photos`, `measurements` |
| Workout action (`workout`) | `workout`; active-session navigation behavior remains unchanged |

The existing exception stays: `/muscles` opened with `location.state.from === '/stats'` belongs
to Progress. This classification describes navigation state, not route authorization. The
directory remains gated independently and does not start a workout or bypass its picker.

### Wireframes by available width

These are structural specifications, not generated screenshots. They describe one DOM and
shared components responding to available space. Breakpoints are layout transitions, not
assumptions about a device's brand or input method.

| Surface | Phone: 320 / 390px | Tablet/foldable: 768px | Laptop/desktop: 1024 / 1440px | Wide/ultrawide: 1920 / 2560px |
|---|---|---|---|---|
| Shell | Safe-area-aware bottom navigation; Today, Plan, Start/Resume, Library, Progress. Compact discoverable search entry above content. | Bottom navigation through 999px; roomier shared components, not a separate app. | Compact 112px sidebar at 1000-1239px, expanded 240px sidebar from 1240px; shell search stays visible. | Stable expanded sidebar; content has an intentional maximum width and balanced outer gutters. |
| Today | Header, training summary/start, enabled contextual cards in DOM order. Single column. | Shared single-column reading flow with additional space. | Lead training content followed by row-ordered secondary cards; two columns from 1240px. | Two columns at 1920px and three from 2200px, preserving DOM order without dense packing or `order`. |
| Library | Search and existing filters; list/grid choice; readable result rows. Fixed selection CTA clears nav/timer. | Results use available width without reducing touch targets. | Search/results content centered in the area beside sidebar; CTA uses the same content center. | Bounded result density; long names wrap; filters remain reachable with pointer and keyboard. |
| Plan/Progress | Vertical reading order with contextual sheets. | Existing grids/charts expand only with adequate room. | Purposeful wider content without changing domain data or interactions. | Keep chart/table labels legible; cap reading width instead of filling every pixel. |
| Directory | Sheet/dialog with heading, labelled search, available destinations and result/empty state; full useful width. | Same dialog with bounded width and scrollable results. | Same component, pointer and keyboard friendly; shortcut hint where appropriate. | Bounded readable panel; no duplicated desktop-only feature implementation. |
| Active workout | Full-screen existing session; immediate set actions; timer/finish controls stay clear. | Resize retains entered values, checked sets, timer and session. | Same controls with existing supported layout modes. | Bounded workout content; does not gain unrelated navigation or decoration. |

Fold/unfold verification changes viewport in the same live document. It checks session/state
continuity, not physical hinge detection. Hardware posture, actual display cutouts, on-device
keyboard and screen-reader behavior require separately recorded physical-device evidence.

### Visual identity

Use the current near-black/graphite surface ramp, strong heading hierarchy and tabular workout
numbers. Retain the user's accent for primary action and meaningful status. Neutral separators
and restrained raised surfaces provide depth. Avoid introducing large blur layers, decorative
3D, parallax, luminous gradients or motion before a log action. Existing opt-in themes remain
the user's choice; this task does not reset their profile preferences.

The implemented dark palette is obsidian `#08090b`, elevated backdrop `#101216`, and graphite
surfaces `#17191d`, `#22252a` and `#30343b`. Light-theme and custom-accent behavior remain under
the existing semantic token system. Contrast acceptance is recorded with the actual test
results, not inferred from the colour names or screenshots.

## 6. Tokens, components, interaction states and motion

### Token contract

The existing variables in `frontend/src/index.css` remain the palette/type authority.
`frontend/src/main.jsx` imports `adaptive.css` after `index.css`; it composes the existing
components and changes the central layout values at the documented breakpoints. The following
table reflects the implemented source. The toolbar space is measured because text size, locale
and breakpoint-specific margins can change its height.

| Adaptive variable | Implemented value | Purpose |
|---|---|---|
| `--iv-content-max` | `1440px`; `1600px` from 2200px viewport | Broad dashboard/search workspace ceiling. |
| `--iv-reading-max` | `720px` | Keep prose/forms readable. |
| `--iv-workspace-max` | `1120px`; `1280px` from 2200px viewport | Plan/Progress and chart workspace ceiling. |
| `--iv-grid-gap` | `16px`; `20px` from 640px; `24px` from 2200px | Consistent inter-card rhythm. |
| `--iv-sidebar-width` | `240px`; compact `112px` at 1000-1239px | One source for shell inset and fixed-action center. |
| `--iv-gutter` | `16px`; `24px` from 640px; `32px` from 1240px; `40px` from 2200px | Shared page inset. |
| `--iv-nav-offset` | `0px`; sidebar width while desktop navigation is present | Center fixed actions in available space, including RTL. |
| `--iv-control-min` | `44px` | Minimum new shell-control height. |
| `--iv-toolbar-space` | Measured on `#app`, including block margins | Keep the edge-swipe preview at the same content origin as the page it becomes. |

| Token family | Authority | Usage rule |
|---|---|---|
| Surfaces | `--bg`, `--bg-el`, `--surface`, `--surface-2`, `--surface-3`, `--surface-raised` | Semantic elevation; respect light/dark variants. |
| Text and separators | `--label`, `--label-2`, `--label-dim`, `--sep`, `--hair` | Preserve tested text contrast; decorative muted tokens are not a substitute for body copy. |
| Accent | `--acc`, `--acc-ink`, `--on-acc`, `--acc-soft`, `--acc-line`; `lib/accent.js` | Use contrasting ink/fill tokens; never overwrite saved accent for the redesign. |
| Typography | Existing `--fs-*`, `--lh-*`, `--ls-*` variables | Rem-based type; long/localized text wraps; key metrics use tabular numbers. |
| Geometry | Existing `--r-*`, `--pad` | Reuse component geometry; avoid an unrelated card system. |
| Adaptive layout | Central content maximum, wide content maximum, page gutter, grid gap and sidebar inset | One source for page widths and fixed-action alignment; account for RTL logical positioning. |
| Safe areas and overlays | `--sat`, `--sab`, `--conn`, `--tabbar-height`, `--rest-bar-height` | Keep controls out of navigation/timer/safe-area overlap; measured sizes win over guesses. |
| Motion | Existing `--fast:140ms`, `--med:220ms`, `--ease` | Reuse durations/easing. Reduced motion removes nonessential transitions and shimmer. |
| Input | Existing semantic buttons, focus ring and minimum target rules | New standalone actions aim for at least 44px target dimensions; coarse pointers do not inherit mouse-only controls. |

### Component reuse/ownership

| Component or module | Role in this work | Preservation rule |
|---|---|---|
| `App.jsx` | Mount discovery, route loading feedback and shell affordance | Keep auth watchers, edit guard, lazy imports, scroll restoration and workout/Coach ownership. |
| `TabBar.jsx` / `TabBar.css` | Parent-route indication and adaptive shell navigation | Preserve stable button component identity, Start hold/picker, Resume and root replace navigation. |
| `lib/app-navigation.js` and adjacent test | Shared parent map and verified directory metadata | Keep parameterized destinations contextual and current gates explicit. |
| `components/AppNavigator.jsx` / `.css` and adjacent test | Search toolbar and existing-sheet feature directory | No persistent profile state, no direct workout launch, no remote request. |
| `lib/app-help.js` / settings index | Local feature/settings search | Reuse matching, translation and visibility; no extra search request or profile state. |
| Existing sheet/dialog controls | Directory container, focus trap, Escape/back close | Reuse stacking, focus containment and focus-return behavior. |
| `RouteLoading.jsx` / `Skeleton.jsx` | Lazy route loading | One meaningful translated status; bars remain decorative; no shimmer under reduced motion. |
| `CardHead.jsx` | Shared actionable dashboard header | Accessible name includes visible label; trailing dismiss/action remains a separate button. |
| Home and shared stylesheet | DOM-order dashboard grid and adaptive tokens | Do not alter dashboard totals, filters, module choices or card content logic. |
| `adaptive.css` using the existing Library selectors | Content-aligned selection CTA and responsive density | Keep selection/start behavior, existing result actions, list/grid preference and focus order. |
| `views/Library.jsx` / search handoff regression | Continue a directory query in the existing exercise search | Accept the optional navigation-state query; preserve selected exercises, existing filters and data actions. |

The current Page owns the main landmark. `Addons` and `AppHelp` use ordinary content wrappers
under it, avoiding nested main landmarks. Preview pages remain inert and hidden from assistive
technology. The shell toolbar has one interactive navigator owner; when a toolbar-free route
previews a destination that needs a toolbar, a hidden, inert measurement instance supplies its
space without adding a shortcut listener or an actionable duplicate.

### Interaction-state specification

| State | Required presentation and behavior | Verification |
|---|---|---|
| Loading | Route Skeleton has a translated status and useful footprint; no blank flash presented as completed content. | Lazy-route component/browser case. |
| Empty | No invented activity/metrics. Directory has useful available default destinations; unmatched query states that there are no matches and allows editing/clearing. | Search empty query and no-match cases; no-data journey. |
| Error | Existing error boundary or inline error explains the failed operation and provides its existing recovery. Unsaved input/session state survives where current contract requires it. | Existing boundaries plus changed-component error coverage. |
| Success | Existing toast/status confirms an action; no celebratory blocker or delay before the next set. Navigation results show the destination. | Directory selection and normal workout journey. |
| Focus | Visible, unclipped focus ring; logical DOM order; opener restored on close; active navigation uses `aria-current`. | Keyboard, Escape/back, current-route and focus tests. |
| Disabled/unavailable | Use semantic disabled controls for a temporarily unavailable action; do not list gated destinations as working shortcuts. Configuration help can still be reached through its existing settings entry. | Modules off, guest, server absent and role cases. |
| Press/hover | Immediate feedback; hover is supplemental, never the only way to discover or activate. | Pointer hit tests, touch tap and keyboard activation. |
| Offline/pending | Existing sync indicator accurately distinguishes local storage, queued work, errors and confirmed server state. | Existing sync tests; do not replace their state machine. |
| Resize | Existing component and domain state continue across navigation breakpoint/viewport changes. | Mid-workout resize with entered values, completed set and timer assertions. |

### Motion handoff

Existing page transitions (`lib/page-motion.js`) and the sheet system provide the animation
language. New discovery feedback uses the current 140-220ms family; it never delays activation
or awaits an animation before saving. Keep transition targets to opacity/transform where a
transition is useful. Do not animate the data grid into a different reading order. Reuse
existing reduced-motion CSS and check the open directory/sheet after the preference changes.
No new animation dependency, continuous background motion, scroll interception or autoplay
media is required.

The new shell toolbar's rendered height is included in the existing edge-swipe-back preview.
The measurement uses `ResizeObserver` plus resize handling, and keeps the existing Page key,
promotion and saved scroll position. This addresses same-shell and toolbar-free source routes
without replacing the gesture system.

## 7. Implementation boundaries and ownership

| Workstream | Owned change | Evidence required |
|---|---|---|
| Repository evidence/documentation | This document and the minimal current-state correction in NEXT-STEPS | Baseline source paths and an explicit distinction between source/design/runtime claims. |
| Feature discovery/navigation | Existing local help reuse, feature directory, gated destination metadata, shortcut and parent-route mapping | Matching, visibility, no data mutation, keyboard/focus, navigation and resize tests. |
| Adaptive shell/layout | Central layout tokens, Today DOM-order grid, available-space widths, Library fixed-action positioning, route Skeleton, CardHead correction | Seven requested widths, visual comparison, hit targets, overflow and axe checks. |
| Verification/integration | Baseline and final commands, browser evidence, review and draft PR | Actual commands, exit codes, counts, screenshots, remaining limitations; no inferred pass. |

Application source owners coordinate shared files before editing. Documentation work changes
this file, the evidence index and the small NEXT-STEPS status note. No changes are needed in backend routes,
authentication/session logic, data schemas, migrations, sync reducers, training calculations,
provider credentials, hosted settings or production aliases.

## 8. Verification plan and evidence record

### Required viewport and input matrix

| Width | Representative height | Required checks |
|---|---|---|
| 320px | 640px | Narrow layout, long labels, horizontal overflow, readable numeric inputs, clear fixed actions. |
| 390px | 844px | Phone journey, touch targets, directory, workout logging, sheets and timer. |
| 768px | 1024px | Tablet/foldable available space, focus order and live resize continuity. |
| 1024px | 768px | Sidebar transition, content inset, fixed CTA and keyboard navigation. |
| 1440px | 900px | Desktop dashboard, Plan/Library/Progress density and discoverability. |
| 1920px | 1080px | Wide content bounds, chart/readability, CTA alignment. |
| 2560px | 1440px | Ultrawide maximum widths, intentional gutters and stable navigation. |

Use mouse, keyboard and touch emulation. Include reduced motion, large text/zoom and RTL cases
from the existing harness. A browser viewport result is not a physical-device or screen-reader
certification. Axe serious/critical checks do not establish complete WCAG conformance.

### Screenshot evidence procedure

- Capture before and after from the same baseline/seed, viewport, locale, theme and route.
- Use only synthetic local guest data and the throwaway API fixture. Do not use production
  accounts or connected personal workout history.
- Use `frontend/e2e/media-safe-fixtures.mjs`; block real catalogue stills, clips, photos and demos
  before navigation. WebKit also needs the established `media-src 'none'` document-response
  pattern so native media loading cannot bypass interception.
- Disable service workers and unfiltered trace/video/automatic screenshots for model-facing
  evidence. Inspect the saved image before using it as evidence.
- Save baseline captures before the next Playwright run cleans its result directory. The
  responsive harness supports `IV_W4_SCREENSHOTS=1` when `E2E_TEXT_ONLY` is not `1`.
- Do not use a screenshot of source/rendered fallback as proof of a working provider, stored
  workout, real phone, timing measurement or production deployment.

### Verification results

| Gate | Planned command or evidence | Status in this document |
|---|---|---|
| Baseline frontend | `cd frontend && npx vitest run --maxWorkers=8` | PASS: 953 files, 10,751 tests on `6750dde` |
| Changed UI regressions | Focused Vitest cases for directory, navigation, loading, CardHead and Library handoff | PASS in focused runs; included again in the full frontend run |
| Full frontend | `cd frontend && npm test -- --maxWorkers=8` | PASS on final application source: 956 files, 10,822 tests; exit 0. Baseline was 953 files / 10,751 tests. |
| API | `cd api && npm test` | 1,509 passed / 3 failed of 1,512; targeted rerun resolved the origin-log timing failure, leaving two environment-blocked Unix-socket cases. See limits below. |
| MCP | `cd mcp && npm test`; `npm run check:node-loadable` | PASS: 192 tests across 11 files; complete import graph loads in plain Node |
| Build | `cd frontend && npm run build` | PASS; default web build |
| Safari 15.5 syntax | `scripts/check-bundle-syntax.test.mjs` in the full frontend run | PASS as part of the full suite; this verifies bundle syntax, not Safari hardware |
| Bundle | `cd frontend && node scripts/check-bundle-budget.mjs dist` | PASS: 892,333 gzip bytes JS; 60,109 gzip bytes CSS; budgets unchanged |
| Locale/source strings | Existing `check-locales.mjs` and `check-source-strings.mjs --strict` | PASS: 25 packs / 6,061 keys each; 4,811 source translation strings present |
| Responsive/interaction/axe | Existing Playwright suites extended for all seven widths and changed discovery behavior | PASS: 81 directory/responsive cases across three default projects; five main-screen axe cases in each project; Home accessibility waiver removed |
| Both browser engines | Chromium and WebKit, default and Cloud fixture projects | Complete 389-case membership executed: 383 initially passed, 3 initially failed, 3 existing skips. Correct media staging resolves two failures; isolated tour replay passes but its initial instability remains recorded. See matrix below. |
| Complete local gate | `npm run web-acceptance` from repository root | BLOCKED at the unchanged API tests; subsequent gates were run individually. This is not a passing complete gate. |
| Before/after review | Media-safe paired screenshots and observed issues | PASS: 28 baseline + 30 final images, seven widths; no overflow, external requests, page errors or licensed-media responses during capture |

The first-load budget is **950,000 gzip bytes JS and 62,000 gzip bytes CSS** in
`frontend/bundle-budget.json`. Guides/Learn text stay lazy; the default bundle excludes Cloud
account code. Do not increase limits, remove tests, add exclusions or raise timeouts to obtain
a pass. The current executable CI uses Node 26; older setup prose mentions Node 22. Record the
actual runtime used for each run.

`npm run web-acceptance` additionally covers the API/MCP plain-Node checks, fatigue probe,
catalogue generation/media licence checks, Coach assets, API docs, dependency audit and full
browser matrix. A focused browser or build result is not a passing complete gate. Registry,
browser or environment blockers must be stated precisely.

### Complete browser matrix and follow-up observations

The [browser run record](evidence/ironvane-adaptive/browser-results.json) preserves initial
results separately from setup corrections and isolated follow-ups. All projects used the final
application source, zero retries and the repository's original assertions and timeouts.

| Project | Cases | Initial pass | Initial failure | Existing skip |
|---|---:|---:|---:|---:|
| Chromium | 119 | 117 | 2 | 0 |
| Pixel | 119 | 118 | 0 | 1 |
| WebKit | 119 | 116 | 1 | 2 |
| Cloud Chromium | 16 | 16 | 0 | 0 |
| Cloud WebKit | 16 | 16 | 0 | 0 |
| **Total** | **389** | **383** | **3** | **3** |

Two initial failures were the same exercise-media case in Chromium and WebKit. The temporary
direct runner had omitted the normal catalogue media/photo staging commands. Applying those
unchanged repository commands to the same build resolved the setup omission: the original
case passed in all three default profiles. No application or test change was needed, and the
build index hash remained unchanged. With that correction, the matrix accounts for **385 passes,
one retained initial tour failure and three existing skips**.

The remaining initial failure was the tour's final replay assertion in Chromium after all eight
steps completed. That exact final-source case passed on an isolated rerun. The unchanged
baseline also failed the tour test in isolation, but at a different checkpoint: finding Settings
after reload. Those observations indicate instability in the flow; they do not prove an identical
cause or turn the first run into a clean pass. All 386 non-skipped cases have a passing observation
after the setup correction and isolated rerun, but **the complete browser matrix is not reported
as a clean first-pass result**. Tour replay stability remains an unresolved acceptance item.

The three skips already exist in the repository: Coach timeout/recovery is Chromium-only
(skipped in Pixel and WebKit), and the fake-camera Movement Lab case is skipped in WebKit.
No new skip, retry, timeout increase or assertion exception was added. The Chromium group's
119 completed cases are recorded from its console output because the original multi-project
process was interrupted after that group completed; it did not flush a JSON report. The other
groups retain structured run summaries. Duplicate Pixel cases from that interrupted process
are excluded from the 389-case membership.

The 81 directory/responsive cases passed across Chromium, Pixel and WebKit. They cover all
seven requested widths plus the suite's existing narrow/landscape cases, search handoff,
module/context gates, keyboard and touch operation, focus, reduced motion, RTL, zoom,
live resize without losing workout values or timer state, and swipe-preview geometry.
Cloud's 32 cases and Pixel's 118 runnable cases passed without a failure in their complete
project runs. These are synthetic local journeys, not live-provider or physical-device results.

### Visual evidence and independent review

The [paired screenshot index](evidence/ironvane-adaptive/README.md) links Today, Plan, Library
and Progress at all seven requested widths, plus the new directory at phone and desktop sizes.
The capture fixture is synthetic and reused across both builds. Its recorded setup is in the
[baseline manifest](evidence/ironvane-adaptive/before/manifest.json). Captures use dark mode,
the IronVane accent, English and media placeholders; they do not represent every theme, locale,
state or physical device.

Source review and inspection of the initial captures show the intended hierarchy and layout:
training leads Home; optional body exploration follows training feedback; wide Plan presents
today's exercises beside the schedule; Progress places the exercise chart beside its monthly
summary; the 1024px rail is narrower and ultrawide content has an intentional ceiling. Home's
row-aligned grid leaves space below shorter cards. That is a deliberate consequence of keeping
visual and keyboard/reading order aligned; this change does not claim that every page becomes
shorter or that logging is measurably faster.

The independent review found two functional regressions in the first implementation. Both
have source corrections and dedicated regression coverage. Their corrected behavior passed
the final browser cases recorded above.

| Review finding | Observed effect | Correction in the working tree |
|---|---|---|
| Settings context parity | The first directory context omitted enabled Password, media export, Sync now and device-supported rows. | `AppNavigator` supplies the existing read-only capability helpers; `navigationSettingsContext` derives live media, sync, language and seasonal state. Unsupported, signed-out and module-off cases remain hidden. |
| Edge-swipe preview origin | Browser QA measured the preview heading roughly 51px above its promoted position at 390px and 55px at 768px, before the correction. A subsequent check isolated a 4px/8px collapsed-heading margin difference. | `AppToolbar` measures its actual block space; the preview uses it only for destinations with a toolbar. A passive measurement mode handles toolbar-free source routes without duplicate navigation behavior. Both live and preview pages use `flow-root` so descendant margins have the same geometry. |

Visual review also found a wrapped keyboard hint on the 320px non-touch capture. The trigger now
keeps the hint on one line where shown and hides it below 640px, as well as for coarse/non-hover
input. The keyboard shortcut remains available whenever its session, focus and route rules allow
it. The [final capture manifest](evidence/ironvane-adaptive/after/manifest.json) records the refreshed
screenshots from the final build, including per-image hashes and the shared synthetic fixture.

No additional actionable source defects were found in the reviewed parent-route map,
module/server/role gates, shortcut guards, sheet navigation, lazy component identity, CardHead
semantics or fixed-action RTL offsets. This is a scoped independent source review, not evidence
that every repository behavior was executed. The diff preserves schemas, API contracts,
authentication, sync and training calculations.

### Reproducible source and build record

The baseline is `6750dde06abb44872ad07de51be8197a43890738`; the working branch is
`next/ironvane-universal-adaptive-ux`. The [source manifest](evidence/ironvane-adaptive/source-manifest.json)
records SHA-256 digests of every changed frontend source and test file. The
[bundle record](evidence/ironvane-adaptive/bundle-metrics.json) records both builds' exact gzip
sizes, entry-file counts, budget results and `index.html` hashes. These fingerprints distinguish
the tested application from later documentation-only changes without a self-referential commit
identifier in this document.

The [test results record](evidence/ironvane-adaptive/unit-api-mcp-results.json) preserves the baseline
and final frontend counts, MCP results, API failure/rerun accounting, commands, exit statuses
and source fingerprint. Browser accounting is in the separate browser run record above.

Local verification uses **Node 24.22.3 / npm 11.21.3**. Repository CI specifies Node 26;
this local result is not a claim that Node 26 was executed here. Browser checks use Chromium
158.0.8127.0 supplied by a temporary QA runtime and the installed Playwright WebKit 27.2
headless WPE runtime. The normal Chromium CDN download returned HTTP 403; no browser package
or alternative runtime was added to application dependencies. The browser matrix retains all
five default/Cloud project memberships, one worker per isolated project group, zero retries,
the original assertions/timeouts, and the existing media and external-request guards.

The [individual gate record](evidence/ironvane-adaptive/static-checks.json) contains commands'
exit statuses and durations for the supplementary gates. All 13 passed: Coach plain-Node
imports; fatigue properties; production season-clock exclusion; locale and strict source-string
checks; catalogue validation and generation; media size and checksum rules; catalogue tests;
Coach assets; API documentation; and dependency audit. The fatigue probe executed 108,000
monotonic comparisons and 2,100 history-edit comparisons. The registry audit returned zero
known advisories in frontend, API and MCP, including development dependencies, at the time
of the run. This is an audit result, not a guarantee of future dependency safety.

### Accessibility correction found by the complete browser audit

After adding every visible card label to `aria-labelledby`, the full Home axe check still found
two `label-content-name-mismatch` violations. Adjacent spans exposed `At the gymCheck in`
as DOM text while the accessible name was `At the gym Check in`; the streak's title/subtitle
had the same boundary problem. `CardHead` now includes explicit whitespace between its label
spans. A regression first reproduced the mismatch and then passed. The pre-existing Home
waiver remains removed, so the browser gate enforces the corrected behavior.

### Remaining limits and release status

- **Complete local release gate is blocked.** Its API stage ran 1,512 cases: 1,509 passed and
  three failed. The cross-origin refusal test's log line was not yet available under concurrent
  load; it passed on the targeted rerun. The two existing recovery-CLI tests remain blocked
  because this execution environment refuses Unix-domain sockets (`listen/connect EPERM`),
  leaving no socket file for the permission check (`ENOENT`). API code, authentication,
  recovery behavior and the gate were not changed or bypassed to hide these failures.
- **Tour replay stability remains unresolved.** Chromium's initial complete-project run failed
  the final replay assertion; an isolated final-source rerun passed. The baseline also failed
  this flow, at a different checkpoint. The evidence preserves both results and does not label
  the initial browser matrix fully green.
- **Browser emulation is not physical-device acceptance.** Foldable hinge/safe-area behavior,
  real on-screen keyboards, iOS standalone behavior on hardware, cameras/sensors and platform
  installation still need the repository's owner device checklist. The adaptive widths,
  input emulation, live resize and reduced-motion tests establish only their recorded cases.
- **Automated accessibility is scoped.** Axe, keyboard/focus tests, RTL, touch and zoom checks
  do not replace VoiceOver/NVDA/TalkBack review or establish complete WCAG conformance.
- **Production and real providers were not exercised.** All browser data and identity fixtures
  are synthetic and local. This work does not claim a live deployment, real-provider sign-in,
  payment, notification delivery or a migrated user account.
- **Performance evidence is bounded.** Build size, lazy-content/default-edition guards and
  responsive behavior were checked. No real-user timing, frame-rate gain or broad performance
  improvement is claimed. Existing large lazy-content chunk warnings remain in the build.

Production was last recorded in NEXT-STEPS as web #206, API #201 and MCP #203, with later
integration work not deployed. That is repository-recorded history, not a live verification.
This redesign's local or preview evidence must not be presented as production evidence.
