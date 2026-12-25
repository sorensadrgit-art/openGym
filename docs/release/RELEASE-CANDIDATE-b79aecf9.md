# Next release: `b79aecf9`

**Checked and on hold, 2026-12-25. Not deployed.** The owner chose a newer `main` over [`ad1faba8`](RELEASE-CANDIDATE-ad1faba8.md), to
have the fixes for its three display faults. The sign-in on the live site was done on 2026-12-25. This one still needs the backups below, and then
the owner's own go, in writing. What else waits is on the [owner page](OWNER_DECISIONS.md#on-hold-for-the-owner-2026-12-25).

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

What the steps below rely on was read at 08:50 UTC on 2026-12-25: the live versions are the ones under
[the way back](#the-way-back), production has all eight database updates, and new sign-ups are paused.

## Known faults in it

Found or fixed after it was checked. None loses data or stops a workout.

**The first one is new in this release: the live site does not have it.** During a workout the big weight on the current set
is cut when it has five characters. At 375 px, 102.5 reads as "102.", with a sliver of the 5. The stored weight is right, and later
sets show it whole. It came with the larger numbers of #365. `ad1faba8` has the same style.

**So the owner chose on 2026-12-25 to release a `main` with the fix (#404) instead.** That commit gets its own checks and its own page. Do not
deploy `b79aecf9`. The backups below stay valid for the new commit, as long as the API code is still the same.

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

## 1. Backups (owner)

Free, and nothing in production changes.

- [ ] **Accounts:** in Supabase, open the production project, then Database > Backups. Note the newest backup's date, time and
      time zone. It must be from 2026-12-24 01:29 UTC or later, and from the day of the release if the go comes later.
- [ ] **Training:** follow [part B](../deployment/restore-tests/README.md#b-training), with these two commits:

  ```sh
  # in the folder that part B makes, ~/iv-src
  git worktree add --detach ~/iv-next b79aecf99f0c6ab08c541adcf53399b8ad8589c9       # this release
  git worktree add --detach ~/iv-live c3378db406ee4a95f5253559fd8817fc3e1dbd57       # live now, and the way back
  ```

  A copy already checked with `ad1faba8` counts too: the `api` folder is the same in both.

- [ ] Both commands print `PASS`, and the user count looks right.
- [ ] Send the agent the backup date and both outputs. Never the passphrase, the SSH key or the backup file.

## 2. Deploy, after the go

Each line waits for the one before it. Stop at the first failure.

| # | Do | Go on only if |
|---|---|---|
| 1 | Read the live versions again | They are the ones under [the way back](#the-way-back), or the new ones are written down |
| 2 | Render > `ironvane-api` > Manual Deploy > **Deploy a specific commit**, with the full commit. A normal deploy builds the newest `main` instead | The deploy shows `b79aecf9`, and `/api/health` says ok and writable. It is down for a short while |
| 3 | MCP: nothing. None of the 110 files it loads changed since the live version | `/mcp/health` is ok |
| 4 | Run the [Cloudflare workflow](../deployment/CLOUDFLARE-RELEASES.md#deploy-production) from `main`: `production`, `deploy`, the full commit, live version `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec` | Its digest is the one above. Then the owner approves the run |
| 5 | The [checks after a deploy](../deployment/CLOUDFLARE-RELEASES.md#after-a-production-deploy) | They pass. Skip row 14, because this release has no legal pages. New sign-ups are paused, so use the owner's own account and skip rows 3 to 5 and 15 |
| 6 | Measure the live site as in the [last measurement](final-acceptance-2026-12-23/LIVE-EVIDENCE-2026-12-24.md) | G15 passes, or its figures are recorded |

The API goes first because the live one drops the new looks from a shared theme. That is the only API file that differs
(`api/library/clean.js`). Database and functions: nothing to do.

## The way back

| Part | Go back to |
|---|---|
| Web | version `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec`, with the workflow's `rollback` |
| API | commit `c3378db406ee4a95f5253559fd8817fc3e1dbd57`, deploy `dep-dcm7cht9el5s7386470g` |

Web first, then the API. The data stays: the new features store nothing of their own. The live web version shows a look it
does not know as Bold. If the proxy secret (A4) is set before this release, the web version id changes, so read it again in step 1.
