# Next release: `d8351869`

**Checked and on hold, 2026-12-25. Not deployed.** The owner chose a `main` with the fix for the cut weight (#404) over
[`b79aecf9`](RELEASE-CANDIDATE-b79aecf9.md), and this is that commit. It still needs the backups below, and then the owner's own go, in writing:
`Deploy d8351869 to production`. What else waits is on the [owner page](OWNER_DECISIONS.md#on-hold-for-the-owner-2026-12-25).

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
| Every number field in a workout, Chromium | five views, eleven kinds of set, seventeen widths from 320 to 1280 px. One is cut: see the known fault |
| Production build | digest `711892cf0b0f85caf60db6d0776d10f1b2b90a7c4e2372beb5e8ff181fd648e2`, entry `assets/index-Dh_J9rdo.js` |

The frontend tests and the speed runs were done on the pull request's last commit, `85986480`. The merge has exactly the same files
(tree `74a4795a`). The build, the API, MCP and Worker tests and the other checks ran on the merge itself.

The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. The same steps on
`b79aecf9` gave the digest already on record for it. A changed production variable changes the digest.

What the steps below rely on was read on 2026-12-25. At 12:33 UTC the live versions were the ones under [the way back](#the-way-back) and production
had all eight database updates. At 14:18 UTC the site, the API and the MCP server answered, the page was still the live version, and new sign-ups were paused.

## Known fault in it

| Fault | Who sees it |
|---|---|
| A weight of 1000 or more with a decimal, such as 1002.5, loses 3 px of its last digit at 480 px wide, in the two list views | Almost nobody: that weight on a screen of that width. The stored weight is right |
| During a workout, "Weight (kg)", "Reps" and "RIR" read one letter a line when the window is about 452 to 476 px wide, or 480 to 504 px in the list. Found on 2026-12-25 after the checks above; the live version has the same rule | Few people: those widths are between a phone and a tablet. Logging still works |
| At the app's Largest text size, a weight such as 102.5 loses 4 px of its last digit on the waiting sets of a 375 px phone | People who chose Largest text. The current set shows it whole in the card view |
| In Italian, the word for an empty bar runs under the + button in an exercise's own warm-ups, at 320 px, and up to 412 px at Largest | Italian, on small phones or with large text |

None is fixed in this commit. [#406](https://github.com/sorensadrgit-art/openGym/pull/406) fixes the first three, and the pull request that added this list fixes the Italian word. Whether that is worth choosing a newer commit is for the owner.

The faults listed for [`b79aecf9`](RELEASE-CANDIDATE-b79aecf9.md#known-faults-in-it) are fixed in this commit. `main` keeps moving, and each new choice needs these checks again.

## 1. Backups (owner)

Free, and nothing in production changes.

- [ ] **Accounts:** in Supabase, open the production project, then Database > Backups. Note the newest backup's date, time and
      time zone. It must be from 2026-12-24 01:29 UTC or later, and from the day of the release if the go comes later.
- [ ] **Training:** follow [part B](../deployment/restore-tests/README.md#b-training), with these two commits:

  ```sh
  # in the folder that part B makes, ~/iv-src
  git worktree add --detach ~/iv-next d8351869b2e881269be8b566e41ccdcfcdb5f129       # this release
  git worktree add --detach ~/iv-live c3378db406ee4a95f5253559fd8817fc3e1dbd57       # live now, and the way back
  ```

  A copy already checked with `ad1faba8` or `b79aecf9` counts too: the `api` folder is the same in all three.

- [ ] Both commands print `PASS`, and the user count looks right.
- [ ] Send the agent the backup date and both outputs. Never the passphrase, the SSH key or the backup file.

## 2. Deploy, after the go

Each line waits for the one before it. Stop at the first failure.

| # | Do | Go on only if |
|---|---|---|
| 1 | Read the live versions again | They are the ones under [the way back](#the-way-back), or the new ones are written down |
| 2 | Render > `ironvane-api` > Manual Deploy > **Deploy a specific commit**, with the full commit. A normal deploy builds the newest `main` instead | The deploy shows `d8351869`, and `/api/health` says ok and writable. It is down for a short while |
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
