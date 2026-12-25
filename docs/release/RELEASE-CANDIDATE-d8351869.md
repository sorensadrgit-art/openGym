# Earlier choice: `d8351869`

**Replaced on 2026-12-25 by [`4649b8b8`](RELEASE-CANDIDATE-4649b8b8.md), and the current choice is [`f12f432d`](RELEASE-CANDIDATE-f12f432d.md). Do not deploy from this page.** It is kept as the record of what was checked,
and of the faults that the new one fixes. The backup and deploy steps are on the new page.

| | |
|---|---|
| Commit | `d8351869b2e881269be8b566e41ccdcfcdb5f129` (merge of [#404](https://github.com/sorensadrgit-art/openGym/pull/404)) |
| Live now | web `ef3174f9240036233c3b560c8fae573fec391da3`, API and MCP `c3378db406ee4a95f5253559fd8817fc3e1dbd57` |
| Added since `b79aecf9` | display fixes only: weights and labels that were cut or split (#393, #397, #401, #403, #404), less motion where it was asked for (#393, #397), a clear word while new accounts are paused (#395), and the technique video's rail (#404) |
| New since the live version | the gym map, the journal binder, the flight from the opening to sign-in, the record moment on every screen, faster set ticks and a faster opening |
| People will notice | the above, and Glass instead of Bold for anyone who never picked a look |
| Not changed since `b79aecf9` | the API, the MCP server, the database, the functions, the Worker, the deploy workflow, the packages, and what the app stores |

## What was checked

Linux, Node 26, synthetic data. This covers code, build and lab speed. It does not cover staging, real phones, restores of
real data or the legal pages, so G16 to G20 and G22 stay open. **Nobody has used the new features on a real phone.**

| Check | Result |
|---|---|
| CI | green on the commit itself: frontend, layout, the four browser jobs (iPhone engine included) and the Windows sign-in check ([run 51796004466](https://github.com/sorensadrgit-art/openGym/actions/runs/51796004466)). The API, MCP, Worker, image and catalogue jobs were skipped, because none of their files changed. They passed on `b79aecf9` |
| Unit tests | frontend 12,382 passed; API 1,349 passed; MCP 277 passed; Worker and release tools 43 passed |
| Build, bundle size, Safari 15.5 syntax, languages, generated files, media | pass |
| Production dependencies | 0 known vulnerabilities in the app, the API and the MCP server |
| Lighthouse mobile, local copy | three runs in each mode. Normal motion: score 96 to 97, main content after 2.0 s, page blocked for 0.09 to 0.16 s. Reduced motion: 98, 2.0 s, 0.08 to 0.09 s. Targets: 90 and 2.5 s |
| Every changed line of app code since `b79aecf9` | read. No new stored field, network call, address or secret. No open review thread on the six code pull requests |
| Number fields of the current set, Chromium | five views, eleven kinds of set, seventeen widths from 320 to 1280 px. One was cut. A closer look the same day found more: see the known faults |
| Production build | digest `711892cf0b0f85caf60db6d0776d10f1b2b90a7c4e2372beb5e8ff181fd648e2`, entry `assets/index-Dh_J9rdo.js` |

The frontend tests and the speed runs were done on the pull request's last commit, `85986480`. The merge has exactly the same files
(tree `74a4795a`). The build, the API, MCP and Worker tests and the other checks ran on the merge itself.

The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. The same steps on
`b79aecf9` gave the digest already on record for it. A changed production variable changes the digest.

What the deploy steps rely on was read on 2026-12-25. At 12:33 UTC the live versions were the ones under [the way back](RELEASE-CANDIDATE-f12f432d.md#the-way-back) and production
had all eight database updates. At 14:18 UTC the site, the API and the MCP server answered, the page was still the live version, and new sign-ups were paused.

## Known faults in it

All five are about display. None changes a stored value or stops a workout. A build of the live version fails the
same checks for the first two (with 1234.75 for the second) and the last, so those are not new. The third and fourth were not measured there. **None of the fixes is in this commit.** They would make a new one that
needs all the checks again, which is `4649b8b8`.

| Fault | Who sees it | Fix |
|---|---|---|
| "Weight (kg)", "Reps" and "RIR" read one letter a line, and the reps box leaves the card, when the window is about 450 to 510 px wide | People on a small tablet, a foldable or a split screen of that width. Phones held upright are narrower, up to 440 px | [#406](https://github.com/sorensadrgit-art/openGym/pull/406) |
| A weight of six characters or more loses part of its last digit: 999.75 and 1002.5 at 480 to 500 px, 1234.75 also at some phone widths. Whole on the current set in the card view | People with such a weight, mostly in the list views | #406 |
| In the Refined look on a device with a wide system font, 102.5 loses 2 to 6 px on the current set in the card view, at most widths from 375 px. Whole with a font as narrow as Inter. Seen with DejaVu on Linux | People who chose Refined and have such a font. Not seen on a phone, and not measured on the live version | #406 |
| At the app's Largest text size, a weight such as 102.5 loses 4 px of its last digit on waiting sets at 375 px. Whole on the current set in the card view | People who chose Largest text | #406 |
| In Italian, the word for an empty bar runs under the + button in an exercise's own warm-ups, at 320 px, and up to 412 px at Largest | Italian, on small phones or with large text | [#407](https://github.com/sorensadrgit-art/openGym/pull/407) |

On the day of the checks only 1002.5 at 480 px was known. The faults listed for
[`b79aecf9`](RELEASE-CANDIDATE-b79aecf9.md#known-faults-in-it) are fixed in this commit. `main` keeps moving, and each new choice needs these checks again.
