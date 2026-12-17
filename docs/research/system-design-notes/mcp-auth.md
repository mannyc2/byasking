# Remote MCP servers + authorization — research notes (as of 2026-11-30)

Legend: **[read]** = stated in the cited source. **[inferred]** = my conclusion or general knowledge, not read on a page this session.

## 0. Headline: the current spec is 2026-07-28, and it is stateless

- Current revision **2026-07-28**: RC locked 2026-05-21, final published 2026-07-28; it has breaking changes. [read] https://blog.modelcontextprotocol.io/posts/2026-07-28-release-candidate/
- Its main changes [read] https://modelcontextprotocol.io/specification/2026-07-28/changelog.md:
  - **Protocol-level sessions and the `Mcp-Session-Id` header are removed** (SEP-2567). List results "no longer vary per-connection". Cross-call state goes in **explicit server-minted handles passed as tool arguments**.
  - **The `initialize`/`initialized` handshake is removed** (SEP-2575). Every request carries `_meta` with `io.modelcontextprotocol/protocolVersion` and `clientCapabilities`, and SHOULD carry `clientInfo`. Results SHOULD carry `serverInfo`. A version mismatch returns `UnsupportedProtocolVersionError` (-32022).
  - **`server/discover` is a new RPC that servers MUST implement**. It returns versions, capabilities and identity.
  - **The HTTP GET stream and `resources/subscribe` are replaced by `subscriptions/listen`**: one long-lived POST whose response is an SSE stream, with opt-in notification types.
  - **SSE resumability is removed** (`Last-Event-ID` and event IDs). If a stream breaks, the client re-issues the request with a new id.
  - **Server→client requests are replaced by Multi Round-Trip Requests (MRTR)**. The server returns `resultType:"input_required"` with `inputRequests` and an opaque `requestState`. The client retries with `inputResponses`. Every result now has `resultType`.
  - `ping` and `logging/setLevel` are removed. Tasks move out of core into the extension `io.modelcontextprotocol/tasks`. An `extensions` capability map is added.
  - **Required headers `Mcp-Method` and `Mcp-Name`** (SEP-2243). `x-mcp-header` can mirror tool params into `Mcp-Param-*`.
  - **`ttlMs` and `cacheScope` are required** on list and read results. `tools/list` SHOULD come back in a deterministic order (helps prompt caching).
  - Auth changes: AS SHOULD send RFC 9207 `iss`, and clients MUST validate it. DCR clients send `application_type`. Client credentials are bound to the issuer. **DCR is deprecated in favour of CIMD** (PR #2858).
  - Deprecated: Roots, Sampling, Logging (SEP-2577). The removal window is at least 12 months.
- Cloudflare (2026-08-06): "servers can now run in just a Worker". `McpAgent` (built on Durable Objects) is no longer needed for the protocol, and `createMcpHandler` replaces it. Durable Objects are now only for *application* state. Cloudflare says DCR is "slated for removal after summer 2027". [read] https://blog.cloudflare.com/mcp-v2/
- Anthropic: "Support is rolling out across Claude products soon". No dates per product. [read] https://claude.com/ja/blog/bringing-mcp-2026-07-28-to-claude → **Assume Claude, ChatGPT and Cursor still speak 2025-06-18/2025-11-25 for some time, so serve both eras.** [inferred]

### Version history (short)
- 2025-06-18 [read] https://modelcontextprotocol.io/specification/2025-06-18/changelog: JSON-RPC batching removed. Structured tool output (`outputSchema`/`structuredContent`) added. MCP servers classified as OAuth Resource Servers with PRM. **RFC 8707 resource indicators required of clients.** Elicitation, resource links and the `MCP-Protocol-Version` header added. `title` fields added.
- 2025-11-25 [read] https://modelcontextprotocol.io/specification/2025-11-25/changelog: OIDC discovery. Icons. **Incremental scope consent via `WWW-Authenticate`** (SEP-835). Tool-name guidance. URL-mode elicitation. **CIMD as the recommended registration** (SEP-991). Experimental tasks. SSE polling (the server may disconnect, the client reconnects with `Last-Event-ID`). PRM `WWW-Authenticate` made optional, with a `.well-known` fallback.

## 1. Streamable HTTP transport

### 2025-11-25 shape (what most clients speak today) [read] https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
- One MCP endpoint that supports POST and GET. Each client JSON-RPC message is its own POST. `Accept` must list both `application/json` and `text/event-stream`.
- A request gets back either `application/json` or `text/event-stream`. Notifications and responses get 202 with no body.
- SSE: the server SHOULD first send an event that has an id and empty data, so the client can reconnect. The server may close the connection at any time after sending an id (polling), with a `retry` field. A disconnect ≠ cancellation; the client sends `CancelledNotification`.
- GET opens a server→client stream, or the server answers 405. Each message goes on exactly one stream (no broadcast).
- Resumability: event IDs are unique per session and encode the stream. The client resumes with GET + `Last-Event-ID`. The server MUST NOT replay messages from other streams.
- Sessions: the server MAY return `MCP-Session-Id` (visible ASCII, cryptographically random) on the InitializeResult. The client then MUST send it on every request. Servers that require it return 400 when it's missing. A terminated session gets **404 → the client must re-initialize**. The client SHOULD send DELETE to end a session; the server may answer 405.
- `MCP-Protocol-Version` is required on every request after init. If it's missing, the server assumes `2025-03-26`. An unsupported version gets 400.
- **The server MUST validate `Origin`**: an invalid Origin gets 403 (DNS rebinding). Bind local servers to 127.0.0.1. Authenticate all connections.

### 2026-07-28 shape [read] https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http.md
- The endpoint is **POST only**. Clients MUST NOT POST JSON-RPC *responses*. An SSE stream is scoped to one request and carries only notifications about that request (progress, message), then the response. The server MUST NOT send requests on it.
- **Closing the SSE response stream = cancellation.** The server SHOULD send `X-Accel-Buffering: no` and keep-alive comment lines on long streams.
- Headers: `MCP-Protocol-Version` (MUST match the `_meta` version), `Mcp-Method` (every request), `Mcp-Name` (`tools/call`, `resources/read`, `prompts/get`). A value that isn't header-safe is sent as `=?base64?…?=`. **Servers MUST reject a header/body mismatch** with 400 and `HeaderMismatch` -32020. This stops a gateway routing on the header while the server executes the body.
- An unknown method gets 404 with -32601. Version detection: a modern 400 carries a recognised JSON-RPC error; otherwise the client falls back to legacy `initialize`.
- A modern-only server receiving legacy traffic: GET/DELETE → 405; **ignore `Mcp-Session-Id` (don't mint or echo it)**; ignore `Last-Event-ID`.
- State handles replace sessions. "a handle is a name, not a capability": validate authorization on every call, keep handles opaque, state their lifetime in the tool description, and return a tool error for an expired handle. [read] https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md
- Security BP "State Handle Hijacking": servers **MUST NOT treat possession of a handle as authentication**, and SHOULD key state as `<user_id>:<handle>`, taking user_id from the verified token. [read] https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices.md
- MRTR `requestState` is **attacker-controlled**. If it affects authz or logic, it MUST be integrity-protected (HMAC/AEAD), and SHOULD include the principal, a short TTL and a digest of the request. One-time use must be enforced server-side. [read] https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr.md

## 2. Authorization spec (2026-07-28; mostly the same as 2025-11-25)
Source unless noted: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization.md [read]
- Optional overall. Over HTTP, SHOULD conform. **The MCP server is an OAuth 2.1 resource server.** The AS may be co-hosted or separate.
- **The MCP server MUST implement RFC 9728 PRM.** Its `authorization_servers` has at least one entry. Discovery [read] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/authorization-server-discovery.md: either `WWW-Authenticate: Bearer resource_metadata="…"` on a 401, or a well-known URI. Clients try `/.well-known/oauth-protected-resource/<mcp-path>` first, then the root.
- AS metadata: RFC 8414 or OIDC Discovery. For an issuer with a path, clients try `/.well-known/oauth-authorization-server/<path>`, then `/.well-known/openid-configuration/<path>`, then `<path>/.well-known/openid-configuration`. **`issuer` must equal the issuer used to build the URL**, or the metadata is rejected.
- **PKCE S256 is mandatory.** If `code_challenge_methods_supported` is missing, the client MUST refuse to proceed (OIDC providers must include it). [read] …/authorization/security-considerations.md
- **RFC 8707 `resource`** goes in both the authorization and token requests, set to the server's canonical URI (e.g. `https://mcp.example.com/mcp`, no trailing slash, no fragment). Clients send it even if the AS ignores it.
- Token use: `Authorization: Bearer` on **every** request, **never in the query string**. **Servers MUST validate the audience** (the token was issued for them). An invalid or expired token gets 401. **"MCP servers MUST NOT accept or transit any other tokens."** If the server calls upstream APIs, it uses a *separate* upstream token. **Token passthrough is forbidden.**
- Scopes: the server SHOULD put `scope=` in the 401 challenge. The client uses the challenge scope, otherwise all of `scopes_supported`. **`scopes_supported` should be the minimal set for basic functionality**, with more requested by step-up.
- **Step-up**: answer 403 with `WWW-Authenticate: Bearer error="insufficient_scope", scope="…", resource_metadata="…"`. Name all scopes the operation needs in one challenge. **The client unions** the old and new scopes and re-authorizes, with retry limits. The server must honour scope hierarchies.
- Errors: 401 = auth required or token invalid; 403 = insufficient scope or permission; 400 = malformed.
- Refresh tokens: clients MAY add `offline_access` when the AS lists it. **The RS SHOULD NOT put `offline_access` in its challenge or PRM.** AS MUST rotate refresh tokens for public clients. Access tokens should be short-lived. [read] security-considerations.md
- `iss` (RFC 9207): the AS SHOULD send it and set `authorization_response_iss_parameter_supported: true`. A future revision may make it a MUST. Clients compare it exactly to the recorded issuer.
- Redirect URIs: localhost or HTTPS, matched exactly. The AS must avoid open redirects.

### Client registration [read] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration.md
- Client priority: pre-registered → **CIMD if the AS advertises `client_id_metadata_document_supported: true`** → DCR if there's a `registration_endpoint` → ask the user.
- **CIMD**: `client_id` is an HTTPS URL with a path. The document holds at least `client_id`, `client_name` and `redirect_uris`, and `client_id` must equal the URL. The AS fetches it, validates it, caches it per HTTP cache headers, and validates redirect URIs against it. **The AS takes on SSRF risk**: block private ranges, use an egress proxy. **CIMD can't stop localhost-redirect impersonation**, so the AS SHOULD warn for loopback-only clients and MUST show the redirect hostname. Domain trust policies (allowlist, reputation) are allowed. CIMD ids work across ASes. [read] …/security-considerations.md, security BP
- **DCR (RFC 7591) is deprecated as of 2026-07-28** and kept at least 12 months for backward compatibility. Clients MUST send `application_type` (`native` for localhost/CLI, `web` otherwise).
- **Confused deputy**: MCP *proxy* servers that use a static upstream client ID MUST get per-client consent *before* forwarding to the upstream AS. That means a client_id approval registry per user, a consent UI that shows client name, scopes and redirect_uri, CSRF protection, `frame-ancestors`/XFO DENY, `__Host-` cookies (Secure, HttpOnly, SameSite=Lax), state set *after* consent, single-use, ~10 min TTL. [read] security BP. The tutor isn't a proxy, but the same consent hygiene applies to its own `/authorize`. [inferred]
- Other security BP items [read]: client-side SSRF in discovery (HTTPS only, block RFC 1918/link-local/loopback, validate redirects, beware DNS TOCTOU). Validate authorization-URL schemes (no `javascript:`). Mix-up attacks (mitigated by `iss`). Scope-minimization anti-patterns: omnibus `*`/`all` scopes, putting every scope in `scopes_supported`, returning the whole catalogue in every challenge.

## 3. How real clients connect

### Claude (claude.ai web/Desktop/mobile/Cowork + Claude Code share one auth stack) [read] https://claude.com/docs/connectors/building/authentication.md
- Auth types: `oauth_dcr`, `oauth_cimd` (both default), `oauth_anthropic_creds` (you give Anthropic a confidential client), `custom_connection`, **`static_headers` (beta, an org-Owner API key sent on every call, org-wide; don't use it to identify a user)**, and `none`.
- Stricter than the spec:
  - **Only a 401 starts sign-in.** A `WWW-Authenticate` on a 200 is ignored.
  - **Only the first `authorization_servers` entry is used.**
  - **CIMD is used only if the AS advertises both `client_id_metadata_document_supported: true` AND `"none"` in `token_endpoint_auth_methods_supported`**. Otherwise Claude falls back to DCR.
  - Discovery, registration and token endpoints get 10 s, refresh gets 30 s.
  - No `client_credentials` grant.
  - **PRM `resource` must equal the URL the user typed exactly.**
- PKCE S256 on every request. Scopes come from the 401 `scope` param, else PRM `scopes_supported`. Claude appends `offline_access` if the AS lists it.
- Redirects: hosted apps use `https://claude.ai/api/mcp/auth_callback`. **Claude Code uses a loopback on an ephemeral port.** Its CIMD (https://claude.ai/oauth/claude-code-client-metadata) declares `http://localhost/callback` and `http://127.0.0.1/callback`, so **match both ignoring the port**.
- Refresh: reactive on 401, and proactive up to 5 min before expiry. Return `invalid_grant` for a dead refresh token. **Rotate refresh tokens for public clients** and return the new one in the same response. `/token` must accept form-urlencoded; `/register` takes JSON.
- High-traffic servers should prefer CIMD over DCR, because DCR registers a new client on every fresh connection. Egress range is `160.79.104.0/21`. Discovery metadata is cached about 5 min globally per URL. [read] https://claude.com/docs/connectors/building/lazy-authentication.md
- **Lazy (mixed) auth**: public tools work unauthenticated. For a protected `tools/call`, return an HTTP 401 *before the SDK runs* (the gate parses the JSON-RPC body). **A 200 with `isError` does not start sign-in.** A 403 with `insufficient_scope` triggers step-up. The consent screen should name the **host of the client_id URL**, not the self-asserted `client_name`. [read] lazy-authentication.md
- Directory review: **every tool needs a `title` and `readOnlyHint:true` or `destructiveHint:true`**; these drive auto-permissions (read-only runs without confirmation, destructive always prompts). Read and write tools must be separate (no catch-all `method` param). Names ≤64 chars. No prompt-injection text in descriptions. Responses reasonably sized, actionable errors. [read] https://claude.com/docs/connectors/building/review-criteria.md

### Claude Code [read] https://code.claude.com/docs/en/mcp.md
- `claude mcp add --transport http <name> <url>`. `--header "Authorization: Bearer …"` (`-H`). Scopes are local/project (`.mcp.json`)/user.
- `.mcp.json` supports `${VAR}` and `${VAR:-default}` in url and headers. Known credential vars read as empty for remote servers.
- OAuth: `/mcp` or `claude mcp login <name>` (`--no-browser` for the paste-URL flow). Tokens are stored and auto-refreshed. A server is flagged as needing auth on 401/403.
- Pre-registered clients: `--client-id`, `--client-secret`, `--callback-port`. JSON `oauth` accepts `authServerMetadataUrl` and `scopes`.
- `headersHelper` runs a script that prints header JSON. It re-runs on 401/403. A helper that returns `Authorization` disables OAuth.
- Output warning at 10k tokens, default cap **25k tokens** (`MAX_MCP_OUTPUT_TOKENS`). Text results over 50k chars are saved to a file. HTTP idle timeout 5 min. Calls longer than 2 min move to the background. `list_changed` is honoured.
- claude.ai connectors appear in Claude Code automatically when you're logged in with claude.ai.

### ChatGPT (apps/plugins) [read] https://developers.openai.com/plugins/build/auth.md
- OAuth 2.1 + PKCE; **S256 must be advertised**. PRM goes at the well-known URL or in `WWW-Authenticate`. **CIMD is preferred**; DCR is supported (it registers once per connection).
- Redirect is `https://chatgpt.com/connector_platform_oauth_redirect` for ASes that support RFC 9207 `iss`; others get a per-callback URI.
- Per-tool **`securitySchemes`** (`noauth` / `oauth2` + scopes). Auth can be triggered from a tool result through `_meta["mcp/www_authenticate"]`.
- **No static API keys, no M2M grants.** Validate sig, iss, exp, aud/resource and scopes on every request.

### Cursor [read] https://cursor.com/docs/mcp.md
- `mcp.json` takes `url` + `headers`, with `${env:NAME}` interpolation. Static OAuth client via an `auth` block (`CLIENT_ID`, `CLIENT_SECRET`, `scopes`).
- Redirects: `https://www.cursor.com/agents/mcp/oauth/callback` (web/cloud) and `http://localhost:8787/callback` (desktop).
- **DCR only** (public client). The page doesn't mention CIMD. PKCE and RFC 9728 are supported.
- Supports tools, prompts, resources, roots, elicitation and Apps.

## 4. PATs vs OAuth; token hygiene
- OAuth is the *only* option for ChatGPT, and the per-user option for claude.ai (static headers there are org-level beta). PATs/headers work for Claude Code (`--header`/`headersHelper`/env vars), Cursor (`headers`) and scripts/CI. [read, sources above]
- Tradeoffs [inferred]: a PAT is simple, works headless and has no browser dance, but it's long-lived, users paste it into dotfiles, and it leaks. OAuth gives consent, a short-lived audience-bound access token, rotating refresh, a per-client identity (you can show "Claude Code via CIMD" in a sessions list) and per-client revocation.
- GitHub format [read] https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/: type prefixes `ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_`. `_` isn't base64 and double-click selects the whole token. The last 6 chars are a **CRC32 checksum in base62**, so scanners verify offline with ~zero false positives. Prefixes alone brought false positives to ~0.5%. Entropy is 178 bits.
- Storage [inferred, standard practice; workers-oauth-provider does the same]: store only **SHA-256(token)**. A fast hash is fine for ≥128-bit random secrets; no bcrypt needed. Keep a non-secret `id`, prefix and last 4 for display. Encrypt any props at rest. Workers OAuth Provider: "Tokens, codes and secrets are stored only as hashes; `props` are encrypted with a key only the token holder can unwrap." [read] https://raw.githubusercontent.com/cloudflare/workers-oauth-provider/main/README.md
- Rotation [read, MCP security-considerations]: public clients MUST rotate refresh tokens. [inferred, OAuth 2.1/RFC 9700]: detect reuse of a rotated refresh token and revoke the whole grant family. Serve RFC 7009 revocation. Expire access tokens in ≤1 h. Register the prefix with GitHub's secret scanning partner program and auto-revoke on a report.

## 5. Implementation options
- **Cloudflare `@cloudflare/workers-oauth-provider` 1.x** (2026-10-01) [read] https://developers.cloudflare.com/changelog/post/2026-10-01-workers-oauth-provider-1x/:
  - Split `OAuthAuthorizationServer` / `OAuthResourceServer`. RS Workers validate tokens over a **Service Binding**, so validation stays off the public internet. One AS can serve many MCP servers.
  - Implements the 2026-07-28 auth spec: **CIMD (`clientIdMetadataDocumentEnabled`)**, `iss`, DCR for legacy clients, `insufficientScope()` step-up, confused-deputy-safe consent and upstream helpers (`beginUpstream`/`finishUpstream`), sliding `refreshTokenIdleTTL`. Needs KV `OAUTH_KV`. CIMD needs the `global_fetch_strictly_public` compat flag (SSRF guard).
  - `requiredScopes` are advertised but **not enforced**: check `ctx.auth.scope` yourself. Props reach tools via `getMcpAuthContext()`. You can register tools conditionally per user. [read] https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/
  - Note: WorkOS's comparison blog says Cloudflare has "No CIMD". **That is outdated** against Cloudflare's own 1.x changelog, and it's a vendor blog. [read both, judged]
- **Being your own AS** (workers-oauth-provider): you control consent UX, token format and revocation, and the "connected agents" UI in the web app. Cost: you own the security surface (CIMD SSRF, consent CSRF, rotation). [inferred]
- **Delegating to an IdP** (it must support PKCE S256, RFC 8707 `resource`→`aud`, CIMD and/or DCR, `iss`, and `"none"` token auth for Claude's CIMD path) [read where cited]:
  - **WorkOS AuthKit**: CIMD (off by default; toggle it) and DCR. `resource` becomes the JWT `aud`. JWKS verification. "Standalone Connect" lets your own login handle auth while AuthKit does consent and tokens (requires CIMD). https://workos.com/docs/authkit/mcp.md
  - **Auth0**: CIMD (GA May 2026, per the WorkOS blog) and DCR. Needs the **"Resource Parameter Compatibility Profile"** so that `resource` sets the audience (and "Include Issuer in Authorization Responses"). https://auth0.com/ai/docs/mcp/guides/resource-param-compatibility-profile.md
  - **Stytch**: DCR, partial CIMD (WorkOS blog, unverified). **Clerk / Descope**: not verified this session.
- **Effect** [read] https://effect.website/docs/v4/api/effect/unstable/ai/McpServer:
  - v4 `McpServer` has `layerHttp` (sessionful, one long-lived server) and **`layerHttpRequestScoped` (stateless, one server per POST; for serverless)**. Protocol adapters `v2026_07_28`, `v2025_11_25`, `v2024_11_05`.
  - `toolkit`, `resource`, `prompt`, **`skill` (SEP-2640)**, `elicit`, `middleware` (sees headers, can provide a CurrentUser service), `visibility` (hide tools per request), `CacheHints`.
  - Auth is "the surrounding router's job". Reverse requests like `elicit` aren't available under the request-scoped layer for legacy clients.
- **Official TS SDK v2**: `createMcpHandler` serves both eras on one endpoint (`legacy:'stateless'` by default). `createRequestStateCodec` makes signed MRTR state; `inputRequired`/`elicitUrl` helpers. [read] https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28

## 6. Tools, annotations, output, resources, prompts, skills, elicitation
- Annotations [read] https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/: `readOnlyHint` (default false), `destructiveHint` (default **true**), `idempotentHint` (default false), `openWorldHint` (default **true**); pessimistic defaults. They're **hints, untrusted** unless the server is trusted. Clients may auto-approve read-only tools and confirm destructive ones. Claude's directory *requires* them (§3).
- `tools/list` MAY vary by the request's authorization (e.g. scopes) but not per connection. [read] tools.md
- Output: `outputSchema` (JSON Schema 2020-12; any root type as of 2026-07-28). If it's declared, **the server MUST conform**. `structuredContent` is any JSON, and SHOULD also be mirrored as serialized JSON in a text block. Input-validation failures are **tool execution errors (`isError:true`)** so the model can self-correct; protocol errors are for unknown tools or malformed calls. [read] tools.md, 2025-11-25 changelog
- **Skills extension `io.modelcontextprotocol/skills`** (SEP-2640, Final) [read] https://modelcontextprotocol.io/extensions/skills/overview.md:
  - `skills/list` and `skills/get` return frontmatter plus a manifest of SHA-256 digests. Files go through `resources/read` at `skill://<name>/SKILL.md`.
  - Hosts verify digests and bind approval to the manifest. ≤512 files and 16 MiB per skill.
  - Client support is "still being implemented". ChatGPT is listed as Partial. Effect supports `registerSkill`.
  - **This is the standard way to ship a SKILL.md over MCP.** Also exposing it as a prompt is a fallback for clients that lack the extension. [inferred]
- Elicitation: form mode is a flat object of primitives only (string/number/bool/enum). URL mode is for sensitive or out-of-band data (`action` only, no content). In 2026-07-28 both are delivered via MRTR, and `elicitationId` and `notifications/elicitation/complete` are removed. [read] schema.md, changelog
- MCP Apps (`io.modelcontextprotocol/ui`) is an official extension: sandboxed-iframe UIs declared ahead of time. [read] release-candidate blog. The client support matrix page's checkmarks didn't render, so per-client support is **unverified**.

## Recommendations for the tutor

**Endpoint layout** [inferred, built on the sources above]
- `https://mcp.<domain>/mcp`: the single MCP endpoint. Canonical resource = exactly this string, which is also the PRM `resource` and the token `aud`. Keep the web app's API on a separate origin.
- `GET https://mcp.<domain>/.well-known/oauth-protected-resource/mcp` (and at the root): PRM with `authorization_servers:["https://auth.<domain>"]`, a minimal `scopes_supported`, and `bearer_methods_supported:["header"]`.
- `https://auth.<domain>`: AS, with `/.well-known/oauth-authorization-server`, `/authorize` (consent page rendered by the web app; shows the client_id host and redirect host; clickjacking/CSRF protection), `/token` (form-urlencoded), `/revoke`, and `/register` (legacy DCR).
  - Metadata: `code_challenge_methods_supported:["S256"]`, `token_endpoint_auth_methods_supported:["none", …]`, `client_id_metadata_document_supported:true`, `authorization_response_iss_parameter_supported:true`, `grant_types_supported:["authorization_code","refresh_token"]`, and `offline_access` in the AS's (not the RS's) `scopes_supported`.
- Redirect allowlist:
  - `https://claude.ai/api/mcp/auth_callback`
  - `https://chatgpt.com/connector_platform_oauth_redirect`
  - `https://www.cursor.com/agents/mcp/oauth/callback`
  - loopback `localhost`/`127.0.0.1` matched **ignoring the port**, plus a "local app" warning
  - otherwise whatever the CIMD declares

**Protocol and session choice**
- **Go stateless.** Implement 2026-07-28: `server/discover`, `_meta` versioning, `Mcp-Method`/`Mcp-Name` validation, `ttlMs`/`cacheScope`, deterministic `tools/list`.
- Also accept stateless 2025-06-18/2025-11-25 traffic on the same endpoint: `initialize` gets a reply but no session ID, GET/DELETE get 405, and `Last-Event-ID` is ignored. In Effect: `McpServer.layerHttpRequestScoped`; or the TS SDK's `createMcpHandler` default.
- Mint **no** `Mcp-Session-Id`.
- Put durable per-learner state behind the Worker, e.g. one Durable Object per learner as the serialization point for the append-only check log. That is *application* state, not an MCP session.
- Any multi-step flow, such as a quiz attempt, uses an opaque `attempt_id` handle stored as `<user_id>:<attempt_id>` with a stated TTL. Signed MRTR `requestState` must bind the principal, a TTL and a request digest.

**Auth flows, in order**
1. **OAuth 2.1 + PKCE with CIMD** (Claude prefers it when both metadata flags are present; ChatGPT prefers it), and **DCR kept as a fallback** (Cursor is DCR-only, and older clients need it).
   - Own AS on Workers OAuth Provider 1.x, with AS and RS split over a Service Binding, *or* WorkOS AuthKit. Either works; own AS fits "advanced Cloudflare usage" and keeps consent UX in the web app.
2. **PATs** created in the web app for Claude Code (`claude mcp add … -H "Authorization: Bearer $TUTOR_TOKEN"` or `${TUTOR_TOKEN}` in `.mcp.json`), Cursor `headers`, and scripts/CI. The RS accepts both token types and resolves each to the same principal with scopes.
3. Skip `static_headers`; it's org-level and in beta.
4. Optional later: lazy auth (public `tutor.about`/demo tools work signed out; a protected `tools/call` gets a 401 *before* the MCP layer), and Enterprise-Managed Auth for schools.

**Token format**
- Opaque, prefixed and checksummed, GitHub-style:
  - `stp_` + 30 base62 random chars (about 178 bits) + 6-char base62 CRC32 (PAT)
  - `sta_` (OAuth access, 1 h)
  - `str_` (refresh: rotated on every use, reuse-detection revokes the grant family, idle TTL about 30 days)
- Store SHA-256 only, plus the prefix and last 4 for display. Register `stp_` with GitHub secret scanning and auto-revoke on a report.
- PATs get optional expiry (default 90 days), per-token scopes, and last-used time and IP shown in the web app. Show a "Connected agents" list built from OAuth grants (client_id host + client name) with per-grant revoke.
- Use opaque tokens rather than JWTs so revocation is instant; the RS validates through a Service Binding plus a short cache. [inferred]

**Scopes** (keep `scopes_supported` small; avoid `*`)
- `tutor:read`: maps, levels, schedules, misconceptions, history.
- `tutor:write`: append graded checks, update review schedule, record misconceptions. This is the baseline needed for tutoring.
- `tutor:manage`: create, rename or delete maps; reset levels; delete history. Requested by **step-up** with 403 `insufficient_scope`; never part of the default grant.
- Optional narrow PAT scopes: `checks:append` for a grading bot.
- Filter `tools/list` by the token's scopes; this is allowed per request.

**Tool design**
- Separate read and write tools. Every tool gets a `title` and annotations:
  - Reads: `readOnlyHint:true`.
  - `record_check`: `readOnlyHint:false`, `destructiveHint:false`, `idempotentHint:true` via a client-supplied `idempotency_key`, `openWorldHint:false`.
  - `delete_map`/`reset_skill`: `destructiveHint:true`, and confirm through MRTR form elicitation where the client supports it, with the scope check as the real guard.
- Give every read tool an `outputSchema` + `structuredContent` (mirrored as text). Use `isError` tool errors with actionable text for validation failures. Keep responses well under 25k tokens and paginate history.
- Ship the tutor's teaching protocol as a **Skills-extension skill** (`skill://socratic-tutor/SKILL.md`), plus a matching **prompt** for clients without the extension. Expose maps as **resources** (`tutor://maps/{id}`) with `resource_link`s from tool results.
- Validate `Origin`: reject browser origins not on the allowlist. Rate-limit per token. Log principal, client_id and tool for every call. Never log tokens or props.
