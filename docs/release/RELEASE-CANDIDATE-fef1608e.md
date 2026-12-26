# Earlier choice: `fef1608e`

**Replaced on 2026-12-25 by [`f12f432d`](RELEASE-CANDIDATE-f12f432d.md), and the current choice is [`ef5a8da2`](RELEASE-CANDIDATE-ef5a8da2.md). Do not deploy from this page.** It is kept as the record of what was checked,
and of the fault that the new one fixes. The backup and deploy steps are on the new page.

| | |
|---|---|
| Commit | `fef1608ed954812d822373aa91424aef247cced5` (merge of [#413](https://github.com/sorensadrgit-art/openGym/pull/413)) |
| Live now | web `ef3174f9240036233c3b560c8fae573fec391da3`, API and MCP `c3378db406ee4a95f5253559fd8817fc3e1dbd57` |
| Added since `4649b8b8` | eight lines in three style sheets, and their tests: the list of plates and long weights in the Focus view, one Spanish word on Progress. Also six runners instead of four for the browser tests (#410), which does not ship |
| New since the live version | pushing the bar up to log a set, full-screen moments when you start and finish a workout, the redrawn year in review, the gym map, the journal binder, the flight from the opening to sign-in, the record moment on every screen, the Glass and Blocks looks, faster set ticks and a faster opening |
| People will notice | the above, and Glass instead of Bold for anyone who never picked a look |
| Not changed since `4649b8b8` | the API, the MCP server, the database, the functions, the Worker, the deploy workflow, the packages, and what the app stores |

## What was checked

Linux, Node 26, synthetic data. This covers code, build and lab speed. It does not cover staging, real phones, restores of
real data or the legal pages, so G16 to G20 and G22 stay open. **Nobody has used the new features on a real phone.**

| Check | Result |
|---|---|
| CI | green on the commit itself: frontend, layout, the six browser jobs (iPhone engine included) ([run 51834289348](https://github.com/sorensadrgit-art/openGym/actions/runs/51834289348)) and the Windows sign-in check ([run 51834289369](https://github.com/sorensadrgit-art/openGym/actions/runs/51834289369)). A later merge had cancelled part of the first run, so those jobs were started again. The API, MCP, Worker, image and catalogue jobs did not run on it. They last ran, and passed, on #410 ([run 51821932425](https://github.com/sorensadrgit-art/openGym/actions/runs/51821932425)). Only three style sheets, two browser tests and docs changed after that |
| Unit tests | frontend 12,382 passed; API 1,349 passed; MCP 277 passed; Worker and release tools 43 passed |
| Build, bundle size, Safari 15.5 syntax, languages, generated files, media | pass |
| Production dependencies | 0 known vulnerabilities in the app, the API and the MCP server |
| Lighthouse mobile, local copy | three runs in each mode. Normal motion: score 94 to 95, main content after 1.9 to 2.1 s, page blocked for 0.18 to 0.24 s. Reduced motion: 97 to 99, 1.9 to 2.0 s, 0.09 to 0.17 s. Targets: 90 and 2.5 s |
| Every changed line of app code since `4649b8b8` | read. Style rules only |
| The faults of `4649b8b8`, Chromium | the Focus view at 320, 375, 390, 412 and 440 px with 60, 102.5 and 182.5 kg, and 1002.5 and 1234.75 kg at Largest text: nothing is cut or runs over |
| Production build | digest `04fc93b4caa6c8695541e9ad86069b8edc7f850694c61dc4ae5cac9902d11895`, entry `assets/index-CGYBUnz3.js`. Built on the commit itself after a clean `npm ci`, as the deploy workflow does |
| Steps below | the three guest checks of step 3 pass on a local copy of this build, the app without a network included. The backup commands were rehearsed with `4649b8b8`, whose `api` folder is the same |
| The site's own security rules | this build behind the real Worker of the same commit, Chromium: the opening draws in its background worker, a guest starts a workout through the full-screen moment, finishes it, and finds it in History after a reload. No rule was broken and no script failed |
| From the live version to this one, and back | sync merges old and new copies without losing a workout or a look. In Chromium, an old tab showed no blank screen, and a reload always gave the served version. The live build was not on hand, so `4649b8b8` stood in for it there |

The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. A changed production variable changes it.

What the deploy steps rely on was read on 2026-12-25. At 18:33 UTC the live versions were the ones under [the way back](RELEASE-CANDIDATE-ef5a8da2.md#the-way-back), production had all
eight database updates, and Render showed no error or warning in the logs of the API and the MCP server since the release of 2026-12-24. At 19:49 UTC the site, the API and the MCP
server answered, the page was still the live version, and new sign-ups were paused.

## Known faults in it

**One workout with a missing or odd date breaks the whole Progress screen.** It shows "Something went wrong", and a reload does not help. No data is lost.
Tried with no date, an empty one, `2026-1-5`, `12/01/2026` and `2026-13-01`: this release fails on each, and the live version opens. It came with the rack of plates (#365).
The app itself always writes a good date, so it takes a restored or hand-made backup, or another program writing through the API. Whether a real profile holds such a row is not known.
The fix is [#417](https://github.com/sorensadrgit-art/openGym/pull/417). It is in `f12f432d`.

Two display limits also remain. Safari before version 16 cannot measure the box, so a very long weight can still lose part of its last
digit there. At the Largest text size, "entrenamientos" is still split on Progress in Spanish on phones (measured from 320 to 412 px). `main` keeps moving, and each new choice needs these checks again.
