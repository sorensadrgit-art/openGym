# Infrastructure access matrix

What this agent can reach today, what it cannot, and the smallest permission that would close each
gap. Written 2026-12-11 while preparing the release manifest and hosted acceptance.

No credential value appears in this document, and none should ever be pasted into chat: access is
granted through the plugin marketplace, an MCP server, or a private terminal field.

## 1. What is reachable now

| Surface | Access | Evidence |
|---|---|---|
| GitHub repository, pull requests, issues (disabled), Actions runs and logs | Full, read and write on branches; merge only when the owner authorises | `gh` authenticated for `sorensadrgit-art/openGym` |
| CI/CD (GitHub Actions) | Full read: workflows, runs, job logs, check runs | `.github/workflows/*.yml`, `gh run view`, `gh api .../check-runs` |
| The deployed preview, as a public visitor | Read-only over HTTPS | `https://ironvane-preview.sorensadr.workers.dev/` answers; `/api/health` returns `{"ok":true,"writable":true}` |
| The repository's own configuration for deployment | Read-only | `cloudflare/wrangler.jsonc` (the `opengym` failover Worker for opengym.ch, deployed by Workers Builds) |

## 2. What is not reachable, and what would close it

| Surface | Current state | Smallest permission needed | Why it is needed |
|---|---|---|---|
| Cloudflare account (`ironvane-preview` Worker) | The Cloudflare plugin is installed and enabled, but its account connection needs reconnecting | Reconnect the plugin's account connection (offered as a card; no token in chat) | List the Worker's deployments and versions, so the release manifest can record the exact deployed revision, deployment IDs, health and rollback target |
| Railway (`ironvane-web`, `ironvane-api`, `ironvane-mcp`) | No official plugin in the marketplace; no MCP server configured | Read-only deployment listing, through an MCP server the owner approves, or a private-field token in a terminal card | Identify the exact deployed Git revision and deployment ID per service |
| Render (`ironvane-api` PR #201 `a71f7318f`, `ironvane-mcp` PR #203 `9224fd0db`) | No official plugin; no MCP server | Read-only deployment listing, as above | Same: exact deployed revision, deployment ID, health, rollback target |
| Supabase (the Cloud edition's identity and data store) | No official plugin; the repository references a project, and CI reports a Supabase Preview check | Read-only project listing (no data access, no secrets) | Record which project the Cloud edition depends on, and confirm the preview branch wiring |
| Hosted acceptance environment | None | A staging URL plus a way to create disposable accounts, or approval to stand up an isolated local stack | Phase 6: signup, email and OIDC sign-in, guest adoption, persistence, multi-device sync, offline edits, conflicts, exclusion across surfaces, backup and restore, MCP read and write |

## 3. What must not be touched

- Production DNS.
- Stored user data, including the Supabase projects and any persistent volumes.
- Working deployments and their rollback capability.
- Branch protection on `main`; no force-push on shared branches.

## 4. What the release manifest still needs

| Field | Source | State |
|---|---|---|
| Git SHA of the deployed preview | Cloudflare deployments list | Blocked on the reconnect above |
| Deployment IDs and rollback targets | Cloudflare, Railway, Render | Blocked |
| Build configuration per service | Repository (`cloudflare/`, `Dockerfile`s, compose files) plus each platform's settings | Partly readable; platform settings blocked |
| API version | `api/package.json` | `gym-api` 1.4.5 |
| MCP version | `mcp/package.json` | `opengym-mcp` 0.4.0 |
| Frontend version | `frontend/package.json` | `opengym-frontend` 1.4.5 |
| Health status per service | Each platform's health endpoint or the public preview's `/api/health` | Preview only: `{"ok":true,"writable":true}` |

## 5. Known drift to record in the manifest

The deployed `ironvane-preview` build predates 2026-12-09: its served bundle carries none of the
markers merged since (`data-log-decisions`, "Review the import", "Log all workouts",
"Left out of statistics"). Until it is redeployed from a known SHA, "deployed" must not be read as
"current".