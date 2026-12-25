# Next release: `f12f432d`

**Checked and on hold, 2026-12-25. Not deployed.** The owner chose `main` with the fix for the Progress screen (#417), and this is that commit. It replaces
[`fef1608e`](RELEASE-CANDIDATE-fef1608e.md), where one workout with a missing or odd date broke that screen. **It goes live only after the backups, the lawyer's review and both restore tests
have all passed, in any order** (the owner's rule, 2026-12-25), and then on the owner's own go, in writing: `Deploy f12f432d to production`. What else waits is on the [owner page](OWNER_DECISIONS.md#on-hold-for-the-owner-2026-12-25).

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

What the steps below rely on was read on 2026-12-25 at 21:37 UTC: the live versions were the ones under [the way back](#the-way-back), production had all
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
  small phones. It is on `main`, not in this release, and its faults were not measured again here.

`main` keeps moving, and each new choice needs these checks again.

## 1. Backups (owner)

Free, and nothing in production changes.

- [ ] **Accounts:** in Supabase, open the production project, then Database > Backups. Note the newest backup's date, time and
      time zone. It must be from 2026-12-24 01:29 UTC (December 23, 8:29 PM Eastern) or later.
- [ ] **Training:** follow [part B](../deployment/restore-tests/README.md#b-training), which already has these two lines, so run them once. If git says
      a folder already exists, it is from an earlier try: go on with the next line.

  ```sh
  # in the folder that part B makes, ~/iv-src
  git worktree add --detach ~/iv-next f12f432db8f675edc61ee70cf7c495bb42a0f2bb       # this release
  git worktree add --detach ~/iv-live c3378db406ee4a95f5253559fd8817fc3e1dbd57       # live now, and the way back
  ```

  A copy already checked with `ad1faba8`, `b79aecf9`, `d8351869`, `4649b8b8` or `fef1608e` counts too, if it is less than a day old: the `api` folder is the same in all six.

- [ ] Both commands print `PASS`, and the user count looks right.
- [ ] **Both backups are less than a day old when the deploy starts.** If the deploy moves, look up the newest Supabase backup again and repeat the copy.
- [ ] The lawyer's review and the accounts restore test have passed too, in any order ([when each one counts as passed](OWNER_DECISIONS.md#on-hold-for-the-owner-2026-12-25)).
- [ ] Send the agent the backup date and both outputs. Never the passphrase, the SSH key or the backup file.

## 2. Deploy, after the go

**Do not start without the owner's own words `Deploy f12f432d to production`,** and all of these: the two outputs of step 1 checked by an agent, the
[accounts restore test](../deployment/restore-tests/README.md#a-accounts) passed, and the lawyer's review done. If its answers changed the app, this page's commit is out of date: stop.
Plan 30 minutes at a quiet time. The API is down for about a minute in step 2. The owner clicks and an agent checks.
Each step waits for the one before it. Stop at the first failure and look it up under [if a step fails](#if-a-step-fails).

| # | Who | Do | Go on only if |
|---|---|---|---|
| 1 | Agent | Read the live versions again, and that `f12f432d` is still in `main`'s history | They are the ones under [the way back](#the-way-back). If not, write the new ones down first |
| 2 | Owner | [Render, `ironvane-api`](https://dashboard.render.com/web/srv-dc2dvaek1f9s73fmhfc0) > **Manual Deploy** > **Deploy a specific commit**. Paste `f12f432db8f675edc61ee70cf7c495bb42a0f2bb`, then **Deploy Commit**. Not "Deploy latest commit": that builds the newest `main` | The deploy shows `f12f432d` and **Live** |
| 3 | Agent | `curl -s https://ironvane.sorensadr.com/api/health`. A 502 during the switch is normal for a minute or two | It says `{"ok":true,"writable":true}` |
| 4 | | The MCP server, the database and the functions: nothing. None of the 110 files the MCP server loads changed | |
| 5 | Owner | [The Cloudflare workflow](https://github.com/sorensadrgit-art/openGym/actions/workflows/cloudflare-deploy.yml) > **Run workflow**. Branch `main`. *Which site*: `production`. *What to do*: `deploy`. *Full commit SHA*: `f12f432db8f675edc61ee70cf7c495bb42a0f2bb`. *Cloudflare version id*: `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec` | `plan` and `build` are green, and the run waits for approval |
| 6 | Owner, then agent, then owner | Open the run's **Summary**, copy the line `Build digest: …` and send it to the agent. An agent cannot read it: before the approval the digest is on that page only, not in the log. The agent compares all 64 characters with `16ad42342892f89720e75b0ab2ae4608ac0682bb889da8213e4875990beb9637`. Then **Review deployments** > approve | They are equal. If not, **reject the run**, leave the API as it is, and do not start again until the cause is known: a production variable, the Node version or the build changed |
| 7 | Agent | Read the end of the run and write down the new version id | The run is green, "The public site serves this build" included. "Put the earlier version back" is skipped on every deploy, and that is right |

**About the red runs of 2026-12-24.** Two were for staging, whose Supabase project was gone. The production run deployed well and only failed
its last check, on `robots.txt`. #362 fixed that. On 2026-12-25 the same check passed on the live site against a rebuild of the live
version: 852 files, digest `5b27d6f3…`, as recorded. So a red last step now usually means a real difference. It also turns red when `/api/health` or `/mcp/health` does not answer, or when a file times out.

### If a step fails

| Stopped at | What is live | Do |
|---|---|---|
| 2, the Render deploy failed | Usually still the old API. Read `/api/health` | No web step |
| 6, digest different, or nobody approved within 30 days | New API, old web | Safe to leave: the new API only accepts more looks |
| "Production still runs the version this deploy was approved against" | New API, and a web version nobody expected | Nothing was uploaded. Find out who changed it |
| "Deploy" is red, or the run was cancelled | Not known | Read the live version id and the page's entry script first |
| "The public site serves this build" is red | **The new web version** | Read the files it names. If the difference is real, [go back](#the-way-back) |

Never start a second run beside the first, and do not press **Re-run**: once the new version is live, the version check refuses it.

## 3. Right after the deploy

**Agent, about ten minutes.** From the root of a checkout of `f12f432d`, after `npm ci` and `npx playwright install chromium` in `frontend/` (or set `CHROMIUM_PATH`). Reads as a signed-out visitor and writes nothing to the server:

```sh
curl -s https://ironvane.sorensadr.com/ | grep -o 'assets/index-[^"]*\.js' | head -1     # assets/index-D-FVD0ZT.js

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

Agent. Needs Node 22.19 or newer, Chrome and `jq`. Nothing else may run on that machine. Same tool and settings as [the last time](final-acceptance-2026-12-23/LIVE-EVIDENCE-2026-12-24.md), three runs in each mode:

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
| This release on a local copy | normal 96, reduced 98 | 1.9 to 2.1 s | 0.09 to 0.16 s | 0 to 0.012 |

A pass closes the lab half of G15. A miss is recorded and is no reason to roll back, because the live version misses by more. Either way a real phone is still to come.

## 5. Phones (A6)

Owner, any time after step 3. [Rows 1 to 21](RELEASE-CHECKS.md#check-4-real-phones) and [rows 2a to 2e](final-acceptance-2026-12-23/DEVICE-ACCEPTANCE.md#the-owners-checklist), on one iPhone and one Android phone, with three changes: open the live site
where the list says staging, use your own account, and delete the workouts you log. G18 stays open until a run on staging, but faults show up now.
Send for each phone: model, system version, date, and the number of every row that failed.

## 6. Record it

An agent opens a draft docs PR with: the times, both version ids, the digest, the results of 3 and 4, and G15 and G26 in the [gate matrix](final-acceptance-2026-12-23/RELEASE-GATE-MATRIX.md).

## The way back

Go back if step 7 or a check in 3 fails and the new version is the cause. Accounts and workouts made in the meantime stay: the older version reads all of it. The new version adds only small
display choices: the looks Glass and Blocks, and on the device the Calm motion setting and how many start and finish moments were seen. On the older version, Calm turns back into the system's own motion setting. **Put back only the part that is broken, usually the web. If both are, web first, then the API.** The live web version shows a look it does not know as Bold.

| Part | Go back to | How (owner) |
|---|---|---|
| Web, the site still opens | version `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec` | First let the deploy run end, or reject it if it still waits: a second run cannot start before that. Then the same workflow: branch `main`, *Which site* `production`, *What to do* `rollback`, *Full commit SHA* empty, that version id. Approve |
| Web, the site is down or the workflow fails | the same version | Cloudflare > Workers & Pages > `ironvane-preview` > **Deployments** > the three dots beside that version > **Rollback**. The workflow reads the public page first, so it stops when the page does not open |
| API | commit `c3378db406ee4a95f5253559fd8817fc3e1dbd57`, deploy `dep-dcm7cht9el5s7386470g` | Render > `ironvane-api` > Deploys > the one with that commit, of 2026-12-24 01:32 UTC (December 23, 8:32 PM Eastern) > **Rollback**. If that is not offered: **Deploy a specific commit** with that commit |

Then check it: the page loads `assets/index-LLbaYz2D.js` again, and `/api/health` is ok and writable. If the web step fails but the API is fine, leave the API: it works with
the older web version too, because the one changed file (`api/library/clean.js`) only accepts more looks.

**Stop and ask first** if a workout is missing or someone sees another person's data. Take a new copy as in step 1 before anything else, into a new
folder such as `~/iv-backup-2`: the script refuses one that exists.
A rollback has never been run on production. If the proxy secret (A4) is set before this release, the web version id changes, so step 1 reads it again.
