# Restore tests before a production release

IronVane keeps people's data in two places, and each needs its own proven backup before anything in
production changes:

| Part | Holds | Where |
|---|---|---|
| A. Accounts | sign-in, profiles, consents | Supabase production |
| B. Training | workouts, routines, photos, settings | the `/data` disk of `ironvane-api` on Render |

Both tests work on separate copies. **Never press Restore on the production project or disk**: it
overwrites the live data. Neither test is a go for the release. The owner gives that separately.

## State on 2026-12-25

| | Result |
|---|---|
| A, copy of the real rows | Passed 2026-12-22 on PostgreSQL 17.12: 10 of 10 tables equal, four updates changed no row, undo worked. That copy was deleted, and it was not Supabase's own backup |
| A, tools on this page | `test/rehearse.sh` passed on PostgreSQL 17.12 on 2026-12-22. On 2026-12-25 it passed on 16.16 with 8 made-up accounts, now with a copy that already has all eight updates |
| A, the two queries on production | Ran on 2026-12-25 at 12:37 UTC on PostgreSQL 17.12, read only, with just the row counts returned: all ten tables readable, time zone UTC, a date on every row, every billing count 0 |
| B, real data | Passed 2026-11-27 ([record](../DATA_MIGRATION.md#status)), too old to rely on. Nobody has opened real data with the new version |
| B, tools on this page | Passed 2026-12-25 with 5 made-up profiles and 240 workouts, with `4649b8b8`, whose `api` folder is the same as in `ef5a8da2`, and `c3378db4`, with every command of part B run from an empty folder. A local stand-in took the place of Render, so the SSH connection itself was not tried |
| **A and B, current production backup** | **Not run.** The owner chose on 2026-12-25 to make the copy for A |

Production has had all eight database updates since 2026-12-24 01:29 UTC, and the steps below are written for a backup
taken after that. An older backup lacks four of them: see [an older backup](#an-older-backup).

## A. Accounts

A new project **costs money while it exists**. Supabase shows the amount before it creates it, as a monthly
figure, and [bills by the hour](https://supabase.com/docs/guides/platform/manage-your-usage/compute) until the
project is deleted. The copy gets the size of production. Production's settings (60 connections, 224 MB of shared
buffers, read 2026-12-23) fit the smallest paid size, Micro: 0.01344 US dollars an hour, so about 0.32 a day or
10 a month. The amount on Supabase's screen is the one that counts.

**Owner:**

1. Open the production project in Supabase, then **Database > Backups > Restore to new project**.
2. Pick the newest backup, from 2026-12-24 01:29 UTC or later. Write down its date and time, with the time zone.
3. Name the new project `ironvane-restore-test`, read the cost, and confirm only if you accept it. Create it in
   the same organization, so the connected account can read it.
4. Do not add its address to any app, and send nobody to it. Give the agent the backup's time and the project's reference,
   never a key or a password.

**Agent or operator.** Steps 5 to 7 only read, on production and on the copy. Anything that writes goes on the copy only.
Check the project reference before every command.

5. Run [`accounts-fingerprint-readonly.sql`](accounts-fingerprint-readonly.sql) on production and on
   the copy. Save the answers outside the repository, then compare:

   ```sh
   node api/scripts/compare-accounts.mjs production.json copy.json --backup-at <backup time, UTC>
   ```

6. Run [`billing-rows-readonly.sql`](billing-rows-readonly.sql) on both. It covers what the fingerprint leaves out.
7. Read the copy's migration list and run Supabase's security advisor on it.

**Owner:** delete `ironvane-restore-test` once the result is recorded. It holds real accounts.

**Pass, all of these:**

- [ ] The comparison prints `PASS`. It lists any row that changed after the backup, and nothing unexplained.
- [ ] Both answers of step 6 are the same. While Pro is off, every count in them is 0.
- [ ] The copy has eight migrations with the version numbers in `supabase/migrations/`.
- [ ] The advisor shows no warning that production does not have.

**Fail:** anything else. Stop, keep the copy, and change nothing in production.

A row that only the copy has means someone deleted their account after the backup. Confirm that in
the production auth logs. Such an account must not come back if this backup is ever used.

This proves the data. It does not prove sign-in on the copy: Supabase does not carry
over auth settings, functions or keys to a new project.

A copied database starts its own scheduled jobs and outgoing calls [as soon as it is
restored](https://supabase.com/docs/guides/platform/clone-project). Production had no extension for either on 2026-12-25
(`pg_cron`, `pg_net`, `http`, `wrappers`). Look again if one is added.

### An older backup

A backup from before 2026-12-24 01:29 UTC lacks four updates. Compare it as in step 5, then on the copy only:

1. Run [recovery kit](../billing-review-recovery/README.md) files 0, 1 and 1b.
2. Apply the four files below in order, exactly as they are. Run kit file 2 right after the second.
   1. `20261213094500_billing_operation_guard`
   2. `20261213120000_billing_review`
   3. `20261216130000_stripe_snapshot`
   4. `20261218151000_billing_reservation_confirmation`
3. Read the copy's migration list. It must show those four **version numbers**. Some tools record the
   time of the run instead, and then the next `supabase db push` would try to apply the files again. If that happens,
   correct the list as in [supabase/README.md](../../../supabase/README.md) and use the same method in production.
4. Take the copy's fingerprint again and compare it with its first one:

   ```sh
   node api/scripts/compare-accounts.mjs copy.json copy-updated.json --updates
   ```

5. Do steps 6 and 7 above.

It passes if both comparisons print `PASS`, every "must be 0" column of kit files 1b and 2 is 0, and the rest of the
list above holds.

## B. Training

This reads the live disk and changes nothing on it. It costs nothing.

Render also [takes a snapshot of the disk every 24 hours and keeps it for seven days](https://render.com/docs/disks#disk-snapshots).
That does not replace this copy: restoring a snapshot overwrites the live disk, and nobody has checked that one opens.
**Never press Restore on the disk** as part of this test.

**Once, owner:** add an SSH key to Render. In a terminal (on Windows, use WSL):

```sh
ssh-keygen -t ed25519 -f ~/.ssh/render_ironvane     # choose a passphrase
cat ~/.ssh/render_ironvane.pub                       # paste this one line into Render
```

In Render, open **Account settings > SSH public keys > Add**. Then open `ironvane-api`, **Connect > SSH**, and
copy the address, which looks like `srv-…@ssh.virginia.render.com`.

**Prepare, on the same computer.** You need `git`, `gpg`, `npm` and Node 20 or newer (`node -v`). These steps passed on Node 18, 20, 22
and 26 on 2026-12-25, so an older WSL with Node 18 is no reason to stop. No checkout of the project is needed: this fetches the `api` folder only. With git older than 2.36 it may download the whole project. It still works.

**If the copy says "Nothing was copied"**, it has already made the empty folder. Run `rmdir ~/iv-backup` before you try again. In a new terminal window, run the `ssh-agent` line again first.

```sh
git clone --filter=blob:none --no-checkout https://github.com/sorensadrgit-art/openGym ~/iv-src
cd ~/iv-src && git sparse-checkout set api
git worktree add --detach ~/iv-next ef5a8da2fa6ef0bdda6b96fb4a33c5dd480a1203       # the next release
git worktree add --detach ~/iv-live c3378db406ee4a95f5253559fd8817fc3e1dbd57       # live now, and what a rollback returns to
(cd ~/iv-next/api && npm ci --omit=dev) && (cd ~/iv-live/api && npm ci --omit=dev)
eval "$(ssh-agent)" && ssh-add ~/.ssh/render_ironvane
ssh -T <address from Render> 'ls /data/db.json'      # prints /data/db.json when the connection works
```

**Copy.** It asks for a new passphrase for the backup. Save it in a password manager: without it the
backup is useless.

```sh
~/iv-next/api/scripts/copy-data.sh <address from Render> ~/iv-backup
```

The passphrase needs at least 12 characters. For another copy later, use a new folder name such as `~/iv-backup-2` here and below: the script
stops when the folder exists.

**Check that both versions open it:**

```sh
node ~/iv-next/api/scripts/restore-check.mjs --data ~/iv-backup/restored --live ~/iv-live/api --next ~/iv-next/api
```

**Pass, all of these:**

- [ ] The first command prints `PASS`, and its user count is the number you expect.
- [ ] The second prints `PASS`. Its three stages are the live version, the new version, and the live version
      again after a rollback. Each shows the same number of workouts.

Record the time, the SHA-256 and the counts. Nothing else from the output or the files goes in the repository.

**Then** keep `data.tgz.gpg` and delete the rest:

```sh
rm -rf ~/iv-backup/restored ~/iv-backup/*.json
```

**Do not start the API on a copy of real data by hand.** The copy still has people's notification addresses
and reminders, so the server would send them again. `restore-check.mjs` blocks every outgoing connection.

If `copy-data.sh` cannot connect, stop there. Nothing was changed.

## Order for the release

Each line waits for the one before it, and the whole list waits for the owner's written go. The detail is in the
[promotion order](../../acceptance/RELEASE-READINESS-2026-12-15.md#promotion-order).

Steps 3 to 5 were done on 2026-12-24. `ef5a8da2` changes nothing in the database or the functions, so its order is on
[its own page](../../release/RELEASE-CANDIDATE-ef5a8da2.md#2-deploy-after-the-go).

| # | Do | Go on only if |
|---|---|---|
| 0 | Check that Supabase's GitHub integration cannot deploy to production by itself ([where](../../release/OWNER_DECISIONS.md#no-longer-open)) | **Deploy to production** is off, as the owner saw on 2026-12-23 |
| 1 | Record the way back: the values below, read again | They match, or the new values are written down |
| 2 | Repeat the copy in B, and look up the newest Supabase backup. Both less than a day old when the deploy starts | `PASS`, and the owner has seen the date |
| 3 | Kit files 0, 1, 1b on production | Every "must be 0" is 0 |
| 4 | The four updates, with the method that passed in A. Kit file 2 after the second | Zeros again, eight versions listed, fingerprint `--updates` passes |
| 5 | Deploy `delete-account` and `export-account`, keeping "Verify JWT" off as it is now. The four billing functions stay undeployed while Pro is off | Both answer 401 without a session |
| 6 | `ironvane-api` on Render, by hand, at the release commit | `/api/health` is ok and writable |
| 7 | `ironvane-mcp`, same commit | `/mcp/health` is ok and shows the version in `mcp/src/server.js` |
| 8 | Web app through the [deploy workflow](../CLOUDFLARE-RELEASES.md) | Its own checks pass |

The API is down for a short while in step 6, because a service with a disk cannot run two copies.

### The way back

**This table undoes the release of 2026-12-24 only.** To undo the next one, `ef5a8da2`, use
[the way back on its own page](../../release/RELEASE-CANDIDATE-ef5a8da2.md#the-way-back): the versions below are one release older.

Read on 2026-12-22 and 2026-12-23. What is live now is in the
[rollback runbook](../../release/final-acceptance-2026-12-23/ROLLBACK-RUNBOOK.md#after-the-2026-12-24-release).

| Part | Before the release | How to go back |
|---|---|---|
| Web | Worker version `20f08d6f-f212-46ee-b638-2b7a74086931` | [Roll back](../CLOUDFLARE-RELEASES.md#roll-back) |
| MCP | commit `9224fd0d`, deploy `dep-dcat61p7lnhs73coo11g` | Render > `ironvane-mcp` > that deploy > Rollback, or deploy that commit by hand |
| API | commit `a71f7318`, deploy `dep-dcarmlt9el5s73agat50` | Render > `ironvane-api` > that deploy > Rollback, or deploy that commit by hand. The data stays. Take a fresh copy first: deleted saved foods can come back |
| `delete-account` | version 5, read 2026-12-23: the code of commit `b97d79e2` | Deploy it from that commit, "Verify JWT" off. Do this before undoing the updates |
| `export-account` | version 4, read 2026-12-23: the code of commit `60c3b7c9` | The same |
| Database updates | four migrations, newest `20261123031720` | Usually leave them: they add things the old version ignores. To remove them, run kit files 5a, 5 and 6 in that order |
| The data itself | the backups from step 2 | Last resort, owner only: everything saved since the backup is lost |

Go back in the reverse order of the release: web, MCP, API, functions, then the updates if needed.

## Rehearse the tools

```sh
(cd api && node --test test/restore-check.test.js test/compare-accounts.test.js)
PG_BIN=<folder with initdb> docs/deployment/restore-tests/test/rehearse.sh     # PostgreSQL 17, not as root
```

The first runs in CI. The second does not: it needs PostgreSQL.
