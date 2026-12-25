# Release checks: staging, restore, two accounts, phones

One short check for each gate that [OWNER_DECISIONS.md](OWNER_DECISIONS.md) and
[FINAL_RELEASE_REPORT.md](FINAL_RELEASE_REPORT.md) leave open. **All four are still open.** The local
half of each has passed. That does not clear the hosted or physical half.

The owner's part is [the setup](#set-up-staging-access-once), then [the phones](#check-4-real-phones).

**Version under test:** the full commit of `main` that gets deployed to staging. Write it in the record at
the end, and use the same one in every command below. The local results here are for
`fc173423244646da1535f246c65319b9a111cd45` (2026-12-23). To see whether they still apply:

```sh
git diff --stat fc173423244646da1535f246c65319b9a111cd45 <release-sha> -- api frontend mcp supabase cloudflare web catalogue
```

No output: they apply. Only test files listed: rerun the tests, and the rest applies. Anything else:
repeat every check that the change can affect.

## Set up staging access, once

**Not usable as written since 2026-12-23:** the staging Supabase project `bdcxmnjcohvufgzweuzt` was deleted. Its address
and key below stay only until the owner decides on a new project. [STAGING-REBUILD.md](STAGING-REBUILD.md) has the steps
to make one. Do those first, then the steps below with the new address.

Only the owner can do this. Names and places of every setting are in
[STAGING-VARIABLES.md](STAGING-VARIABLES.md). Nothing here goes into the production cloud environment.

1. **Make two test users** in [staging Supabase](https://supabase.com/dashboard/project/bdcxmnjcohvufgzweuzt/auth/users):
   Add user > Create new user, with "Auto Confirm User" on. Use `staging-a@example.com` and
   `staging-b@example.com`, each with its own new password of at least 16 letters and digits. No other
   characters: a `#` would cut the value off in step 4. Give them no subscription.
2. **Make a Railway project token** in the [staging project](https://railway.com/project/54b731ec-d1fc-45e4-bf53-27d17b5d8def):
   Settings > Tokens, for its only environment. Railway calls that environment `production`; it is staging.
   This token can also deploy, because Railway has no read-only kind.
3. **Make a scoped Supabase token** on the [access tokens page](https://supabase.com/dashboard/account/tokens),
   for the project `ironvane-staging` only, with **Read** on Project Settings, Database, Migrations, Auth
   Config, Edge Functions and Backups. Leave out API Keys, which could show the secret key. If the page
   offers no choice of project and permissions, skip this step and say so. Never make a classic token: it
   reaches every project, production included.
4. **Fill in the cloud environment "IronVane staging".** It already exists and allows the four hosts it needs.
   Open the IronVane project's settings, choose it in the Cloud environment menu, and open the gear beside it.

   | Network secret for | Header name | Prefix | Value |
   |---|---|---|---|
   | `backboard.railway.com` | `Project-Access-Token` | clear it | the Railway token |
   | `api.supabase.com` | `Authorization` | leave `Bearer` | the Supabase token alone |

   Environment variables, one per line, with the two passwords from step 1. The key is public:

   ```
   LIVE_SUPABASE_URL=https://bdcxmnjcohvufgzweuzt.supabase.co
   LIVE_SUPABASE_KEY=sb_publishable_SnWVeUHS08AxjXRQdvEgwQ_EW_NXjCn
   LIVE_USER_A=staging-a@example.com:PASSWORD
   LIVE_USER_B=staging-b@example.com:PASSWORD
   ```

   Leave "IronVane staging" selected until the new thread for the checks has started, then choose Default
   again. A thread keeps the environment it started with.
5. **Approve the staging update.** One approval can cover all of it, for staging only: moving the branch
   `staging/ironvane-release` to the version under test, deploying the API, the MCP server and the web app at
   it, and applying what staging's database and functions turn out to lack. The Supabase token above only
   reads, so if something is missing the agent sends the owner the exact step for it.

## Where each check stands

| Check | Passed so far | Still needed | Who |
|---|---|---|---|
| 1. Separate staging | The staging site answered and named itself as its own web origin. Its Supabase project was deleted on 2026-12-23, so nobody can sign in | Read access, proof that its data is separate, and this version deployed there | Owner gives access and approves the deploy |
| 2. Hosted backup restore | Local backup, restore and restart, and the billing recovery rehearsal | A real hosted backup restored to a disposable place | Owner, or an agent with staging access |
| 3. Two-account privacy | 12 of 12 local API checks, the 11 browser steps on a local copy, and the database rules on local PostgreSQL | The same separation on hosted staging, with real sign-in | Owner, or an agent with staging access |
| 4. Real phones | Emulated phones in CI, on Chromium and WebKit | One iPhone and one Android phone in someone's hands | Owner only |

## Evidence

On `fc173423`, 2026-12-23, Linux, Node 26, synthetic data only:

| Command or source | Result |
|---|---|
| `api`: `npm test` | 1,343 passed, 0 failed, 0 skipped |
| `mcp`: `npm test` | 277 passed |
| `node scripts/acceptance/two-account-isolation.mjs --spawn api` | 12 passed, 0 failed |
| `frontend/e2e/cloud/staging-check.e2e.mjs`, Chromium | 11 of 11 staging steps passed against a local API and a stand-in for Supabase |
| Offline Supabase tests | 72 passed |
| [CI run 51255984521](https://github.com/sorensadrgit-art/openGym/actions/runs/51255984521) | `tests-ok` passed |

On `ed91b4ec`, 2026-12-22. The API has changed since; the [release page](RELEASE-CANDIDATE-fef1608e.md#what-was-checked) has its newer results:

| Command or source | Result |
|---|---|
| `node --test api/test/server-ops-drill.test.js` | 3 passed: restart and full restore kept both accounts and their sessions |
| Archive, extract, `data-manifest.mjs --compare`, boot the copy | `equal: true`; the copy was healthy and each account read only its own workout |
| `supabase/tests/run-rls-local.sh`, PostgreSQL 16 | All expectations held, on both grant setups |
| `docs/deployment/billing-review-recovery/test/check.sh`, PostgreSQL 16 | Passed. The earlier rehearsal used 17.12 |

What staging runs, read from public pages on 2026-12-23:

- **Web:** build `1.4.5+034397635`. No commit with that name exists in this repository.
- **API and MCP:** Railway last deployed `c46faeecf` on 2026-12-17, the tip of `staging/ironvane-release`.
  That branch has no commits of its own, so it can move forward to this version. MCP answers 0.4.0; this
  version's is 0.5.1.
- **Settings:** no new environment variable is needed to go from that API and MCP to this version.
- **Data:** a made-up `/data` folder written by the `c46faeecf` API opened on this version and again on the
  old one, on 2026-12-23. Every workout, picture and API token still worked both ways. So going forward,
  and back if needed, is not blocked by the stored files.
- **Database:** one update was added after that commit,
  `20261218151000_billing_reservation_confirmation.sql`, so staging probably lacks it. Nobody has been
  able to look yet.
- **Functions:** four shared files under `supabase/functions/_shared` changed after that commit. If staging's
  functions were deployed from it, all six need deploying again, after the database update.
- **Offline:** its worker file lists three scripts that answer 404. That fault is fixed on `main`.

**A hosted pass today would be a pass for an older build.** Deploy first.

## Check 1: separate staging runs this version

Staging needs a new Supabase project first: follow [STAGING-REBUILD.md](STAGING-REBUILD.md). Look at the
Railway plan's remaining credit before deploying.

1. Finish [the setup](#set-up-staging-access-once), then run
   `node cloudflare/ironvane-preview/settings.mjs --sign-in`. Fix what it names before going on.
2. Compare the API and MCP addresses in the `preview` section of
   `cloudflare/ironvane-preview/wrangler.toml` with that Railway project's services.
3. Confirm the API's `/data` volume belongs to that project and was created empty or with synthetic
   data. If nobody can show that, stop and do not sign in.
4. Confirm the staging Supabase project's users are all synthetic. List its applied database updates and
   its functions, and compare them with `supabase/migrations` and `supabase/functions`. Name what is
   missing and ask the owner before applying anything.
5. After the owner approves a staging deploy, follow
   ["Stage a release"](../next/HOSTED-RELEASE-OPERATIONS.md#stage-a-release): API first, then MCP, both at
   the version under test. Then the web app: GitHub > Actions > Cloudflare deploy, target `staging`,
   operation `deploy`, and the full commit. Note the earlier Railway deployment ids and the Worker
   version it prints, to be able to go back. That workflow also opens the live site's front page a few times,
   only to confirm that it did not change.
6. Run the public checks. They need no account:

   ```sh
   node scripts/acceptance/staging-check.mjs public --commit <release-sha>
   ```

7. Read the source commit of both Railway deployments. The MCP version alone does not name a commit.

**Pass:** steps 2 to 4 are each confirmed from the provider's own page, both Railway deployments name the
version under test, and step 6 reports 0 failed.

**Fail:** any production address, project, volume or real user appears in staging.

## Check 2: a hosted backup restores

Run it on staging first. Repeat with a fresh production backup just before promotion. That second run
holds real user data, so the owner runs it and keeps the files private. For production, follow
[the restore tests](../deployment/restore-tests/README.md): the same steps as two commands, with the backup
encrypted.

1. From a checkout of the version under test, record what the API holds. `<shell>` is the provider's
   command that runs a program in the API container and passes input through.

   ```sh
   <shell> node --input-type=module - /data < api/scripts/data-manifest.mjs > before.json
   <shell> tar -C /data -czf - . > backup.tgz
   <shell> node --input-type=module - /data < api/scripts/data-manifest.mjs > after.json
   node api/scripts/data-manifest.mjs --compare before.json after.json
   ```

   If the last command does not say `"equal": true`, someone wrote during the copy. Start again.
2. Restore into a new, empty folder on a private computer, never onto the live volume.

   ```sh
   mkdir restored && tar -C restored -xzf backup.tgz
   node api/scripts/data-manifest.mjs restored > restored.json
   node api/scripts/data-manifest.mjs --compare before.json restored.json
   sha256sum backup.tgz
   ```

3. Open the copy with the version that is live and with this one. Do not start the API on it by hand:
   the copy still holds people's notification addresses and reminders, and the server would send them again.
   This script blocks every outgoing connection:

   ```sh
   node api/scripts/restore-check.mjs --data restored --live <api folder of the live version> --next api
   ```

4. On staging, restore the same copy to a disposable service or local stack and open one synthetic
   account's workout.
5. Restore a Supabase backup to a disposable project and compare the user count. The API backup does
   not contain Supabase accounts. A new Supabase project may cost money, so ask the owner first.
6. Delete the restored copy when finished.

**Pass:** both comparisons say `"equal": true`, `restore-check.mjs` prints `PASS`, a known
synthetic workout opens with the right sets, and the Supabase user count matches. Record the checksum,
the time and the counts only. Manifests contain account ids.

**Fail:** any file is missing or changed, or the workout does not open. No restore, no promotion.

## Check 3: two accounts cannot see each other

Run only after check 1 passes.

1. Run the browser steps with the two test users:

   ```sh
   node scripts/acceptance/staging-check.mjs accounts --commit <release-sha>
   ```

   It signs A in, logs workouts online and offline, opens them in a second browser, signs out, signs B in
   there and looks for anything of A's. It leaves four workouts dated between 1980 and 2009 and one tiny
   picture in A's profile. Wait a minute between runs: the server allows 30 sign-in requests a minute.
2. Run the hosted account tests:

   ```sh
   node --test supabase/tests/live.test.mjs supabase/tests/live-account.test.mjs
   ```

3. By hand, as A, create an API token in Settings > Integrations. Sign in as B and look at the same page.
4. Connect an assistant to A with read access only. Ask it for workouts, then ask it to log one. Revoke
   the access and ask again.

**Pass:** step 1 reports 0 failed. Step 2 reports 0 failed and 0 skipped, or 1 skipped without
`LIVE_USER_DISPOSABLE`. B does not see A's token. The assistant reads only A's workouts, its write is
refused, and after the revoke it reads nothing.

**Fail:** any item crosses over, even briefly. Stop the release and keep the screenshots.

## Check 4: real phones

Only a person holding the phones can do this. Use the staging site after check 1 passes, a synthetic
account, one iPhone and one mid-range Android phone. Record results in
[devices.md](../next/devices.md) with the app version, phone, system version, name and date.

| # | Do this | Pass |
|---|---|---|
| 1 | Open the staging site and add it to the home screen. Open it from the icon | It opens full screen, with no blank page |
| 2 | Sign in and log a workout with three sets | The same sets show on a desktop browser within a minute |
| 3 | Turn on airplane mode, close the app and reopen it. Log another workout | The first workout is there and the second one saves |
| 4 | Turn airplane mode off and wait a minute | The second workout shows on the desktop once, not twice |
| 5 | Start a rest timer and lock the phone until it ends. Unlock | The timer shows the right time |
| 6 | Turn the phone sideways, then set the system text size to large | Nothing important is cut off, and the buttons still work |
| 7 | Explore > More ways to train > Movement lab. Tap "Start camera", allow it and do 10 squats | It counts 9 to 11 |
| 8 | Repeat 7 but refuse the camera | A clear message, not a blank screen |
| 9 | Explore > 3D muscle map. Turn it, switch apps for a minute and come back | The map still draws |
| 10 | Turn on VoiceOver or TalkBack and start a workout | Each button is read with a name that makes sense |
| 11 | Open a workout in History, then its menu > Share as image > Story 9:16 > Share | The picture arrives complete |
| 12 | Settings > Reminders: turn on "Push notifications" and allow them. Tap "Send test notification" and lock the phone | The notification arrives |
| 13 | Close the app fully, open it signed out and tap "Sign in or create account". Do this five times | "How old are you?" shows every time |
| 14 | Three times, each in a new private window, because the opening shows only once per browser: scroll the page or tap the round arrow button; lift the dumbbell instead; tap "Skip to sign in" | Each way ends at the sign-in panel. The picture moves without long stops, and nothing gets stuck |
| 15 | Explore: on the map of the gym, tap an area such as "Racks". Then clear it with the chip that names it | The list shows only exercises for that area, then all of them again. Every name on the map can be read |
| 16 | Progress > Journal, with notes from at least two months. Turn a page with a month at the top, then with the button under the notes | The right month opens each time, and you can still scroll |
| 17 | In a workout, log a set heavier than your best for that exercise. Repeat with VoiceOver or TalkBack on | "Record!" shows with the set, and does not hide the next button for long. The reader says it once |
| 18 | Tick the first set of a new workout, then the second | The check shows right after the tap. Write down any wait you notice |
| 19 | On a tablet, or on a phone from the home screen icon, because the bar is hidden on screens up to 740 px high: in a workout in card view, with a weight filled in, push the bar up until it locks and let go. For the next set push it halfway and let go | The first push logs one set. The second logs nothing |
| 20 | Start a workout and finish one. Do both again and close the full-screen moment early with the X | The workout runs, or is saved, each time, and nothing gets stuck |
| 21 | Progress > "Your year", then go through every card | Every card can be read, and the last one closes |

Row 12 needs the app on the home screen on an iPhone. Row 13 is there because an automated iPhone check
missed that question once on 2026-12-22 and the cause was not found. Rows 14 to 21 are features that are new
in `fef1608e`, the [next release](RELEASE-CANDIDATE-fef1608e.md). They have only been tried in emulated browsers, and the version that is
live before that release does not have them. Row 14 needs reduced motion off. With an external keyboard on an iPhone, also press
Tab through Settings: what is selected must never hide behind the bar at the bottom.

**Pass:** every row passes on both phones. A failed row becomes an issue, and the owner decides whether
it blocks the release.

These rows do not cover Safari 15.5, the oldest iPhone version the app supports. If nobody has such
a phone, the owner either accepts that as a recorded risk or raises the minimum version.

## Record of hosted and phone runs

Add a row for each run. Leave a check open until its row says pass.

| Check | Version | Date | Who | Result |
|---|---|---|---|---|
| 1. Separate staging | | | | not run |
| 2. Hosted restore, staging | | | | not run |
| 2. Hosted restore, production backup | | | | not run |
| 3. Two accounts, hosted | | | | not run |
| 4. iPhone | | | | not run |
| 4. Android | | | | not run |
