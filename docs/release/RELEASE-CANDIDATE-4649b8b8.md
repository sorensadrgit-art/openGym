# Next release: `4649b8b8`

**Checked and on hold, 2026-12-25. Not deployed.** This is `main` with the last display fixes, #406 and #407. It replaces
[`d8351869`](RELEASE-CANDIDATE-d8351869.md), which had five known display faults. It still needs the backups below, and then the owner's own go, in writing:
`Deploy 4649b8b8 to production`. What else waits is on the [owner page](OWNER_DECISIONS.md#on-hold-for-the-owner-2026-12-25).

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
| Rehearsal on the commit itself | the owner's backup commands from an empty home folder, with made-up data and without the SSH connection: the copy and all three stages `PASS`, five users and 240 workouts in each. The three guest checks of step 3 on a local copy of this build: pass, the app without a network included |

Apart from CI, the checks ran on a local merge of both pull requests, before they were merged. The commit has exactly the same files
(tree `9db1a65d`). The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. A changed production variable changes it.

What the steps below rely on was read on 2026-12-25. At 15:35 UTC the live versions were the ones under [the way back](#the-way-back) and production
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

## 1. Backups (owner)

Free, and nothing in production changes.

- [ ] **Accounts:** in Supabase, open the production project, then Database > Backups. Note the newest backup's date, time and
      time zone. It must be from 2026-12-24 01:29 UTC or later, and from the day of the release if the go comes later.
- [ ] **Training:** follow [part B](../deployment/restore-tests/README.md#b-training), with these two commits:

  ```sh
  # in the folder that part B makes, ~/iv-src
  git worktree add --detach ~/iv-next 4649b8b8e066aa27a029ef5f4f798b7a5467fb22       # this release
  git worktree add --detach ~/iv-live c3378db406ee4a95f5253559fd8817fc3e1dbd57       # live now, and the way back
  ```

  A copy already checked with `ad1faba8`, `b79aecf9` or `d8351869` counts too: the `api` folder is the same in all four.

- [ ] Both commands print `PASS`, and the user count looks right.
- [ ] Send the agent the backup date and both outputs. Never the passphrase, the SSH key or the backup file.

## 2. Deploy, after the go

**Do not start without the owner's own words `Deploy 4649b8b8 to production`,** and the two outputs of step 1 checked by an agent.
Plan 30 minutes at a quiet time. The API is down for about a minute in step 2. The owner clicks and an agent checks.
Each step waits for the one before it. Stop at the first failure.

| # | Who | Do | Go on only if |
|---|---|---|---|
| 1 | Agent | Read the live versions again, and that `4649b8b8` is still in `main`'s history | They are the ones under [the way back](#the-way-back). If not, write the new ones down first |
| 2 | Owner | [Render, `ironvane-api`](https://dashboard.render.com/web/srv-dc2dvaek1f9s73fmhfc0) > **Manual Deploy** > **Deploy a specific commit**. Paste `4649b8b8e066aa27a029ef5f4f798b7a5467fb22`, then **Deploy Commit**. Not "Deploy latest commit": that builds the newest `main` | The deploy shows `4649b8b8` and **Live** |
| 3 | Agent | `curl -s https://ironvane.sorensadr.com/api/health`. A 502 during the switch is normal for a minute or two | It says `{"ok":true,"writable":true}` |
| 4 | | The MCP server, the database and the functions: nothing. None of the 110 files the MCP server loads changed | |
| 5 | Owner | [The Cloudflare workflow](https://github.com/sorensadrgit-art/openGym/actions/workflows/cloudflare-deploy.yml) > **Run workflow**. Branch `main`. *Which site*: `production`. *What to do*: `deploy`. *Full commit SHA*: `4649b8b8e066aa27a029ef5f4f798b7a5467fb22`. *Cloudflare version id*: `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec` | `plan` and `build` are green, and the run waits for approval |
| 6 | Agent, then owner | Compare the build digest in the run's summary with `accaa13054858fa761ae261202401d5ffdffa121ab780053786c96e7c945a736`. Then **Review deployments** > approve | They are equal. If not, **reject the run**: a production variable or the build changed |
| 7 | Agent | Read the end of the run and write down the new version id | All steps are green, "The public site serves this build" included |

**About the red runs of 2026-12-24.** Two were for staging, whose Supabase project was gone. The production run deployed well and only failed
its last check, on `robots.txt`. #362 fixed that. On 2026-12-25 the same check passed on the live site against a rebuild of the live
version: 852 files, digest `5b27d6f3…`, as recorded. So a red last step now means a real difference.

## 3. Right after the deploy

**Agent, about ten minutes.** From the root of a checkout of `4649b8b8`, after `npm ci` in `frontend/`. Reads as a signed-out visitor and writes nothing to the server:

```sh
curl -s https://ironvane.sorensadr.com/ | grep -o 'assets/index-[^"]*\.js' | head -1     # assets/index-DmiHHDb9.js

node --input-type=module - <<'JS'
import { createRequire } from 'node:module'
import { publicChecks, guestChecks, reporter } from './scripts/acceptance/staging-check.mjs'
const { chromium } = createRequire(process.cwd() + '/frontend/package.json')('@playwright/test')
const at = { base: 'https://ironvane.sorensadr.com', auth: 'https://krpnvhygxvupniurqytj.supabase.co', mcpVersion: '0.5.1' }
const { check, results } = reporter()
// The last public check is about staging builds. The deploy workflow has compared every file already.
await publicChecks((name, run) => name.startsWith('the web build') || check(name, run), at)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try { await guestChecks(check, browser, at) } finally { await browser.close() }
console.log(results.every(r => r.ok) ? 'ALL PASS' : 'FAILED', results.length)
JS
```

It must end with `ALL PASS 10`. One line says "staging project"; here it means production's. Tried on the live site on 2026-12-25, the last time at 18:35 UTC straight from this page: all ten passed. The app without a network needs `https`, so that check cannot pass on a plain `http` copy.

**Owner, about ten minutes, with your own account.** New sign-ups are paused, so there is no test account. If the old look still shows, close the app and open it once more.

| # | Do | Pass |
|---|---|---|
| 1 | Open the site in a private window and sign in | Your workouts are there |
| 2 | Log a workout with three sets, then reload | It is still there |
| 3 | Open the app on a second device with the same account, and change that workout | The change arrives on the first device after a reload |
| 4 | Sign out, then sign in again | Signed out shows no training. Signed in shows it |
| 5 | Delete that workout | It is gone on both devices |

These are rows 6 to 10 of the [full list](../deployment/CLOUDFLARE-RELEASES.md#after-a-production-deploy). Rows 3 to 5 and 15 need a new account, and row 14 the legal pages. They also finish [A9](final-acceptance-2026-12-23/OWNER-ACTION-PACKET.md).

**Then watch for an hour.** The agent reads both health addresses every ten minutes, and the API's log for errors.

## 4. Measure G15 on the live site

Agent. Nothing else may run on that machine. Same tool and settings as [the last time](final-acceptance-2026-12-23/LIVE-EVIDENCE-2026-12-24.md), three runs in each mode:

```sh
for i in 1 2 3; do for mode in normal reduced; do
  flags="--headless=new --no-sandbox"; [ $mode = reduced ] && flags="$flags --force-prefers-reduced-motion"
  npx lighthouse@13.9.1 https://ironvane.sorensadr.com/ --quiet --only-categories=performance --chrome-flags="$flags" --output=json --output-path=g15-$mode-$i.json
  jq -r --arg n "$mode $i" '[$n, (.categories.performance.score*100|round), (.audits["largest-contentful-paint"].numericValue|round), (.audits["total-blocking-time"].numericValue|round), (.audits["cumulative-layout-shift"].numericValue*1000|round/1000)] | @tsv' g15-$mode-$i.json
done; done                                   # mode and run, score, LCP ms, blocking ms, CLS
```

| | Score | LCP | Blocking time | CLS |
|---|---|---|---|---|
| **Pass**, the middle one of three runs, in both modes | 90 or more | 2,500 ms or less | recorded, no target | 0.1 or less |
| Live before, normal motion (2026-12-25, 15:49 UTC) | 72 / 72 / 72 | 1,686 / 1,733 / 1,690 ms | 1,690 / 1,673 / 1,739 ms | 0 |
| Live before, reduced motion (same time) | 76 / 72 / 73 | 5,580 / 5,589 / 5,580 ms | 218 / 311 / 294 ms | 0 |
| This release on a local copy | 90 to 98 | 1,930 to 2,040 ms | 85 to 344 ms | 0 to 0.012 |

A pass closes the lab half of G15. A miss is recorded and is no reason to roll back, because the live version misses by more. Either way a real phone is still to come.

## 5. Phones (A6)

Owner, any time after step 3. [Rows 1 to 18](RELEASE-CHECKS.md#check-4-real-phones) and [rows 2a to 2e](final-acceptance-2026-12-23/DEVICE-ACCEPTANCE.md#the-owners-checklist), on one iPhone and one Android phone, with three changes: open the live site
where the list says staging, use your own account, and delete the workouts you log. G18 stays open until a run on staging, but faults show up now.
Send for each phone: model, system version, date, and the number of every row that failed.

## 6. Record it

An agent opens a draft docs PR with: the times, both version ids, the digest, the results of 3 and 4, and G15 and G26 in the [gate matrix](final-acceptance-2026-12-23/RELEASE-GATE-MATRIX.md).

## The way back

Go back if step 7 or a check in 3 fails and the new version is the cause. Accounts and workouts made in the meantime stay: the new features store nothing of
their own. **Web first, then the API.** The live web version shows a look it does not know as Bold.

| Part | Go back to | How (owner) |
|---|---|---|
| Web | version `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec` | The same workflow: `production`, `rollback`, that version id, then approve. Without GitHub: Cloudflare > Workers > `ironvane-preview` > Deployments > that version > Rollback |
| API | commit `c3378db406ee4a95f5253559fd8817fc3e1dbd57`, deploy `dep-dcm7cht9el5s7386470g` | Render > `ironvane-api` > Deploys > the one of 2026-12-24 > **Rollback**. If that is not offered: **Deploy a specific commit** with that commit |

Then check it: the page loads `assets/index-LLbaYz2D.js` again, and `/api/health` is ok and writable. If the web step fails but the API is fine, leave the API: it works with
the older web version too, because the one changed file (`api/library/clean.js`) only accepts more looks.

**Stop and ask first** if a workout is missing or someone sees another person's data. Take a new copy as in step 1 before anything else.
A rollback has never been run on production. If the proxy secret (A4) is set before this release, the web version id changes, so step 1 reads it again.
