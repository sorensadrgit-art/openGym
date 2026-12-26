# Earlier choice: `f12f432d`

**Replaced on 2026-12-25 by [`ef5a8da2`](RELEASE-CANDIDATE-ef5a8da2.md). Do not deploy from this page.** It is kept as the record of what was checked.
The backup and deploy steps are on the new page. In this commit, as in the live version, a body photo still being read at sign-out can stay on the device; #425 fixed that.

| | |
|---|---|
| Commit | `f12f432db8f675edc61ee70cf7c495bb42a0f2bb` (merge of [#417](https://github.com/sorensadrgit-art/openGym/pull/417)) |
| Live now | web `ef3174f9240036233c3b560c8fae573fec391da3`, API and MCP `c3378db406ee4a95f5253559fd8817fc3e1dbd57` |
| Added since `fef1608e` | the rack of plates on Progress leaves out a workout whose month cannot be read. Two app files and their tests |
| New since the live version | pushing the bar up to log a set, full-screen moments when you start and finish a workout, the redrawn year in review, the gym map, the journal binder, the flight from the opening to sign-in, the record moment on every screen, the Glass and Blocks looks, faster set ticks and a faster opening |
| People will notice | the above, and Glass instead of Bold for anyone who never picked a look |
| Not changed since `fef1608e` | the API, the MCP server, the database, the functions, the Worker, the deploy workflow, the packages, and what the app stores |

## What was checked

Linux, Node 26, synthetic data. This covers code, build and lab speed. It does not cover staging, real phones, restores of
real data or the legal pages, so G16 to G20 and G22 stay open. G19, G20 and G22 must close before the go. **Nobody has used the new features on a real phone.**

| Check | Result |
|---|---|
| CI | green on the commit itself: frontend, API, MCP, layout, the six browser jobs (iPhone engine included) ([run 51845435767](https://github.com/sorensadrgit-art/openGym/actions/runs/51845435767), second attempt) and the Windows sign-in check ([run 51845435780](https://github.com/sorensadrgit-art/openGym/actions/runs/51845435780)). **One browser job failed first and passed when it was started again**, see [below](#one-unexplained-test-failure). The Worker, image and catalogue jobs did not run on it. They last passed on #410 ([run 51821932425](https://github.com/sorensadrgit-art/openGym/actions/runs/51821932425)), and nothing they check changed after that |
| Unit tests | frontend 12,393 passed; API 1,349 passed; MCP 277 passed; Worker and release tools 43 passed |
| Other clocks | the frontend and API tests also pass at UTC+14, in Los Angeles time, and with the date six weeks ahead |
| Build, bundle size, Safari 15.5 syntax, languages, generated files, media | pass |
| Production dependencies | 0 known vulnerabilities in the app, the API and the MCP server |
| Lighthouse mobile, local copy | three runs in each mode. Normal motion: score 96, main content after 1.9 to 2.1 s, page blocked for 0.15 to 0.16 s. Reduced motion: 98, 2.0 s, 0.09 to 0.11 s. Targets: 90 and 2.5 s |
| The fault of `fef1608e`, Chromium | Progress opened with seven dates, six of them missing or odd, each alone and next to a good workout: 14 of 14 open. `fef1608e` failed on 12 |
| Focus view, Chromium | at 320, 375, 390, 412 and 440 px with 60, 102.5 and 182.5 kg, and 1002.5 and 1234.75 kg at Largest text: nothing is cut or runs over |
| Production build | digest `16ad42342892f89720e75b0ab2ae4608ac0682bb889da8213e4875990beb9637`, entry `assets/index-D-FVD0ZT.js`. Built on the commit itself after a clean `npm ci`, as the deploy workflow does |
| Steps below | the three guest checks of step 3 pass on a local copy of this build, the app without a network included. The backup commands were rehearsed with `4649b8b8`, whose `api` folder is the same |
| The site's own security rules | this build behind the real Worker of the same commit, Chromium: the opening draws in its background worker, a guest starts a workout through the full-screen moment, finishes it, and finds it in History after a reload. No rule was broken and no script failed |
| From the live version to `fef1608e`, and back | sync merges old and new copies without losing a workout or a look. In Chromium, an old tab showed no blank screen, and a reload always gave the served version. The live build was not on hand, so `4649b8b8` stood in for it there |

The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. A changed production variable changes it.

What the deploy steps rely on was read on 2026-12-25 at 21:37 UTC: the live versions were the ones under [the way back](RELEASE-CANDIDATE-ef5a8da2.md#the-way-back), production had all
eight database updates, and Render showed no error or warning in the logs of the API and the MCP server since the release of 2026-12-24. The site, the API and the MCP
server answered, and new sign-ups were paused.

### One unexplained test failure

The food diary test timed out once on this commit, in Chromium at an Android size. It waits until the page has no open request, and one never finished. Which one is not known. The job passed on its
second attempt, the test took 3 seconds there, and the same step passed 600 of 600 times locally. The food diary code is the same as in `fef1608e`. The page loads 86 files and requests after a reload; with each one held open in turn, the diary
still opened for 60. The other 26 are files it needs to start, and `/api/config`.

## Known faults in it

- Safari before version 16 cannot measure the box, so a very long weight can still lose part of its last digit there.
- At the Largest text size, "entrenamientos" is still split on Progress in Spanish on phones (measured from 320 to 412 px).
- [#419](https://github.com/sorensadrgit-art/openGym/pull/419) fixed more after this commit, found by six reviews: "Record!" shown twice for one record, keyboard focus that leaves the year in review and the circuit timer, and cut text on
  small phones. It is in `ef5a8da2`, not in this commit, and its faults were not measured again here.

`main` keeps moving, and each new choice needs these checks again.
