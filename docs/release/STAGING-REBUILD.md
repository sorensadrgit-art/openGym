# Rebuild staging's sign-in project

The staging Supabase project was deleted on 2026-12-23, so nobody can sign in to staging. The web app, the API and the
MCP server there still answer. **Nothing on this page has been done. It starts only when the owner decides** to have a new
project and picks its organization ([OWNER_DECISIONS.md](OWNER_DECISIONS.md), step 4). It does not touch production.

What was checked beforehand: all eight database updates apply in order to an empty local PostgreSQL, and the commands
below exist in Supabase's tool, version 3.8.0. The function and sign-in steps can only be tested on the new project.

Payments stay off, as in production. That means no Stripe settings and no signing key.

## 1. Create the project (owner)

Use a **Free** organization, name the project `ironvane-staging`, and choose East US. Do not use the organization
`soren-mcp-gateway-nonprod`: despite its name it holds production, and it is on a paid plan. Keep the database password in a
password manager. The project's reference is the 20-letter code in its dashboard address.

## 2. Add the database and the functions (owner)

Run these in one terminal window. Put the new reference in the second command.

```sh
git clone --filter=blob:none --no-checkout https://github.com/sorensadrgit-art/openGym ~/iv-staging && cd ~/iv-staging && git sparse-checkout set supabase && git checkout 4649b8b8e066aa27a029ef5f4f798b7a5467fb22
export REF=your-new-project-ref
npx supabase@3.8.0 login
npx supabase@3.8.0 db push --dry-run --remote=$REF
```

The last command changes nothing. It must list **8** migrations. **If it lists fewer, stop:** the database is not empty, so it
may be the wrong project. `krpnvhygxvupniurqytj` is production and must never be the reference here. If it lists 8:

```sh
npx supabase@3.8.0 db push --remote=$REF
npx supabase@3.8.0 functions deploy delete-account export-account --no-verify-jwt --use-api --remote=$REF
npx supabase@3.8.0 secrets set APP_ORIGIN=https://ironvane-staging.sorensadr.workers.dev --remote=$REF
```

`--no-verify-jwt` is right for these two: each checks the caller itself ([supabase/README.md](../../supabase/README.md)).

## 3. Set up sign-in (owner)

In the new project's dashboard:

1. Authentication > URL Configuration: the Site URL is `https://ironvane-staging.sorensadr.workers.dev`.
2. JWT signing keys: the current key is **ES256** (also shown as ECC P-256). The API refuses HS256.
3. Authentication > OAuth Server: on, with the authorization path `/#/account`.
4. Authentication > OAuth Apps: add a **public** client with the redirect address
   `https://ironvane-staging.sorensadr.workers.dev/api/oidc/callback`. Note its client ID.

## 4. Point staging at it (owner)

| Where | Name | Value |
|---|---|---|
| Railway project `54b731ec-d1fc-45e4-bf53-27d17b5d8def`, service `ironvane-api` | `OIDC_ISSUER` | `https://<ref>.supabase.co/auth/v1` |
| | `OIDC_CLIENT_ID` | the new client ID |
| GitHub, repository variables | `STAGING_SUPABASE_URL` | `https://<ref>.supabase.co` |
| | `STAGING_SUPABASE_PUBLISHABLE_KEY` | the new `sb_publishable_…` key |
| | `STAGING_ENTITLEMENT_PUBLIC_JWK` | delete it: it belonged to the old project |

Deploy the Railway change. A web deploy stops before the build if the API's issuer and `STAGING_SUPABASE_URL` differ.

Then give the agent three values: the reference, the client ID and the publishable key. All three are public. **Never** send
the database password or anything that starts with `sb_secret_`.

## 5. Replace the old address (agent, draft pull request)

The old reference is written into two files that decide which project the checks may sign in to:

- `cloudflare/ironvane-preview/live-env.mjs` (`STAGING_REF`)
- `scripts/acceptance/staging-check.mjs` (`STAGING_AUTH`)

Change both together, with the setup steps in [RELEASE-CHECKS.md](RELEASE-CHECKS.md) and
[STAGING-VARIABLES.md](STAGING-VARIABLES.md). Dated evidence pages keep the old one. To find every place:

```sh
git grep -n bdcxmnjcohvufgzweuzt
```

Then compare the new project from outside: `https://<ref>.supabase.co/auth/v1/.well-known/openid-configuration` names the
same issuer, and the address beside it that ends in `jwks.json` lists an ES256 key.

## 6. Test users, access and the deploy

Go on with [RELEASE-CHECKS.md, "Set up staging access, once"](RELEASE-CHECKS.md#set-up-staging-access-once). A free project
can be paused after about a week of little use, so do steps 1 to 6 within a few days.
