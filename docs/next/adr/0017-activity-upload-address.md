# ADR 0017 — An upload address for activity files (R14)

**Status:** Accepted by the owner on 2026-12-09 as decision D18 ("as proposed"). Implemented on
this branch behind `ACTIVITY_UPLOADS`, off by default.

## Decision

A profile can make an **upload address**: a URL another app posts finished activities to, as raw
GPX, TCX or FIT files. The server only keeps the bytes, under `DATA_DIR/inbox/<profile id>/`,
until the next signed-in device of that profile collects them. The device reads each file with
the same on-device readers as **Watch or health app** (`lib/health-import.js`), imports it with the
same dedupe (`lib/health-records.js`), and asks the server to delete it only once what it held has
reached the server. The server never parses an activity and never writes the profile.

The use case is FitoTrack's auto-export ("Export workouts as GPX" with an "HTTP POST request"
target): a run recorded on an Android phone without Google services lands in openGym by itself.

## The switch

`ACTIVITY_UPLOADS=on` (also `1`, `true`, `yes`). Off by default, and it also needs `API_TOKENS`
not off, because the address is a token. With it off every new route is `404`, `/api/config` says
nothing about it and the card is not in Settings → Integrations. Turning it off later stops the
uploads at once; files already waiting stay on disk until the 30-day sweep removes them.

## Security rules

1. **A token of its own kind.** The address is an `ogt_` token of kind `inbox`, made by
   `POST /api/inbox/address` from a signed-in session only. It holds no scope, so it reads nothing:
   `/api/token/*`, `/api/data`, `/api/me` and every session route refuse it, as they refuse the
   calendar token. Only `POST /api/inbox/upload[/{token}]` takes it, and those two routes take
   nothing else: an ordinary API token, a calendar token, a session cookie or a session bearer is
   `401` (header form) or `404` (path form). A token only ever drops files into its own profile's
   folder. One address per profile; **Make a new address** ends the old one.
2. **It ends like every token**: turned off in the sheet or the token list, **Sign out everywhere**,
   a new password or an admin reset (the session version moves), a disabled or deleted account.
   No expiry date: an auto-export target is set once and forgotten. The token is sealed with the
   key derived from `data/secret` (the calendar feed's way) so the sheet can show it again; the
   server otherwise keeps only its SHA-256.
3. **Token in the URL.** FitoTrack's releases up to 16.3 (2026-08-22) have only a URL field for an
   HTTP POST target; a bearer token field exists on its main branch since 2026-11-10 but is not
   released. So the address carries the token in its path, like the calendar feed, and the same
   token is also accepted as `Authorization: Bearer` on `POST /api/inbox/upload`. Accepted risk:
   a URL ends up in logs. Mitigations: the token can only add files (no read, no delete, no
   change), the bundled nginx writes no access log for `/api/inbox/upload`, the person can make a
   new address in one tap, and uploads are rate-limited. A reverse proxy in front of openGym may
   still log the path; docs/SELF_HOSTING.md says so.
4. **What is kept.** The type is decided by sniffing the bytes, never by `Content-Type` or a name:
   a FIT header (`.FIT` at byte 8), or XML whose root element is `<gpx>` or
   `<TrainingCenterDatabase>` (a DOCTYPE, control bytes or anything else is `415`). The file is
   named by the server, `<sha256>.<gpx|tcx|fit>`, so a retried POST is stored once (`200
   duplicate`) and no name from the sender reaches the disk. Written to a `.tmp/` file (mode 0600,
   fsync) and renamed into place, then the directory is synced (`durable.js`). Ids in routes are
   64 lower-case hex characters or the route does not match; a traversal attempt is `404` or `400`.
5. **Limits.** 5 MB a file (`413`, and nginx's `client_max_body_size 5m` on the same path); 50
   files waiting per profile (`507 inbox-full`); less than 64 MB free on the data disk refuses the
   write (`507 storage-full`); `TOKEN_WRITES_PER_HOUR` uploads per address and hour (`429` with
   `Retry-After`). A file waits at most 30 days: swept at boot, every hour and on each list or
   upload.
6. **Reading back.** `GET /api/inbox/files/{id}` answers the device as a download:
   `application/octet-stream`, `nosniff`, a sandbox CSP, `Cross-Origin-Resource-Policy:
   same-origin`, no cache. The device sends `X-OpenGym-Account`; a file asked for an account the
   device has since left is `409`, so one account's run never lands in another's profile.
7. **Audit.** Making and ending the address are `auth.token.create` / `auth.token.revoke`. Each
   stored upload is a `token.write` line like any token write (the address's name, the kind and
   the size, never the token). Refused uploads are `inbox.refused` and failed tokens
   `auth.token.fail`, both throttled like other failures.
8. **No telemetry, no new dependency.** Nothing is sent anywhere; the server only receives.

## The device side

- A signed-in device looks a few seconds after start and whenever the app comes back to the
  screen, at most once every two minutes, and on **Check now**. Never in the demo and never for a
  guest (`lib/activity-inbox.js`, `lib/activity-inbox-run.js`, `lib/use-activity-inbox.js`).
- Each file is read on the device. A readable file is imported; once every import of the round is
  in the store, the device pushes and deletes the files only if the push reached the server
  (sync status `ok`, nothing owed). Otherwise every file stays for the next look.
- The same run sent twice (or already imported by hand) is caught by the importers' own dedupe
  and still deleted: nothing new, nothing lost.
- A file the device cannot read, or one with nothing in it to import, is **not** deleted. It is
  listed in the sheet as unreadable, the card says *Needs attention*, a toast says so once, and
  the person can **Discard** it after a question. The device does not download it again in that
  session.
- If the signed-in account changes mid-round, the round stops and nothing is saved or deleted.

## Data rules

- **Account deletion** removes `DATA_DIR/inbox/<id>/` with the rest of the account.
- **Reset everything** deletes the waiting files (`POST /api/inbox/clear`) so they cannot bring
  back runs the person just wiped; the address itself stays. A check already running when the
  profile is reset (its `resetAt` moves) stops and saves nothing it fetched.
- **Export**: waiting files are not part of a profile's JSON export; they are not profile data
  until a device has imported them, which is minutes on an open app. The server's `data/` backup
  holds them (`data/inbox/`), and `api/scripts/data-manifest.mjs` counts them with the rest
  (their `.tmp/` excluded).

## Not done here

- The activity objects and the importers' output are used as they are: no change to their shape
  (R12 laps and R13 gear map are separate work and simply flow through).
- No server-side parsing, no push notification on arrival, no per-file size setting.
- FitoTrack behaviour not verified against a running FitoTrack: the request body (raw GPX bytes)
  and its `Content-Type` were read from its source, not observed on the wire.
