# What is still open after the release of 2026-12-24

Read again on 2026-12-25. **`ef3174f92` is live** ([record](final-acceptance-2026-12-23/PRODUCTION-RELEASE-2026-12-24.md)),
and the gates below are still open. This is the short list: the current state of each gate and who can move it. The gate
numbers are the ones older records use; the full list is the [gate matrix](final-acceptance-2026-12-23/RELEASE-GATE-MATRIX.md),
and the exact procedures are in the [owner action packet](final-acceptance-2026-12-23/OWNER-ACTION-PACKET.md). Nothing here is
a go to merge, deploy, migrate or spend money.

## On hold for the owner, 2026-12-25

The next release is [`ef5a8da2`](RELEASE-CANDIDATE-ef5a8da2.md), checked on 2026-12-25. Choosing it was not a go to deploy, and
nothing has been deployed. Item 1 is done. The other seven wait for the owner. **The go (5) waits for 2, 3 and 4: the lawyer's review, both backups and both restore tests, all passed, in any order.** The owner decided this on 2026-12-25, and it holds for any commit that replaces `ef5a8da2`. Items 6 to 8 do not hold it up.
Nobody else can do or decide them. The live site was last [read in full](#state-on-2026-12-25-1037-utc) at 10:37 UTC on 2026-12-25. At 11:18 UTC
the versions, the health checks and the sign-up pause were the same, and the copy for item 3 did not exist yet. The same again at 12:33 UTC,
and at 14:18 UTC for the page, the health checks and the pause. At 15:35 UTC the versions, the health checks, the pause and the missing copy were all the same.

**New, for item 5:** the commit to name in the go is `ef5a8da2`. It is `main` with #419, #423 and #425, and replaces `f12f432d`. The main reason is a body photo that could stay on the device after sign-out (#425).
The server code is the same, so items 3 and 4 do not change.

**When each condition counts as passed:**

| Condition | Passed when | Now |
|---|---|---|
| Lawyer's review (2) | The lawyer has answered the questions, and no answer needs a change in the app before `ef5a8da2` goes live. The hidden legal pages may still wait for a later release. This is an agent's wording, for the owner to confirm | No word yet that it was sent |
| Accounts restore test (3) | Every point under ["Pass, all of these"](../deployment/restore-tests/README.md#a-accounts) | The copy is not made |
| Training restore test (4) | [Both commands](../deployment/restore-tests/README.md#b-training) print `PASS` on real data | Not run |
| Backups on the day | A Supabase backup and a training copy, both less than a day old when the deploy starts. After an early restore test, only the copy of 4 and the look at the backup date are repeated | On the day |

The day itself is [written out step by step](RELEASE-CANDIDATE-ef5a8da2.md#2-deploy-after-the-go): who clicks what, when to stop, the checks after it, the G15 measurement and the way back.

**No pull request waits for it.** Everything merged up to #425 is in `ef5a8da2`.

| # | Waiting for | How it is unblocked | What happens then |
|---|---|---|---|
| 1 | **Done.** One sign-in on the live site with an existing account | 2026-12-25, 10:56 UTC, reported by the owner: signed in, and the logged workout, the routines and the plan for the day were there | Nothing more. The wider journey in [A9](final-acceptance-2026-12-23/OWNER-ACTION-PACKET.md) is still open and does not hold up `ef5a8da2` |
| 2 | Legal review (A2) | Send a lawyer `LEGAL-DRAFTS-corrected.docx` and `LAWYER-PACK.docx`, which the owner has (2026-12-25). The first is the three drafts with every correction as a tracked change, [these facts](../legal/HOSTED-LEGAL-PAGES.md#facts-to-correct-in-the-text) included; the second holds the 23 questions in order. They replace `IronVane-legal-review-packet.docx` (16 questions). `OWNER-STEPS.docx` says how to find a lawyer and what to say | An agent puts the answers into the text as a draft pull request. If they change the app, the release becomes a new commit, which is checked again and named in the go |
| 3 | The accounts copy (A7, part A) | Make the [paid temporary copy](../deployment/restore-tests/README.md#a-accounts). Send the backup's date, time and time zone, and the copy's reference. The date also covers the accounts half of A0 | An agent compares the copy with production and says when to delete it |
| 4 | The training backup (A0, and A7 part B) | [Copy and check it](RELEASE-CANDIDATE-ef5a8da2.md#1-backups-owner). Send what both commands print | An agent checks both outputs |
| 5 | The go for `ef5a8da2` | After 2, 3 and 4 have all passed, the owner writes `Deploy ef5a8da2 to production`, or the same with the commit that replaced it. The backups must be less than a day old when the deploy starts, so take fresh ones if the lawyer takes longer. The go accepts that G16 to G18 are still open and that nobody has tried the new features on a real phone | [The deploy steps](RELEASE-CANDIDATE-ef5a8da2.md#2-deploy-after-the-go) |
| 6 | The phone checks (A6) | After 5, [rows 1 to 21](RELEASE-CHECKS.md#check-4-real-phones) and [rows 2a to 2e](final-acceptance-2026-12-23/DEVICE-ACCEPTANCE.md#the-owners-checklist) on one iPhone and one Android phone. G18 closes only with a run on staging | An agent records the results and looks into each failed row |
| 7 | Staging (A3) and the proxy secret (A4) | A3: yes or no to a new free Supabase project, and in which organization. A4: a time to set the secret, staging first. A4 can be tested without A3 | A3: an agent replaces the old project's address in the checks and guides. A4: an agent checks the limit on staging, then on production |
| 8 | An uptime check from outside (G24) | Yes or no to [one free Sentry monitor](#an-uptime-check-from-outside). Nothing is set up, and nobody signs up for anything before the yes | After a yes, the owner or an agent sets it up, an agent checks that it reads the address, and G24 can close |

### An uptime check from outside

Nothing tells the owner today when the site is down. **Suggested: yes, one Sentry monitor.** The owner already has a Sentry
organization, it can ask with `GET`, and one monitor is free. It adds no script to the site and reads no personal data.

**What is free.** [Every Sentry plan includes one uptime monitor](https://docs.sentry.io/pricing/quotas/manage-cron-monitors/), and none is in
use (read on 2026-12-25). A second one needs a paid plan with a pay-as-you-go budget. So it watches the API only: that request
passes the Cloudflare Worker as well, and the API answers 503 when it cannot save workouts. It does not notice when only the
MCP server is down, or when the page loads but does not start.

**After a yes** (names from [Sentry's guide](https://docs.sentry.io/product/monitors-and-alerts/monitors/uptime-monitoring/); the screens were not opened):

1. In Sentry, look at **Organization Settings > Subscription**. Leave the pay-as-you-go budget at 0 and choose no paid plan.
2. Create a project named `ironvane`. The organization has none, and a monitor belongs to a project. Do not add Sentry's code to the app.
3. [Create a monitor](https://sentry.io/monitors/new/), type **Uptime**:

   | Setting | Value |
   |---|---|
   | URL | `https://ironvane.sorensadr.com/api/health` |
   | Method | **`GET`**. The API answers `HEAD` with 404, which would look like an outage |
   | Interval | 5 minutes |
   | Timeout | 10 seconds. The form starts at 5 |
   | Failure tolerance | 2, so an alert comes after about 10 minutes. The API is down for a short while during its own deploy |
   | Recovery tolerance | 1 |
   | Headers, body, sampling | leave empty or off |

4. Create an alert for downtime issues that sends an email to the owner. Without it, Sentry records an outage and tells nobody.
5. An agent reads the monitor back and checks that its first results are good. Then G24 can close.

If a screen asks for a card or a paid plan, stop. To undo it, delete the monitor.

**Not chosen:** UptimeRobot, Better Stack and HetrixTools each need a new account. Their own terms could not be read from here, and
other sites disagree on whether the free plans allow use by a business. Pro is planned for later, so that matters.

### State on 2026-12-25, 10:37 UTC

Read only. Nothing was changed.

| Part | Read |
|---|---|
| Web | version `1ba4eaf4` at 100 %, entry `assets/index-LLbaYz2D.js`. Page, API and MCP answer 200, `http://` answers 301 |
| API and MCP | `c3378db4`, deploys `dep-dcm7cht9el5s7386470g` and `dep-dcm7dgl9el5s73868200`, both live |
| Supabase | healthy, 8 updates applied, `delete-account` v6, `export-account` v5. Security advisor: no errors or warnings, one note about tables that only the server reads. New sign-ups off, email sign-in on |
| Way back | Cloudflare still holds `1ba4eaf4` and the three versions before it |
| Proxy secret (A4) | the live Worker has no secrets, so A4 has not been started there |
| `main` | `be2a9c92`, CI passed. Since `b79aecf9` nothing changed in the API, the MCP server, the database, the Worker, the deploy workflow or the packages |
| Known vulnerabilities | none in what ships. The three in a test-only package (`linkedom`) are still there, with no fixed version |

## Decided by the owner

- The first release is the latest `main`, not a rebuild of the live version (2026-12-22).
- Free at launch, Pro later. Accounts in the United States only (2026-12-22).
- Operator Soren Sadr, an individual. Contact `sorensadr@gmail.com`. Delaware law (2026-12-22). A lawyer may still advise otherwise.
- Staging access stays separate from production (2026-12-22).
- No production deploy, migration or data change without an explicit go, and not before the lawyer's review and
  both restore tests (2026-12-22). On 2026-12-24 the owner approved `ef3174f92` in writing before those were done. That
  approval covers this one commit only.
- **The rule above applies to the next release, with no exception** (2026-12-25). `ef5a8da2`, or the commit that replaces it, goes live only after the backups, the lawyer's review and both restore tests
  have all passed. Their order does not matter. This is not a go: that still takes the owner's own words with the commit in them.
- The next release is `main` with the fixes up to #425, which is `ef5a8da2`. The owner said "do what is best" (2026-12-25, evening, passed on by the monitoring session), and the choice followed the agent's advice. It replaces `ad1faba8`,
  `b79aecf9`, `d8351869`, `4649b8b8`, `fef1608e` and `f12f432d`, chosen earlier the same day. This names the commit. It is not the go.
- New sign-ups are paused until the legal pages are in force (2026-12-25). The site shows none of those pages yet.
- The accounts restore test will be run on a temporary paid copy that the owner makes and deletes (2026-12-25).
- Cloudflare: Always Use HTTPS on and TLS 1.2 minimum, approved and set on 2026-12-25.

## Open gates

| Gate | Prepared | Still needed | Who |
|---|---|---|---|
| **O1. Restore tests** | [Scripts, steps and pass criteria](../deployment/restore-tests/README.md), rehearsed on made-up data | Part B, the workouts: copy the live disk to the owner's computer. Free | Owner |
| | | Part A, the accounts: restore a Supabase backup to a new project. **Costs money** while the project exists | Owner creates and deletes it, an agent compares |
| **O1. Staging** | [Checks 1 and 3](RELEASE-CHECKS.md). The site runs an older build, and its Supabase project was deleted on 2026-12-23 | A new Supabase project, access in an environment of its own, two test users, approval of the staging deploy | Owner, then an agent |
| **O2. Real phones** | [Check 4](RELEASE-CHECKS.md#check-4-real-phones) | One iPhone and one Android phone, after staging runs the candidate | Owner |
| **O3. Legal** | Pages are built, and hidden until a build sets their date | A lawyer answers every open mark in [the legal pages](../legal/HOSTED-LEGAL-PAGES.md) | Lawyer, through the owner |
| **O4. Go** | Given and used on 2026-12-24 for `ef3174f92`. Next: [`ef5a8da2`](RELEASE-CANDIDATE-ef5a8da2.md), chosen and checked | The backups, the lawyer's review and both restore tests, all passed (O1 and O3). Then the go, in writing | Owner |
| **G15. Performance** | [Measured on the live site](final-acceptance-2026-12-23/LIVE-EVIDENCE-2026-12-24.md): it misses its lab targets. The fix ([#377](https://github.com/sorensadrgit-art/openGym/pull/377)) is in `ef5a8da2` and meets them on a local copy | A measurement of the live site after that release | Agent, after the go |
| **G24. Monitoring** | Health addresses answer | Yes or no to an uptime check from outside | Owner |

## Your steps, in order

These are the steps to the release with the legal pages. For the next release, `ef5a8da2` or its successor, the
[table at the top](#on-hold-for-the-owner-2026-12-25) says what must be done first: steps 0 to 3 here. The two lists have their own numbers.

**Step 0 comes first**, because production has run since the release without the backups that were due before it. Steps 1, 3
and 4 do not wait for each other. Start the lawyer early, because that takes longest and can change the app.

| # | Step | Waits for | Done when |
|---|---|---|---|
| 0 | Take the backups: copy the training data, and confirm a Supabase backup. Both less than a day old when a deploy starts, and the Supabase one from 2026-12-24 01:29 UTC or later ([A0](final-acceptance-2026-12-23/OWNER-ACTION-PACKET.md)) | nothing | The copy is on your computer and you have the backup's date |
| 1 | Send [the approved text](https://claude.ai/artifact/ENT6ZihpHSFaWFtuCDZGQf) and the four questions in [the legal pages](../legal/HOSTED-LEGAL-PAGES.md#before-they-go-live) to a lawyer. The text is private, so share it or export it first | nothing | Every mark and question has an answer |
| 2 | The [workouts restore test](../deployment/restore-tests/README.md#b-training). It is the same run as the copy in step 0. Free | 0 | Both commands print `PASS` |
| 3 | Make the copy for the [accounts restore test](../deployment/restore-tests/README.md#a-accounts), chosen on 2026-12-25. It is paid while it exists, [a few cents by the list price](../deployment/restore-tests/README.md#a-accounts) | nothing | The copy exists, and an agent has the backup's time and the copy's reference. Then the comparison passes and you delete the copy |
| 4 | Decide on a new staging Supabase project and its organization, [make it](STAGING-REBUILD.md), then set up [staging access](RELEASE-CHECKS.md#set-up-staging-access-once) with its address | nothing | An agent can read staging |
| 5 | Approve the staging deploy, and any database update staging lacks | 4 | Checks 1 and 3 pass there |
| 6 | Do the [phone steps](RELEASE-CHECKS.md#check-4-real-phones) on one iPhone and one Android phone. While there is no staging, a run on the live site after `ef5a8da2` finds faults early, but G18 stays open | 5 | Every row passes on both |
| 7 | For the release with the legal pages: give the go in writing, with the full commit | 1 to 6 | An agent starts the [release order](../deployment/restore-tests/README.md#order-for-the-release) |

`ef5a8da2` does not contain the legal pages. It needs steps 0 to 3 as well, and can go with steps 4 to 6 still open. The sign-in it also needed was done on
2026-12-25. If the lawyer's answers change the app before it goes live, its successor may be the release with the legal pages, and then step 7 applies.

**The commit in step 7 cannot be `ef5a8da2` or `main` as it is today.** The lawyer's answers go into the app's text, and
that makes a new commit. Steps 5 and 6 are still worth doing before that, because they find faults early. Afterwards, compare the tested
commit with the final one, using the command at the top of [the release checks](RELEASE-CHECKS.md):

- Only the legal text changed: deploy the final commit to staging, run the public check and read the pages.
- Sign-up changed, for example with a consent step: repeat check 3 and phone rows 1, 2 and 13 as well.
- Anything in `supabase/` changed: repeat the accounts restore test too.

Keep changes to `supabase/` out of pull requests until the release all the same. On 2026-12-23 one such pull request made
Supabase create a temporary preview database, which may be billed.

## No longer open

| Was open | Evidence |
|---|---|
| Supabase deploying to production by itself | 2026-12-23: the owner found **Deploy to production** off in the [integration settings](https://supabase.com/dashboard/project/krpnvhygxvupniurqytj/settings/integrations), and again after reloading the page. So a merge does not start the database updates. Look once more on the release day |
| Account emails | 2026-12-22: a reset email from production was delivered from `mail.sorensadr.cloud`. Read on 2026-12-23, its link opens `https://ironvane.sorensadr.com/#/account`. The live site could not sign anyone up then. Since the release its sign-in form reaches the production project, and the owner signed in with an existing account on 2026-12-25. Nobody has tried a new sign-up or the rest of the signed-in journey yet ([A9](final-acceptance-2026-12-23/OWNER-ACTION-PACKET.md)) |
| Way to deploy the web app | The [Cloudflare workflow](../deployment/CLOUDFLARE-RELEASES.md) passed two staging rehearsals and deployed production on 2026-12-24 ([record](final-acceptance-2026-12-23/PRODUCTION-RELEASE-2026-12-24.md)) |
| Opening the app offline | Fixed on `main` ([#342](https://github.com/sorensadrgit-art/openGym/pull/342)), with a browser test on three engines. Not tried on a phone |
| Donation links and "no subscriptions" in Settings | Replaced with the legal pages ([#343](https://github.com/sorensadrgit-art/openGym/pull/343)) |
| Sign-ups without legal pages | 2026-12-25, 02:52 UTC: **Allow new users to sign up** turned off in production Supabase. Read from outside at 02:56 UTC: the public setting refuses new accounts, and email sign-in is still on. The owner signed in with an existing account at 10:56 UTC the same day, so the pause does not lock out existing users. Turning sign-ups on again is a step in [the legal pages](../legal/HOSTED-LEGAL-PAGES.md#before-they-go-live) |
| Plain `http://` and old TLS (A5) | 2026-12-25: set with the owner's approval and read back. `http://ironvane.sorensadr.com` answers 301 to `https://`, the zone's minimum is TLS 1.2, and the page, the API and MCP answered 200 after each change. An old TLS client was not tried |
| Privacy facts that depend on server settings | 2026-12-23: the API has no setting that turns on IP logging, trainer access or the shared library. See [the legal pages](../legal/HOSTED-LEGAL-PAGES.md#before-they-go-live) |

## Can wait

- **Sign-up limits:** Resend's free plan sends 100 emails a day, shared with staging, and Supabase starts at 30
  new users an hour with an own mail sender. Raise both before a big announcement.
- **Paid plans:** price, refund and cancellation terms, Stripe test mode, and the media licence for a paid product.
- **Content and device review:** 56 exercise guides, languages, Safari 15.5 sharing, and real Flex, Garmin,
  Health Connect and Gadgetbridge files. [Device checklist](../next/devices.md). The guides stay marked as drafts.
- **Old contact details in git history.** They are no longer in the current files
  ([evidence](RELEASE-GATE-EVIDENCE-2026-12-21.md)). The owner decides whether to rewrite history.

That these can wait is this page's proposal. The owner can move any of them back up.
