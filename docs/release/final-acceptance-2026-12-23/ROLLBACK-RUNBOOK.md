# Rollback runbook, read 2026-12-23

**To undo the next release, `b79aecf9`, use [its own page](../RELEASE-CANDIDATE-b79aecf9.md#the-way-back).** The way back from the
release of 2026-12-24 is [restore-tests/README.md, "The way back"](../../deployment/restore-tests/README.md#the-way-back)
and the Cloudflare workflow's `rollback` operation ([CLOUDFLARE-RELEASES.md](../../deployment/CLOUDFLARE-RELEASES.md#roll-back)).
This page only records what was re-read today and what was rehearsed. It adds no second procedure.

## Live values re-read on 2026-12-23 (read-only, provider connectors and public endpoints)

| Part | Live now | Matches the README |
|---|---|---|
| Web, production Worker `ironvane-preview` | version `20f08d6f-f212-46ee-b638-2b7a74086931`, deployed 2026-12-11, entry `assets/index-BEAib7ZS.js` | yes |
| Web, staging Worker `ironvane-staging` | version `0fa5c803…` (v20, 2026-12-19). The 2026-12-23 rehearsal deployed `4bbd134b` and rolled back to it | n/a |
| API, Render `ironvane-api` (`srv-dc2dvaek1f9s73fmhfc0`) | commit `a71f7318`, deploy `dep-dcarmlt9el5s73agat50`, auto-deploy off, 1 GB disk at `/data`, region virginia | yes |
| MCP, Render `ironvane-mcp` (`srv-dc2gncuk1f9s73fv18s0`) | commit `9224fd0d`, deploy `dep-dcat61p7lnhs73coo11g`; `/mcp/health` answers `0.3.0` | yes |
| `delete-account` | version 5, verify_jwt off | yes |
| `export-account` | version 4, verify_jwt off | yes |
| Database | 4 migrations applied, newest `20261123031720`; the 4 billing migrations are pending as documented | yes |

## After the 2026-12-24 release

The table above is the way back from this release only. Live since 2026-12-24, and read again on 2026-12-25 at 10:03 UTC (web and API): web version `1ba4eaf4-e2bd-4bf8-b01c-6192aab48aec`
(entry `assets/index-LLbaYz2D.js`), API deploy `dep-dcm7cht9el5s7386470g`, MCP deploy `dep-dcm7dgl9el5s73868200` (0.5.1),
`delete-account` v6, `export-account` v5, 8 migrations. Record: [PRODUCTION-RELEASE-2026-12-24.md](PRODUCTION-RELEASE-2026-12-24.md).

## What was rehearsed

| Step | Evidence | Result |
|---|---|---|
| Web deploy and roll back on staging | [run 51244959730](https://github.com/sorensadrgit-art/openGym/actions/runs/51244959730), commit `4bbd134b` | passed, staging back on its earlier version |
| API restart and full restore of `/data` | `api/test/server-ops-drill.test.js` (in the 2026-12-23 API run, 1,344 passed) | passed on synthetic data |
| Database updates and their undo | `docs/deployment/restore-tests/test/rehearse.sh`, 2026-12-22, PostgreSQL 17.12 | passed on a copy of the real rows and on 8 made-up accounts |
| Render rollback (API, MCP) | not rehearsed; Render's deploy rollback is the documented path | **NOT RUN** |

## Order

Forward: README steps 0 to 8. Back: web, MCP, API, functions, then the updates only if needed, each by the row above.
The data itself is restored only by the owner, as a last resort, from the backup taken in README step 2.

## Not covered here

- A production rollback has never been executed. The web path was rehearsed on staging only.
- Corrected 2026-12-25: Render [snapshots the API's `/data` disk every 24 hours and keeps each for seven days](https://render.com/docs/disks#disk-snapshots).
  An earlier version said there was none. Nobody has looked at the list on the service's Disk page or restored one, and a
  restore overwrites the live disk. README part B (copy the disk) is still the backup to rely on, owner-run.
