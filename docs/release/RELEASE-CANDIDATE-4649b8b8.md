# Earlier choice: `4649b8b8`

**Replaced on 2026-12-25 by [`fef1608e`](RELEASE-CANDIDATE-fef1608e.md), and the current choice is [`ef5a8da2`](RELEASE-CANDIDATE-ef5a8da2.md). Do not deploy from this page.** It is kept as the record of what was checked,
and of the faults that the new one fixes. The backup and deploy steps are on the new page.

| | |
|---|---|
| Commit | `4649b8b8e066aa27a029ef5f4f798b7a5467fb22` (merge of [#407](https://github.com/sorensadrgit-art/openGym/pull/407)) |
| Live now | web `ef3174f9240036233c3b560c8fae573fec391da3`, API and MCP `c3378db406ee4a95f5253559fd8817fc3e1dbd57` |
| Added since `d8351869` | three style sheets, one attribute and their tests: captions and long weights in the set rows ([#406](https://github.com/sorensadrgit-art/openGym/pull/406)), one Italian word in the warm-up rows (#407) |
| New since the live version | the gym map, the journal binder, the flight from the opening to sign-in, the record moment on every screen, faster set ticks and a faster opening |
| People will notice | the above, and Glass instead of Bold for anyone who never picked a look |
| Not changed since `d8351869` | the API, the MCP server, the database, the functions, the Worker, the deploy workflow, the packages, and what the app stores |

## What was checked

Linux, Node 26, synthetic data. This covers code, build and lab speed. It does not cover staging, real phones, restores of
real data or the legal pages, so G16 to G20 and G22 stay open. **Nobody has used the new features on a real phone.**

| Check | Result |
|---|---|
| CI | green on the commit itself: frontend, layout, the four browser jobs (iPhone engine included) ([run 51821838425](https://github.com/sorensadrgit-art/openGym/actions/runs/51821838425)) and the Windows sign-in check ([run 51821838361](https://github.com/sorensadrgit-art/openGym/actions/runs/51821838361)). The API, MCP, Worker, image and catalogue jobs were skipped, because none of their files changed. They passed on `b79aecf9` |
| Unit tests | frontend 12,382 passed; API 1,349 passed; MCP 277 passed; Worker and release tools 43 passed |
| Build, bundle size, Safari 15.5 syntax, languages, generated files, media | pass |
| Production dependencies | 0 known vulnerabilities in the app, the API and the MCP server |
| Lighthouse mobile, local copy | normal motion, seven runs: score 90 to 98, middle one 97. Reduced motion, three runs: 96 to 98. Main content after 1.9 to 2.0 s in all ten. The 90 came from a busy moment: in turns with `d8351869` it was as fast, 97 to 98 against 94 to 98. Targets: 90 and 2.5 s |
| Every changed line of app code since `d8351869` | read. No new stored field, network call, address or secret |
| Number fields in the set rows, Chromium | four looks, three views, four kinds of set, eleven widths from 320 to 1024 px, with a wide system font: whole. 36 checks pass with the narrow and with the wide font |
| Production build | digest `accaa13054858fa761ae261202401d5ffdffa121ab780053786c96e7c945a736`, entry `assets/index-DmiHHDb9.js`. Built twice with the same result, the second time on the commit itself after a clean `npm ci`, as the deploy workflow does |
| Rehearsal on the commit itself | the owner's backup commands from an empty home folder, with made-up data and without the SSH connection: the copy and all three stages `PASS`, five users and 240 workouts in each. The three guest checks after a deploy on a local copy of this build: pass, the app without a network included |

Apart from CI, the checks ran on a local merge of both pull requests, before they were merged. The commit has exactly the same files
(tree `9db1a65d`). The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. A changed production variable changes it.

What the deploy steps rely on was read on 2026-12-25. At 15:35 UTC the live versions were the ones under [the way back](RELEASE-CANDIDATE-ef5a8da2.md#the-way-back) and production
had all eight database updates. All of it was read again at 18:33 UTC with the same result: the site, the API and the MCP server answered, the page was still the live version, new sign-ups were
paused, and Render showed no error or warning in the logs of the API and the MCP server since the release of 2026-12-24.

## Known faults in it

Three, found after this page was written and fixed on `main` by [#413](https://github.com/sorensadrgit-art/openGym/pull/413), which is not in this commit. All are about
display: none changes a stored value or stops a workout.

| Fault | Who sees it | On the live version too? |
|---|---|---|
| In the Focus view, the list of plates runs out of its pill, and with a long list past the edge of the screen. At 182.5 kg the end is lost at 320 px, and it is 13 to 28 px too wide for the pill but readable at 375 and 390 px | People who enter left and right apart, with several plates a side | Yes, the same to the pixel, measured on 2026-12-25 |
| In the same view at the Largest text size, a long weight such as 1002.5 loses part of its last digit at about 431 to 450 px, and 1234.75 at 320 px | People with such a weight and Largest text | Yes for 1002.5, and there also at 412 px. 1234.75 was not measured there |
| On Progress in Spanish, "entrenamientos" is split at 320 px | Spanish, on the smallest phones | Not measured |

The five faults of [`d8351869`](RELEASE-CANDIDATE-d8351869.md#known-faults-in-it) are fixed here. Safari before version 16 cannot measure the box, so a very long
weight can still lose part of its last digit there. `main` keeps moving, and each new choice needs these checks again.
