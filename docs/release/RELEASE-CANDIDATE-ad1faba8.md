# Earlier choice: `ad1faba8`

**Replaced on 2026-12-25 by [`b79aecf9`](RELEASE-CANDIDATE-b79aecf9.md), and the current choice is [`ef5a8da2`](RELEASE-CANDIDATE-ef5a8da2.md). Do not deploy from this page.** It is kept as the record of what was checked.

**Checked and on hold, 2026-12-25. Not deployed.** The owner chose this commit. It still needs the backups below and then
the owner's own go, in writing. What else waits is on the [owner page](OWNER_DECISIONS.md#on-hold-for-the-owner-2026-12-25).

| | |
|---|---|
| Commit | `ad1faba8592827947a5337f69e2858f2921e8533` (merge of [#377](https://github.com/sorensadrgit-art/openGym/pull/377)) |
| Live now | web `ef3174f9240036233c3b560c8fae573fec391da3`, API and MCP `c3378db406ee4a95f5253559fd8817fc3e1dbd57` |
| Not in it | everything merged later: the gym map (#376), the journal binder (#378), the flight from the opening to sign-in (#379), faster set ticks (#382, #386), the record moment on every screen (#384) and whole words in the phone tab bar (#389) |
| People will notice | a faster opening, and Glass instead of Bold for anyone who never picked a look |

## What was checked

Linux, Node 26, synthetic data. This covers code, build and lab speed. It does not cover staging, real phones, restores of
real data or the legal pages, so G16 to G20 and G22 stay open.

| Check | Result |
|---|---|
| CI on the commit itself | every job that ran passed, all four browser jobs included ([run 51695679464](https://github.com/sorensadrgit-art/openGym/actions/runs/51695679464)) |
| Unit tests | frontend 12,321 passed; API 1,348 passed, 1 skipped; MCP 277 passed |
| Build, bundle size, Safari 15.5 syntax, languages, generated files, media | pass |
| Production dependencies | 0 known vulnerabilities |
| Lighthouse mobile, local copy | score 91 to 97 against 90, main content in 1.9 to 2.0 s against 2.5 s, three runs with motion and three with reduced motion |
| Production build | digest `27b6d769ce46a6c1373da349efd8602ee1ca5e163c88befaaf8bac38cb7fa86d`, entry `assets/index-D3eDKnyr.js` |

The digest was built outside GitHub with production's public settings, the paid plan off and no legal date. The same steps
on `ef3174f92` gave the digest and entry script that release has on record. A changed production variable changes the digest.

**One known test problem.** The iPhone browser test "skip keeps sign-in and guest routing usable" failed once on a later
`main` ([run 51704693058](https://github.com/sorensadrgit-art/openGym/actions/runs/51704693058)). It passed on this
commit and in the three other completed runs that were compared. The test reloads the page while the opening's worker file
is still loading, and WebKit reports the cancelled download as an error. A replay in Chromium showed that overlap in 18 of
24 tries, and in none of 24 once the test waits. WebKit itself was not run. A person who reloads there gets the page again.
The test waits since [#380](https://github.com/sorensadrgit-art/openGym/pull/380), which is not in this commit. It passed
there and on `main` afterwards.

### Known faults in it

Found after this commit was chosen, and fixed on `main` in [#389](https://github.com/sorensadrgit-art/openGym/pull/389). **All three
are on the live site too**, so this release does not make them worse. None loses data or stops a workout.

| Fault | Who sees it |
|---|---|
| The phone tab bar splits words: "Progres / s" | Phones 375 and 390 px wide, at the default text size. With the largest text or in Spanish or German, more words |
| Keyboard focus can go behind that bar and the rest timer | People who use a keyboard with a small screen |
| Add-ons scrolls sideways | People with large text |

The first one was measured on 2026-12-25 in Chromium, on the live site and on the build of this commit. In English at the default
size both split "Progress" at 375 and 390 px, and no word at 360, 412 and 430 px. A build of `main` at `b79aecf9` split none.
The other two are as #389 reports them.

The fix cannot be added to this commit alone, because the deploy workflow takes only commits from the history of `main`. To have
it in this release, the owner would choose a newer `main`, and that commit would need the checks above first. From
`ad1faba8` to `b79aecf9` nothing changed in the API, the MCP server, the database, the functions or the Worker.

### Read again, 2026-12-25, 08:36 UTC

The deploy workflow and its tools on `main` (`b79aecf9`) are still the same files as in `ad1faba8`. Production dependencies still
have 0 known vulnerabilities. The live page has the same entry script, the API and MCP server answer, and new sign-ups are paused.

### Read again, 2026-12-25, 04:33 UTC

Nothing below replaces step 1 of the deploy.

| What the steps rely on | Found |
|---|---|
| Live web version | `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec`, at 100% |
| Live API and MCP | both `c3378db4`. The API's deploy is still `dep-dcm7cht9el5s7386470g` |
| Deploy workflow and tools on `main` | the same files as in `ad1faba8` |
| Production dependencies of this commit | still 0 known vulnerabilities in the app, the API and the MCP server |
| The backup check with the two commits below | `PASS` on 5 made-up profiles with 240 workouts. The real copy has not been made |
| New sign-ups | paused |

## 1. Backups (owner)

Free, and nothing in production changes.

- [ ] **Accounts:** in Supabase, open the production project, then Database > Backups. Note the newest backup's date, time and
      time zone. It must be from 2026-12-24 01:29 UTC or later, and from the day of the release if the go comes later.
- [ ] **Training:** follow [part B](../deployment/restore-tests/README.md#b-training), with these two commits:

  ```sh
  git worktree add --detach ~/iv-next ad1faba8592827947a5337f69e2858f2921e8533       # this release
  git worktree add --detach ~/iv-live c3378db406ee4a95f5253559fd8817fc3e1dbd57       # live now, and the way back
  ```

- [ ] Both commands print `PASS`, and the user count looks right.
- [ ] Send the agent the backup date and both outputs. Never the passphrase, the SSH key or the backup file.

## 2. Deploy, after the go

For the record only. Do not run these steps.

Each line waits for the one before it. Stop at the first failure.

| # | Do | Go on only if |
|---|---|---|
| 1 | Read the live versions again | They are the ones under [the way back](#the-way-back), or the new ones are written down |
| 2 | Render > `ironvane-api` > Manual Deploy > **Deploy a specific commit**, with the full commit. A normal deploy builds the newest `main` instead | The deploy shows `ad1faba8`, and `/api/health` says ok and writable. It is down for a short while |
| 3 | MCP: nothing. None of the 110 files it loads changed since the live version | `/mcp/health` is ok |
| 4 | Run the [Cloudflare workflow](../deployment/CLOUDFLARE-RELEASES.md#deploy-production) from `main`: `production`, `deploy`, the full commit, live version `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec` | Its digest is the one above. Then the owner approves the run |
| 5 | The [checks after a deploy](../deployment/CLOUDFLARE-RELEASES.md#after-a-production-deploy) | They pass. Skip row 14, because this release has no legal pages. New sign-ups are paused, so use the owner's own account and skip rows 3 to 5 and 15 |
| 6 | Measure the live site as in the [last measurement](final-acceptance-2026-12-23/LIVE-EVIDENCE-2026-12-24.md) | G15 passes, or its figures are recorded |

The API goes first because the live one drops the new looks from a shared theme. Database and functions: nothing to do.

## The way back

| Part | Go back to |
|---|---|
| Web | version `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec`, with the workflow's `rollback` |
| API | commit `c3378db406ee4a95f5253559fd8817fc3e1dbd57`, deploy `dep-dcm7cht9el5s7386470g` |

Web first, then the API. The data stays. The live web version shows a look it does not know as Bold.
If the proxy secret (A4) is set before this release, the web version id changes, so read it again in step 1.
