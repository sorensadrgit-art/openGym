# Earlier choice: `b79aecf9`

**Replaced on 2026-12-25 by [`d8351869`](RELEASE-CANDIDATE-d8351869.md), and the current choice is [`ef5a8da2`](RELEASE-CANDIDATE-ef5a8da2.md). Do not deploy from this page.** It is kept as the record of what was checked,
and of the faults that led to the new choice. The backup and deploy steps are on the new page.

| | |
|---|---|
| Commit | `b79aecf99f0c6ab08c541adcf53399b8ad8589c9` (merge of [#390](https://github.com/sorensadrgit-art/openGym/pull/390)) |
| Live now | web `ef3174f9240036233c3b560c8fae573fec391da3`, API and MCP `c3378db406ee4a95f5253559fd8817fc3e1dbd57` |
| Added since `ad1faba8` | the gym map (#376), the journal binder (#378), the flight from the opening to sign-in (#379), the record moment on every screen (#384), faster set ticks (#382, #386), and the tab bar, keyboard focus and Add-ons fixes (#389) |
| People will notice | the above, a faster opening, and Glass instead of Bold for anyone who never picked a look |
| Not changed since `ad1faba8` | the API, the MCP server, the database, the functions, the Worker, the packages, and what the app stores |

## What was checked

Linux, Node 26, synthetic data. This covers code, build and lab speed. It does not cover staging, real phones, restores of
real data or the legal pages, so G16 to G20 and G22 stay open. **Nobody has used the new features on a real phone.**

| Check | Result |
|---|---|
| CI on the commit itself | all 13 test jobs passed and none was skipped, the four browser jobs and the image builds included ([run 51746872139](https://github.com/sorensadrgit-art/openGym/actions/runs/51746872139)) |
| Unit tests | frontend 12,374 passed; API 1,349 passed; MCP 277 passed; Worker and release tools 43 passed |
| Build, bundle size, Safari 15.5 syntax, languages, generated files, media | pass |
| Production dependencies | 0 known vulnerabilities in the app, the API and the MCP server |
| Lighthouse mobile, local copy | three runs in each mode. Normal motion: score 91 to 97, main content after 1.9 to 2.0 s, page blocked for 0.14 to 0.29 s. Reduced motion: 96 to 98, 2.0 s, 0.15 to 0.16 s. Targets: 90 and 2.5 s |
| Every changed line of app code since `ad1faba8` | read. No new stored field, network call, address or secret. No open review thread on the nine code and test pull requests |
| Odd data | the record banner with missing sides, text for numbers and unknown exercises: no error. All 5,632 exercises have an area on the gym map |
| New screens in Chromium, 390 and 1280 px | the gym map filters, the journal turns its page, and a record set shows its banner and is saved. No page error and no sideways scrolling |
| Tab bar | no split word in English at 360 to 430 px, with the largest text, or in Spanish and German at 390 px |
| Production build | digest `711b72812980d2413d56e8d1a5d1fcf5a36a2fa95e0159c0bdc5cf6cc86c812e`, entry `assets/index-WmzQbQDS.js` |

The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. The same steps on
`ad1faba8` gave the digest already on record for it. A changed production variable changes the digest.

At 08:50 UTC on 2026-12-25 the live versions were the ones under
[the way back](RELEASE-CANDIDATE-ef5a8da2.md#the-way-back), production has all eight database updates, and new sign-ups are paused.

## Known faults in it

Found or fixed after it was checked. None loses data or stops a workout.

**The first one is new in this release: the live site does not have it.** During a workout the big weight on the current set
is cut when it has five characters. At 375 px, 102.5 reads as "102.", with a sliver of the 5. The stored weight is right, and later
sets show it whole. It came with the larger numbers of #365. `ad1faba8` has the same style.

**So the owner chose on 2026-12-25 to release a `main` with the fix (#404) instead.** That is
[`d8351869`](RELEASE-CANDIDATE-d8351869.md). A backup checked with `b79aecf9` counts for it too: the `api` folder is the same.

The live site has the other faults too, where it has the same screen. Their fixes are on `main`.

| Fault | Who sees it | Fixed in |
|---|---|---|
| **The weight on the current set is cut when it has five characters, such as 102.5 or 132.5.** Measured at 375, 384, 390, 393 and 402 px, and at 480 px, where weight and reps share a row; per side and timed sets at 600 px too | Anyone training with such a weight on most iPhones, some foldables and small tablets | #404 |
| In Focus and Guided view, the load of a drop set is cut from 100 up: 125.5 reads as "125." at 402 px. The live site has this too | People who log drop sets there | #404 |
| The same weights are cut in an exercise's settings (320 to 390 px) and in Tools (320 to 390 px) | People on phones. Measured in `b79aecf9` with the checks of #403 | #403 |
| Creating an account answers "Something went wrong. Try again." while new accounts are paused | New visitors | #395 |
| Some scrolls still glide, and the Add-ons header still slides, with less motion on | People who turned motion down | #393 |
| With large text, the workout's name and the two Plan views are cut | People using large text | #393 |
| The tab bar splits a word in Lithuanian on 375 px phones, and in Russian while editing a past workout | Those languages | #393 |
| With Motion set to Reduced, four small things still move, for example the bars on Home | People who chose Reduced in Settings | #397 |
| Some words are split at the default text size, for example "hyperextension" in Explore and "All" in the period switch in nine languages | Mostly Progress and Explore, on phones. Measured in #397; the code is the same in `b79aecf9` | #397 |
| Labels are cut or touch: long exercise names in Tools, values and back labels in Settings, and the word on the Resume button in the tab bar | People on phones, most in languages with long words. Measured in #401; the code is the same in `b79aecf9` | #401 |

Only the first one called for another choice of commit. `main` keeps moving, and each new choice needs these checks again.
