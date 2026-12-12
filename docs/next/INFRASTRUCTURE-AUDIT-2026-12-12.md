# Infrastructure audit, 2026-12-12

A read-only audit of every IronVane-related service the owner can reach. Nothing was created,
changed, deleted or redeployed: every call issued was a read, and no DNS record, secret, database,
storage bucket, scheduled job, environment variable, deployment or user data was touched.

## 1. What was reachable

| Provider | Access used | Result |
|---|---|---|
| Cloudflare | the connected App (read-only `GET` calls and the Worker diagram) | full inventory below |
| GitHub Actions | the authenticated `gh` CLI | workflows and recent runs below |
| Railway | none | no official plugin in the marketplace, no connected App |
| Render | none | no official plugin, no connected App |
| Supabase | none | no official plugin, no connected App |
| Vercel | plugin installed and ready, but no account connected and the `vercel` CLI is not installed on this host | nothing readable |

## 2. Cloudflare

The connected Cloudflare account was inspected; account identifiers and login identity are omitted from this public audit.

### Workers

| Worker | Deployment | Entry points | Bindings |
|---|---|---|---|
| `ironvane-preview` | version `20f08d6f`, deployment created 2026-12-11T14:42:18Z, 100% of traffic | custom domain `ironvane.sorensadr.com` (on), `ironvane-preview.sorensadr.workers.dev` (on), version preview URL | `ASSETS` only |
| Other unrelated Workers | not inspected | not inspected | not inspected |

`ironvane-preview` has logs enabled, traces off, no schedules, no queues, no D1, no KV, no durable
objects and no service bindings. Its only binding is static assets, so any API call it serves is
proxied from inside the Worker rather than bound to a Cloudflare resource.

### Pages

| Project | Created | Deployments | Custom domains |
|---|---|---|---|
| `ironvane-preview` | 2026-12-09T18:02:36Z | **none** (`latest_deployment` and `canonical_deployment` are null, and the deployment list is empty) | none |
| Unrelated Pages projects | not inspected | not inspected | not inspected |

### Storage and data

| Product | State |
|---|---|
| R2 | not enabled on the account (HTTP 403: "Please enable R2 through the Cloudflare Dashboard") |
| D1 | no databases |
| Workers KV | no namespaces |
| Queues | none |

### DNS

Zone `sorensadr.com` (4 records):

| Name | Type | Target | Proxied |
|---|---|---|---|
| `ironvane.sorensadr.com` | AAAA | `100::` (Worker custom-domain record, read-only, created 2026-12-11T14:42:44Z) | yes |
| Other unrelated records | — | omitted | — |

The other inspected zone contained no IronVane records; unrelated personal infrastructure is omitted.

No record in either zone points at Railway, Render, Vercel or Supabase.

### Resource consumption

Workers requests per day, account-wide (both Workers), read from the analytics API:

| Date | Requests |
|---|---|
| 2026-12-01 | 561 |
| 2026-12-02 | 353 |
| 2026-12-03 | 76 |
| 2026-12-04 | 650 |
| 2026-12-05 | 632 |
| 2026-12-06 | 422 |
| 2026-12-07 | 73 |
| 2026-12-08 | 117 |
| 2026-12-10 | 162 |
| 2026-12-11 | 505 |

That is roughly 3.5 thousand requests over eleven days, far inside any free allowance. No dollar
cost is reported here: the API exposes counts, not charges.

## 3. GitHub Actions

| Workflow | State | Recent runs (last 40 runs on the repository) |
|---|---|---|
| Tests | active | 21 runs: 13 success, 1 failure, 7 other (in progress or skipped) |
| Windows web acceptance | active | 11 runs: 9 success, 2 other |
| Deploy demo to GitHub Pages | active | 2 runs, both skipped |
| Publish Docker images | active | 2 runs, both skipped |
| Mirror to GitLab | active | 4 runs, all skipped |
| Release check, Weekly audit | active | no runs in the window |
| CLA, CLA (issue) | disabled manually | none |
| Copilot, OpenAI Codex, Copilot cloud agent | active | agent workflows, not deploys |

The three deploy workflows do not run on a merge, so merging to `main` publishes nothing.

## 4. What the repository says the hosted stack is

These are the intended services, read from the repository. None of them could be verified live.

| Service | Responsibility | Evidence |
|---|---|---|
| Render `ironvane-api` | the app's own server: API, sync, Coach, storage on a 1 GB disk `ironvane-data`, health `/api/health`, OIDC-only sign-in, deploys only when checks pass | `render.yaml` |
| Render `ironvane-mcp` | the remote MCP server, port 3100, health `/mcp/health` | `render.yaml` |
| Vercel (frontend) | the web app, with rewrites sending `/api/*` to `ironvane-api.onrender.com`, `/mcp` to `ironvane-mcp.onrender.com`, and the OAuth discovery paths to the API | `frontend/vercel.json` |
| Supabase | the OIDC issuer for hosted sign-in (`OIDC_ISSUER` is `https://<project-ref>.supabase.co/auth/v1`), plus Edge Functions for Stripe checkout, portal, webhook, entitlement token, account deletion and account export | `render.yaml`, `supabase/functions/` |
| Cloudflare `ironvane-preview` | the observed Worker serving `ironvane.sorensadr.com` | live Worker inventory only; matching preview deployment configuration unavailable in this checkout |

The repository's `cloudflare/wrangler.jsonc` names the separate upstream `opengym` failover Worker, with the `opengym.ch` health-check schedule. `cloudflare/build.sh` builds its fallback assets. These are not the IronVane preview configuration and must not be used to deploy it. The missing preview config is a release blocker recorded in `docs/next/FINALIZATION-LEDGER.md` §5; the live preview deployment's source and exact deployment command remain unverified.

The Supabase project reference is deliberately not in the repository; it is typed into Render when
the blueprint is created.

## 5. Duplication and consolidation candidates

None of these is a recommendation to act now. Each needs the owner's approval, and several need
access that does not exist yet.

1. **The empty Pages project `ironvane-preview`** duplicates the name of the live Worker and has
   never had a deployment. It serves nothing. It is the clearest candidate for removal, and the
   removal is a change, so it is proposed rather than done.
2. **Two deployment paths.** The Cloudflare preview Worker (`ironvane.sorensadr.com`) and the
   hosted path (Vercel plus Render plus Supabase) both serve the app. The Worker is a preview
   surface; the hosted path is the product. Consolidating them would mean choosing one, which is a
   product decision, not an infrastructure cleanup.
3. **Railway is unverified.** No Railway configuration exists in the repository, no Railway record
   exists in either zone, and there is no plugin or App to read it. If the services the earlier
   notes mention (`ironvane-web`, `ironvane-api`, `ironvane-mcp`) exist there, they duplicate
   Render's `ironvane-api` and `ironvane-mcp` exactly. This must be confirmed by a read-only
   listing before anything is consolidated or removed.
4. **Supabase is load-bearing.** It issues the hosted sign-in and runs the billing functions. It
   cannot be consolidated without an alternative issuer and an alternative for those functions.

## 6. Exact missing access

| Provider | What is needed | Why |
|---|---|---|
| Railway | read-only listing of projects, services, environments and deployments | no plugin in the marketplace and no connected App |
| Render | read-only listing of services, deploy history and environment variable names (never values) for `ironvane-api` and `ironvane-mcp` | no plugin, no connected App |
| Supabase | read-only project access (project reference, Edge Function list, migration state) | no plugin, no connected App; the project reference is not in the repository |
| Vercel | an account connection for the installed plugin, or the `vercel` CLI on this host with a login | the plugin is installed and ready but has no connected account |

No credential may be pasted in chat. Each of these is set up from the plugin marketplace or the
provider's own login, never by sending a token.

## 7. What was not audited

- Live state of Railway, Render, Supabase and Vercel (no access, above).
- Cloudflare R2 (not enabled) and unrelated Pages projects and Workers.
- Costs in currency: only request counts were readable.
- Whether the preview Worker's build corresponds to any commit in this repository; the deployed
  version is `20f08d6f`, created 2026-12-11T14:42:18Z, and is not attributable to a commit from
  here.
