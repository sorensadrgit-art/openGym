# HTTP API

The complete openGym HTTP API (every route of `api/server.js`, with auth,
request/response schemas and the env-dependent behavior) is documented as a
hand-written OpenAPI 3.1 spec:

- **Spec (source of truth):** [`api/openapi.yaml`](../api/openapi.yaml)
- **Browsable (Swagger UI):** https://opengym.ch/api.html

Lint it after changing routes:

```sh
npx --yes @redocly/cli lint api/openapi.yaml
```

## Conditional profile sync

`GET /api/data` returns `{state, rev}` for the signed-in profile. Before the
first save, it returns `{state: null, rev: 0}`. `GET /api/data/rev` returns
`{rev, wid}` without fetching the full document; `wid` is absent before the
first save.

For a conditional `PUT /api/data`, send the last-read revision as `baseRev`
and, if present, `state._wid` as `baseWid` alongside the new `state`. These
are JSON body fields, not `If-Match` headers. A stale revision or a mismatched
write ID returns `409 {error: "conflict", rev, state}` without saving anything.
The returned revision and state belong to the caller. Merge the returned
snapshot with the local edits and retry with the returned revision and write
ID. The server does not merge the two edits for you. An omitted or `null`
`baseRev` still requests an unconditional replacement for legacy clients.

When two valid writes to the same profile quote the same current revision and
write ID on a single API server, only the first write it accepts is saved. The
other returns `409` with the saved snapshot. Re-sending the successful request
unchanged still quotes an old revision and write ID, so it also returns `409`
without another save. A write ID copied from a different profile does not
match the caller's document, even if both numeric revisions are equal.

The server does not persist `state.active`, so an in-progress workout does
not move to another device through sync. Completed workouts still sync in
`state.workouts`. Both reads and writes require a signed-in profile. Without
a session, these routes return `401 {error: "not signed in"}` without state
or revision information.

## Connector consent and device linking

Connector OAuth requires MCP and API tokens to be enabled. With `MCP=off`,
`POST /api/oauth/approve` and `POST /api/oauth/deny` are absent and return
`404 {error: "not found"}`, even with a valid session. This is different from
an expired consent request on an enabled connector. Turning off MCP does not
turn off the signed-in API token list if API tokens are enabled.

`POST /api/device-link/verify` is independent of MCP. It still requires the
link code and passkey ceremony, and rejects a disallowed origin with
`403 {error: "cross-origin request refused", code: "origin-mismatch", expected: <configured origin>}`.
An origin refusal does not consume the link or challenge. Under the default
sign-in policy, the same valid ceremony can complete from the allowed origin
with MCP off.