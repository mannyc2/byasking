# Alchemy v2: `@alchemy.run/domain`, Better Auth, APIs, AI, Cluster — notes for the hosted Socratic tutor

Repo: `/tmp/claude-0/-home-user/1c9c3fc8-9c38-5d15-b377-bd63a5f0f8d8/scratchpad/src/alchemy` (shallow clone, main @ d0ca98f, 2026-11-30).
All paths below are relative to that root. Read-only review; nothing installed, run or deployed.

---

## 0. TL;DR

- `@alchemy.run/domain` is a full **event-sourced DDD/CQRS framework on Effect 4.1**: Command, Event, Rejection,
  Aggregate (decide/evolve/reply), Decision (multi-aggregate atomic commit), View (served read model with
  `get/watch/events/list/snapshot`), Projection (into your own store, e.g. D1), Stream, Query (cross-key reads over a
  projection store), Policy (react → commands), Saga (durable multi-step workflow), Rewrite / Compaction (history
  surgery for GDPR + size), Sealed values + Vault (crypto-shredding), Api (published surface), plus adapters for
  HTTP/OpenAPI, **MCP**, CLI, Foldkit and **Effect UI**, and a **verifier/prover** for invariants.
- Same model runs **in memory** (tests, "stories"), on **Cloudflare Durable Objects** (one DO per aggregate
  instance / view key / policy key / saga run, all in one DO class `<Model>.Domain`), on **Rivet**, or on
  **Effect Cluster** (Postgres table `alchemy_domain_objects`).
- It is a near-perfect conceptual fit for the tutor's "append-only evidence log + levels changed only by
  server-enforced rules + spaced-review deadlines + real account delete". The evidence log *is* the event stream;
  level rules live in `decide`; invariants like "level ∈ 0..5" and "level rises only with evidence" can be
  **proved** by `Verify.model`.
- **Maturity is the big risk**: Domain first shipped in **2.0.0-beta.84 (2026-10-22)**, ~6 weeks before this
  snapshot; the current is **2.0.0-beta.87** (2026-11-12) which lists **20 breaking changes**, many of them Domain
  (handlers moved to Layers, DO layout migration, API renames). The whole of Alchemy v2 is still beta.
- **MCP adapter (`@alchemy.run/domain/Ai` → `toMcp`) is thin**: tool names are forced to
  `<Api>_<Name>_<op>`, no OAuth / protected-resource metadata / DCR, no per-client tool filtering, no elicitation,
  and on Workers it needs the request-scoped server with the **sessionless protocol `v2026_07_28`**
  (claude.ai compatibility not verified). For the tutor: hand-write the 10 MCP tools with Effect's `McpServer` +
  `Toolkit` and call the Domain Api in process; do OAuth/DCR with Better Auth's provider plugin yourself.
- **Better Auth integration (`@alchemy.run/better-auth`)** wraps Better Auth **1.7.5** as an Effect service:
  DB is a Layer (D1, Hyperdrive, Neon, Postgres, MySQL, Aurora Data API, Drizzle, SQLite, Memory), migrations run
  at deploy (plugin tables included), signing secret auto-provisioned. **Magic link and OAuth-provider/MCP plugins
  are not documented by Alchemy**, but all Better Auth options/plugins pass through untouched, and an example
  (`examples/cloudflare-git-service`) uses the `@better-auth/api-key` plugin for bearer keys.
- **Effect UI adapter is explicitly experimental** and `@effect/ui` is not on npm (pinned to a pkg.pr.new
  snapshot). The Foldkit adapter is the more established web path.
- `@alchemy.run/ai` = agent "processes" written as prose with typed mentions of tools/commands/views; harness is
  Pi or OpenCode; Anthropic supported via `@effect/ai-anthropic`. Plausible for the optional hosted tutor agent.

---

## 1. Files read

Domain docs (`website/src/content/docs/domain/`): `index.mdx`, `project-layout.mdx`, `model.mdx` (full),
`aggregate.mdx` (full), `command.mdx` (full), `event.mdx` (versioning/envelope/follow), `decision.mdx` (cost,
multi-read, limits), `view.mdx` (keying, reads, live), `projection.mdx` (first half), `query.mdx` (declare/authz/
where), `policy.mdx` (declare/impl), `deadlines.mdx` (most), `saga.mdx` (declare/steps), `mcp.mdx` (FULL),
`api.mdx` (full), `effect-ui.mdx` (FULL), `better-auth.mdx` (full), `sessions.mdx` (full), `cloudflare.mdx` (full),
`view-security.mdx` (full), `erasing-personal-data.mdx` (full), `crypto-shredding.mdx` (most), `verifying-models.mdx`
(rules, run, report, limits), `verifiable-code.mdx` (numbers, opaque functions), `testing-models.mdx` (runner),
`story.mdx` (concurrency), `local-first.mdx` + `optimistic-updates.mdx` (scope), `http-api.mdx` (publish/limits/
public API), `effect-cluster.mdx` (host/what runs where), tutorial part headings 1–8, headings of every other page.

Domain package: `packages/domain/package.json`, `README.md`, `src/` listing + line counts, `src/Ai.ts` (full),
`src/DurableObjects.ts` (header), `src/Aggregate.ts` (client surface grep).
Storage: `packages/alchemy/src/Workers/ObjectHost.ts` (ObjectStorage interface),
`packages/effect-cluster/src/ObjectHost.ts` (SQL table).

Better Auth: `website/src/content/docs/better-auth/` (index, what-is, guides/configuration, databases/index,
databases/cloudflare-d1, sign-in-providers/email-password, upgrades/from-1-6-to-1-7, grep of all),
`packages/better-auth/src/BetterAuth.ts` (props + wrapper), `package.json`, `pnpm-workspace.yaml` catalog,
`examples/cloudflare-git-service/src/api/{auth,middleware}.ts`.

APIs: `website/src/content/docs/apis/{index,effect-http}.mdx` + headings of effect-rpc/schemaless.
AI: `website/src/content/docs/ai/{index,models,domain,harnesses,mcp-servers}.mdx` + headings.
Cluster: `website/src/content/docs/cluster/{index,cloudflare,databases,entities}.mdx` (parts).
Blog: `website/src/content/docs/blog/2026-10-22-beta-84.md`, `2026-11-01-beta-85.mdx`, `2026-11-12-beta-87.md`.
Integration test: `packages/integration-tests/test/Domain/Ai.test.ts` (MCP request-scoped test).

---

## 2. Maturity and size

| Item | Value |
| --- | --- |
| Package | `@alchemy.run/domain` `2.0.0-beta.87` (same version as every Alchemy package) |
| First release | 2.0.0-beta.84, 2026-10-22 ("Monorepo, Domain & Faster Distilled") |
| beta.85 (2026-11-01) | Effect 4.1; deploy-time backfill/rebuild of views; HTTP/MCP/CLI adapters; "30 features"; DO class rename migration; many client/story API renames |
| beta.87 (2026-11-12) | Domain on Rivet + Effect Cluster; WebSocket live reads everywhere; "Domain declarations are pure; handlers and read checks are Layers"; Cloudflare adapter moved into `@alchemy.run/domain/Cloudflare`; one DO class per model; **20 breaking changes** total in the release |
| Source size | 115 `.ts` files, ~67k lines (`DurableObjects.ts` 4.3k, `Kernel.ts` 2.8k, `Model.ts` 2.4k, `Story.ts` 2.3k, `InMemory.ts` 2.3k, `Api.ts` 1.7k, `Verify.ts`/`Prove.ts` ~2.4k, `EffectUI.ts` 936, `Ai.ts` 236) |
| Docs | ~940 KB MDX for domain alone, extremely thorough, plus an `alchemy-domain` agent skill (`packages/domain/skills/alchemy-domain/{SKILL.md,references/*}`) |
| Effect | `effect ~4.1.7` (Effect 4, not 3.x — `effect/http`, `effect/rpc`, `effect/ai`, `effect/cluster`, `effect/workflow`, `effect/Optic` are in core) |
| Explicit "experimental" | `@alchemy.run/domain/EffectUI` ("API can change in any release", `@effect/ui` from `https://pkg.pr.new/Effect-TS/ui/@effect/ui@9d672ab`) |
| Explicit gaps | MCP: no per-request tool filtering, no approvals/elicitation, streams not tools. Decision: can't be scheduled, no `predict`. Local-first: no sync engine. Verify: no float arithmetic, middleware not run. |

Upgrade story is unusually careful (deploy migrates DO data between layouts, refuses `DomainVersionTooNew`, warns
about a 10-minute scheduled-command window), which signals the authors expect real data — but the API surface is
still moving release to release.

---

## 3. Core concepts and API (with real snippets)

### 3.1 Command / Event / Rejection (`command.mdx`, `event.mdx`)

```ts
export class MoneyWithdrawn extends Domain.Event("MoneyWithdrawn", { amount: Schema.Int, balanceAfter: Schema.Int }) {}
export class InsufficientFunds extends Domain.Rejection("InsufficientFunds", { balance: Schema.Int, requested: Schema.Int }) {}

export class WithdrawMoney extends Domain.Command("WithdrawMoney", {
  middleware: [Session, MfaChallenge],         // RpcMiddleware, run in order
  input: { accountId: AccountId, amount: Cents },
  events: [MoneyWithdrawn],                    // type-enforced: decide may only return these
  rejects: [NotOpen, NotOwner, InsufficientFunds],
  reply: { balance: Cents },
}, { description: "Take money out of an account." })  // annotations → MCP tool description, CLI help, OpenAPI
{}
```

- Commands carry **intent**, events carry **outcome** (`balanceAfter`), so `evolve` never recomputes.
- **Idempotency**: every command has a `commandId`; the instance stores the receipt and returns it on retry.
  Policies/saga steps derive ids from the causing event/step so re-runs are no-ops.
- **Consistency**: default `"eventual"` (answer at commit, read views with `{ atLeast: receipt }`), or
  `"strong"` (answer after every affected view applied; `ConsistencyTimeout` after 10 s). `Domain.DefaultConsistency`
  sets it per client — docs recommend `"strong"` for agent tools.
- Latency (Cloudflare, near callers): eventual 30–100 ms, strong 100–400 ms (p99 < 1 s); first command to a
  cold instance ~0.5 s eventual / 1–2.5 s strong.
- Rejection is `Schema.TaggedError` → can carry `httpApiStatus: 403`.
- "Facts" (no `rejects`) record even bad news — required for **scheduled** commands.
- Event envelope: `{ id, stream: "Account/a-1", seq, at, commandId }`. Evolution: add optional fields, never change
  meaning; new meaning = new event.

### 3.2 Aggregate (`aggregate.mdx`)

```ts
export class Account extends Domain.Aggregate("Account", {
  id: AccountId,
  state: Schema.Union([Schema.TaggedStruct("Unopened", {}), Schema.TaggedStruct("Open", { owner: Schema.String, balance: Schema.Int })]),
  initial: { _tag: "Unopened" },
  commands: [OpenAccount, DepositMoney, WithdrawMoney],
  keyOf: (cmd) => cmd.accountId,
  invariants: { NeverOverdrawn: (a) => a._tag !== "Open" || a.balance >= 0 },     // proved, not run
  transitions: { AClosedAccountStaysClosed: ({ before, after }) => before._tag !== "Closed" || after._tag === "Closed" },
  decide: {
    WithdrawMoney: Effect.fn(function* (account, cmd, { id, now }) {               // now = command time
      const actor = yield* CurrentActor;                                            // from middleware
      ...
      return [new MoneyWithdrawn({ amount: cmd.amount, balanceAfter: o.balance - cmd.amount })];
    }),
  },
  evolve: { MoneyWithdrawn: (s, e, envelope) => ... },   // total, never fails
  reply: { WithdrawMoney: (s) => ({ balance: ... }) },
}) {}
```

- Every id exists implicitly in `initial`; no "create".
- One command at a time per instance; events + new state + reply + **deliveries to every consumer** commit in
  one atomic write (transactional outbox built in).
- Client inside the model: `accounts.send(cmd)`, `accounts.get(id)` (state at latest commit),
  `accounts.schedule(id?, cmd, { after, commandId })`, `accounts.unschedule(ref, commandId)`,
  `accounts.import(id, events, { commandId, expectedVersion })` (bulk history import, no decide, policies don't fire),
  `rewrite`, `rewritten`, `compact`.
- Uniqueness across instances = make the unique value its own aggregate (`UsernameClaim` keyed by username) and
  claim it via a **Decision**.

### 3.3 Decision (`decision.mdx`)

`Domain.Decision(Command, { reads: { from: Account, to: Account }, keyOf, decide, transitions })` — atomic
across N instances (2PC-ish, primary = first instance read; held instances block their own commands for ms, or
~13 s if the primary is unreachable; a decision losing races ~20 s fails). Can read an *array* of instances. Can't
be scheduled, no `predict`.

### 3.4 View (`view.mdx`, `view-security.mdx`)

```ts
export class AccountSummary extends Domain.View("AccountSummary", {
  from: [Account], key: Account,
  middleware: [Session], rejects: [NotOwner],
  state: Schema.Struct({...}), initial: {...},
  evolve: { MoneyDeposited: setBalance, ... },
  computed: { ... },             // optional derived fields
  version: 1,                    // bump → deploy recomputes from history
}) {}
export const AccountSummaryLive = AccountSummary.toLayer(Effect.succeed(
  Effect.fn(function* (_request, summary) { yield* mustOwn(summary?.customerId ?? null) })   // validate; re-run on every change while watched
));
```

- Reads per key: `get`, `watch` (state + cursor stream), `events` (history → `CaughtUp` → live), `list` (page of
  emitted events), `snapshot`. `where` filters only narrow.
- Key by a **value** (branded string) not just an aggregate: `key: OrgId, keyOf: { Tour: ({event}) => event.orgId }`
  → this is how you'd get a per-learner view over many per-topic aggregates.
- `keyOf` can fan one event to several keys (named routes) and handle ownership moves (`previous/current`).
- Views can build on other views (`from: [Customer, AccountSummary]`).
- Adding/bumping a view backfills from history at deploy; views keyed by their single aggregate can be `lazy`.
- Security: middleware + `validate` per read and per change during `watch`; different audiences = different views.

### 3.5 Projection / Stream / Query

- **Projection** (`projection.mdx`): `Domain.Projection("Ledger", { from: [Account], key: Account, on: [...] })`,
  implemented as a Layer receiving **batches** per key (`{ batch: { size: 100, wait: "1 second" } }`), writes to a
  *port* (`LedgerStore` service) implemented with D1 on the server and memory in tests. Must be idempotent
  (`id: \`${envelope.stream}:${envelope.seq}\``). Never sends commands → always replayable. Needs a `rewrite`
  handler if any Rewrite reaches it.
- **Query** (`query.mdx`): `Domain.Query("AccountLedger", { input, success: LedgerRow, paged: true, waitsFor: [Ledger], middleware: [Session], rejects: [NotOwner] })`
  + handler Layer that checks caller and scopes rows. Runs **in the Worker** (no DO), reading D1. Supports
  `atLeast` read-your-write via projection checkpoints, paging (`take`, `after`, `entries`, `pages`).
- **Stream**: projection-written ordered log a client can `peek/watch`.

### 3.6 Policy / Deadlines / Saga

- **Policy**: `Domain.Policy("X", { from: Customer, on: [CustomerRegistered] })` + Layer handler that sends
  commands / calls external systems; at-least-once, after commit, never replays history.
- **Deadlines**: `transfers.schedule(new ExpireTransfer({...}), { after: "24 hours", commandId: \`expire:${id}\` })`;
  durable; re-scheduling same id replaces; `unschedule` fails with `AlreadyExecuted | AlreadyCancelled | NotScheduled`;
  aggregate decides races. `Story.clock` moves time in tests. → **direct fit for "review due" timers.**
- **Saga**: `Domain.Saga("EraseCustomer", { key: CustomerId, input: {} })` + Layer; steps are
  `effect/workflow` `Activity.make({ name, execute })`, results persisted, re-run-safe; `erasures.start(key, input)`
  returns the same run for the same key. On Cloudflare runs on the DO workflow engine.

### 3.7 Rewrite / Compaction / Sealed values (GDPR)

See §6.

### 3.8 Api (`api.mdx`)

```ts
export class CustomerApi extends Domain.Api("CustomerApi", {
  model: Bank,
  commands: ["RegisterCustomer", "DepositMoney", "WithdrawMoney"],
  views: ["AccountSummary"], streams: [], queries: ["AccountLedger"],
}, { description: "What a customer of the bank reaches." }) {}
```

- Served from a Worker: `const api = yield* CustomerApi; return { fetch: api.fetch }` (Effect RPC under the hood).
  Commands/get/list = HTTP; `watch`/`events` = WebSocket to the DO owning the key (hibernates between changes).
- Clients: `CustomerApi.client` + `Domain.protocolWebSocket(url)` / `protocolHttp(url)`; `clientInProcess`
  (same middleware, no network — used by webhooks and by the MCP adapter); `layerClient` for apps.
- `CustomerApi.rejections` = one Schema for all rejections; `Domain.Api.Any` for generic helpers.
- Multiple Apis per model (customer vs support), routed by path in one Worker.
- Conveniences: `DomainHttp.toHttpApi(api, { expose })` → `HttpApiGroup` + OpenAPI; `DomainAi.toMcp`;
  `Cli`. A public API = own `HttpApi` calling `clientInProcess` (shape the response explicitly).

### 3.9 Testing and verification

- **Stories** (`testing-models.mdx`, `story.mdx`): `Story.make(Model, { layer, stub: [ExternalSystems] })`, then
  `Story.given/when/then/replied/rejected/state/view/emitted/streamed/query/start/saga/clock/provide`. A story fails
  on any unasserted event; it **re-runs every interleaving** of concurrent reactions writing the same stream (≤256).
- **Model check**: building the model Layer validates the declaration (`DefinitionError` with tagged reasons;
  JSON-form check of every schema, `NoJsonForm`, `InitialNotJson`).
- **Verify** (`verifying-models.mdx`): `Verify.model(Bank, { apis: [CustomerApi, SupportApi] })` under Node; reads the
  model's TypeScript, uses a bundled solver. Proves aggregate `invariants`/`transitions`, decision transitions,
  model-wide `invariants`, `relations`; bounded-checks cross-instance rules over sequences (with duplicate
  delivery, reordering, saga step replays, every external-system answer); `eventually`/reachability; samples long
  walks; cross-checks prover vs real code. Report sections: Proved / Checked / Reached / Sampled / Left out /
  Assumed. It suggests missing strengthening invariants.
- Limits: whole-number arithmetic only (no `a * 0.5`, no division by an input); unknown functions must be
  **exported opaque functions** (treated as uninterpreted); middleware is not run (rules are checked against every
  actor the context schema allows); projections/queries/streams output not checked.

---

## 4. Storage backends and hosting

| Platform | Layer | Where state lives |
| --- | --- | --- |
| In memory | `Domain.InMemory` / `InMemory.make({ now })` | process memory (tests, stories, `clientInProcess`) |
| Cloudflare | `DomainCloudflare.layerDurableObjects({ jurisdiction?, retention? })` + `DomainCloudflare.providers()` in the Stack | One DO class per model (`Bank.Domain`); objects named `Bank.AccountAggregate/a-1`, `Bank.AccountSummaryView/a-1`, …; each object uses DO transactional KV storage via the `ObjectStorage` interface (`get/put/delete/list/transaction`) in `packages/alchemy/src/Workers/ObjectHost.ts` |
| Rivet | `DomainRivet.layerDurableObjects()` | Rivet actors |
| Effect Cluster | `DomainCluster.layerEntities()` + `Cluster.layerObjectHost("Bank", { main, pool })` | entity ids of entity `Bank`, all in one SQL table `alchemy_domain_objects` (object, key, value, at) in the cluster's Postgres; runners on Docker/ECS/Fly/K8s/GCP/Hetzner, or DOs on CF |

Cloudflare "what runs where" (`cloudflare.mdx`): aggregate instance = 1 DO; decision = runs in DO of first instance
read; view key = 1 DO per view+key; policy = 1 DO per policy+key; projection key = 1 DO with its input log;
stream key = 1 DO; saga run = 1 DO. Queries run in the Worker. Live reads over hibernating WebSockets.

Retention of dedupe rows (defaults): receipts 30 days, deliveries 7 days, cancelled schedules 7 days;
**events, state, view entries never deleted** (only by Rewrite/Compaction).

`jurisdiction: "eu"` pins every DO (saga runs included) to the EU; adding it later starts the model empty
(different objects). D1 etc. take their own `jurisdiction`. `alchemy dev` does not emulate jurisdictions.

Deploys: views/projections added or version-bumped are backfilled before the deploy finishes (`backfill.mdx`);
calls between DOs on old/new versions retry ~1 min; live reads reconnect from cursor.

Cross-instance SQL-style querying is **not** native: each instance is its own DO. Anything "across learners" or
ad-hoc (admin dashboards, analytics, export-all) needs a **Projection into D1** (or another store) + a Query.

---

## 5. Sessions, middleware, auth (`sessions.mdx`, `better-auth.mdx`, `view-security.mdx`)

### 5.1 Request context + middleware

```ts
export class CurrentActor extends Domain.RequestContext<CurrentActor>()("Bank/CurrentActor", Actor) {}   // has a schema: travels with the command to the DO

export class Session extends RpcMiddleware.Service<Session, { provides: CurrentActor }>()("Bank/Session", { error: Unauthorized }) {}

export const SessionLive = Layer.effect(Session, Effect.gen(function* () {
  const key = yield* SessionKey;
  return Effect.fn(function* (effect, { headers }) {
    const session = yield* sessionOf(headers);
    if (Option.isNone(session)) return yield* new Unauthorized();
    yield* Domain.setExpiry(session.value.expires);    // live reads close when the session expires
    return yield* Effect.provideService(effect, CurrentActor, session.value.actor);
  });
}));
```

- Hand-rolled example: HMAC-signed cookie/bearer token with `Alchemy.Random("SessionKey")` as the key;
  `HttpOnly; Secure; SameSite=Strict`; token returned for scripts as `Authorization: Bearer`.
  Explicit comment: "Check a password, **a magic link** or a provider here before signing."
- Commands and queries: middleware runs on **every call** → token revocation is immediate.
- Live reads: middleware runs at WS upgrade; `Domain.setExpiry` forces close + reconnect (re-auth) at expiry.
  Effect UI: after session end, View entries fail with `Denied`; invalidate after re-sign-in (issue #3458).
- WebSockets can't carry custom headers from browsers → cookies; keep tokens out of URLs.
- Multiple middleware: `[Session, MfaChallenge]`; any can fail with its own error.
- Policies/sagas have no request → provide `CurrentActor` as system themselves.
- `clientInProcess` + a trusted Layer `Layer.succeed(Session, (effect) => Effect.provideService(effect, CurrentActor, system("webhook")))`.

### 5.2 Domain + Better Auth (`domain/better-auth.mdx`, `examples/cloudflare-domain-better-auth`)

```ts
export const AuthLive = Layer.effect(Auth, Effect.gen(function* () {
  return yield* BetterAuth({
    basePath: "/api/auth",
    baseURL: Option.getOrUndefined(yield* Config.String("AUTH_BASE_URL").pipe(Config.option)),
    socialProviders: { github: {...}, google: {...} },
  });
}));

export const SessionLive = Layer.effect(Session, Effect.gen(function* () {
  const auth = yield* Auth;
  return (effect, { headers }) => Effect.gen(function* () {
    const session = yield* auth.getSession(new Headers(Object.entries(headers))).pipe(Effect.orDie);
    if (session === null) return yield* new Unauthorized();
    return yield* effect.pipe(Effect.provideService(CurrentUser, { userId: UserId.make(session.user.id), name: session.user.name }));
  }).pipe(Effect.provide(RuntimeContext.phantom));
}));

const ServerLive = SessionLive.pipe(
  Layer.provideMerge(AuthLive),
  Layer.provideMerge(NotesModel.layer(NotesLive)),
  Layer.provide(Layer.mergeAll(DomainCloudflare.layerDurableObjects(), CloudflareD1(AuthDb))),
);
// Worker: /api/auth/* → auth.fetch ; else → api.fetch
```

- App Worker (Foldkit via `Cloudflare.Website.Foldkit`) forwards `/api` to the Notes Worker over a service
  binding (`env: { NOTES: notes }`, `assets.runWorkerFirst: ["/api", "/api/*"]`) → one origin, first-party cookie.
- Testing sign-in: `oauth2-mock-server` + Better Auth `genericOAuth` plugin, real redirect/callback/cookie.

---

## 6. Erasing personal data and crypto-shredding

### 6.1 Rewrite (`rewrite.mdx`, `erasing-personal-data.mdx`)

```ts
export class ForgetOwner extends Domain.Rewrite("ForgetOwner", {
  of: Account, input: { customerId: CustomerId },
  events: { AccountOpened: (e, { customerId }) => e.customerId === customerId ? new AccountOpened({ ...e, owner: "" }) : e },
}) {}
export class DeleteCustomer extends Domain.Rewrite("DeleteCustomer", { of: Customer, delete: true }) {}   // removes an instance whole
```

- `accounts.rewrite(id, new ForgetOwner(...))` then `accounts.rewritten(receipt)` waits until every view,
  projection and stream reached has caught up. Views follow automatically; **every projection reached must have a
  `rewrite` handler** (model won't build otherwise). Rewrites are verified (can't break invariants), run once per id.
- Orchestrate with a Saga (`EraseCustomer`): `find` → `shred-key` → per-instance rewrites → delete; each an
  Activity; restart-safe.
- Checklist from the docs of what a rewrite does **not** reach: emails sent via external systems, rows a projection
  wrote before it had a rewrite handler, archives handed out by compaction, logs/traces, and **command replies
  stored with receipts** ("Keep personal data out of replies, or remove the instance").
- Advice: best is to keep PII out of events (record ids, keep PII in your own store); else rewrite; else seal.

### 6.2 Sealed values + Vault (`crypto-shredding.mdx`, `sealed-value.mdx`)

```ts
export const Address = Domain.Sealed(Schema.String);            // field = { subject, ciphertext }
// client: bank.SetAddress({ customerId, address: Address.plain(customerId, "1 Main St") })  → sealed on arrival
// server: vault.seal(Address, customerId, "...") ; vault.open(Address, value) → Option (None after shred)
// erase:  vault.shred(customerId)
export const Sealing = Domain.VaultLive.pipe(                    // AES-256-GCM
  Layer.provide(Layer.merge(Domain.HostKeyStore /* or DomainCloudflare.D1KeyStore(db) */, DomainCloudflare.SecretKeyWrap(RootKey))));
```

- Key stores: `Domain.HostKeyStore` (a DO per subject on CF), `DomainCloudflare.D1KeyStore`,
  `DomainAWS.DynamoKeyStore`, `DomainGCP.FirestoreKeyStore`, `SqlKeyStore`, `MemoryKeyStore`.
- Key wraps: `NoKeyWrap`, `DomainCloudflare.SecretKeyWrap(RootKey)` (root key in Cloudflare Secrets Store via
  `Alchemy.Random` → also kept in stack state, "the state store is as sensitive as the secret"), AWS/GCP KMS
  (`intermediateKey: { keep: "5 minutes" }` to cut KMS calls).
- `decide`/`evolve` see subject + ciphertext only; aggregate should check `value.subject === cmd.learnerId`
  (a transition can prove it). Plain value reaching an event by another path fails with `Unsealed`;
  model without a Vault refuses with `VaultMissing`.
- Fits data the model only *carries* (free-text answers, display name, email), not data rules depend on.

### 6.3 Compaction / closing the books

Compaction replaces an instance's history with a roll-up event (handed to an archive you choose); "give each period
its own instance" is the alternative. Relevant if a learner's evidence log grows large per topic.

---

## 7. MCP (`domain/mcp.mdx` read in full, `packages/domain/src/Ai.ts`)

### 7.1 What it does

`@alchemy.run/domain/Ai`:

- `DomainAi.toToolkit(api, { expose, headers? })` → `{ toolkit, layer }` (Effect AI `Toolkit`), one tool per exposed
  call: command → `send` (write), query → `ask`, view → `get/list/snapshot`, stream → `peek/list`, aggregate → `get`.
  `watch`/`events` are not tools (future: MCP resource subscriptions).
- `DomainAi.toMcp(api, opts)` → `McpServer.toolkit(toolkit)` Layer; you provide the transport:

```ts
const BankMcp = DomainAi.toMcp(CustomerApi, { expose: ["DepositMoney", "AccountSummary.get"] }).pipe(
  Layer.provide(McpServer.layerHttp({ name: "bank", version: "1.0.0", path: "/mcp", protocols: [McpProtocol.v2025_11_25] })),
  Layer.provide(BankLive),
);
const { handler } = HttpRouter.toWebHandler(BankMcp);
```

- **On Cloudflare Workers** (work must end with the request): `McpServer.layerHttpRequestScoped` with the
  **sessionless** `McpProtocol.v2026_07_28`. The integration test
  (`packages/integration-tests/test/Domain/Ai.test.ts` ~L606) sends `mcp-protocol-version: 2026-07-28`,
  `mcp-method: tools/call`, `mcp-name: WalletApi_Deposit_send` headers.
- Tool names: `<api>_<name>_<operation>` sanitised to `[A-Za-z0-9_-]`, ≤ 64 chars (`DefinitionError` otherwise).
  e.g. `TutorApi_RecordCheck_send`, `TutorApi_TopicView_get`. **Not configurable.**
- Schemas = the call's RPC JSON schemas; non-object success wrapped as `{ value }`.
- Annotations: reads `readOnlyHint: true, idempotentHint: true`; commands `destructiveHint: true`. Description =
  command's `description` annotation, or generated sentence + view description.
- `failureMode: "return"`: rejections and middleware errors (`Unauthenticated`) come back as typed tool failures
  (`isError: true`, JSON `_tag`); other errors are defects hidden from the model.
- **Auth**: each tool call is invoked through the Api's in-process RPC server with headers from `options.headers`,
  default = headers of the current `HttpServerRequest`. So an MCP client authenticates with the **same
  Authorization header / cookie** your Api's `Session` middleware reads. The client half of middleware never runs
  (server can't sign agents in as itself).
- Provide `Domain.DefaultConsistency = "strong"` to the tools' layer so a read after a write sees it.

### 7.2 Explicit limits (quoted in substance)

1. `tools/list` shows every tool to every client — no per-caller filtering (Effect's `McpServer` can't filter per
   request yet). Calls are still authorized.
2. No human approval: neither `needsApproval` nor MCP elicitation is wired from the Api.
3. Tool results are raw replies/state → "These tools suit agents working on your own data. For an agent outside
   your organization, write tools of your own with their own result schemas."
4. Nothing about **OAuth 2.1, PKCE, Dynamic Client Registration, `/.well-known/oauth-protected-resource`,
   `WWW-Authenticate` challenges, or scopes**. You must build that (Better Auth OAuth provider plugin) and make your
   `Session` middleware accept the resulting bearer tokens.
5. No example in `examples/` uses `toMcp`; only integration tests.

---

## 8. Effect UI adapter (`domain/effect-ui.mdx`, read in full)

- Experimental; `@effect/ui` from pkg.pr.new snapshot. "Effect UI continues the work of Foldkit 0.x."
- `export const Tutor = DomainEffectUI.make(TutorApi, { commands, queries, views, staleTime })` derives:
  one `Command.Service` per Api command, one `Query.Service` / `Query.InfiniteService` (paged) per Api query, one
  `Query.StreamService` per View (`snapshot(key)` with this client's receipts as `atLeast`, then `watch`), plus
  `watch`/`events` **Subscriptions** per View/Stream. `Tutor.layer` implements them from the Api client.
- Command: `Tutor.RecordCheck.make({ input, commandId?, headers? })` → success `{ commandId, reply, receipt, commits }`,
  failure `Rejected | Denied | Unknown` (+ `TimedOut` if `consistency: "strong"`). Retry `Unknown` with the same
  `commandId`. `Tutor.RecordCheck.error` is a Schema for the Model.
- Cache: default invalidates queries whose `waitsFor` reads the command's events; override with `invalidates`,
  `optimistic` patches (`queries.TopicView.patch({ key }, snapshot => ...)`), `writes`,
  `Command.afterRefetch("2 seconds")`. Warns: optimistic patches that *add* can double-count — write patches that
  *set*.
- View stream entries are shared per key; closed 5 min after last reader unmount (`idleTimeToLive`).
- SSR: `HtmlServerHttp.layerHttp` renders per request with a per-request query cache;
  `DomainEffectUI.CommandHeaders` reading the request cookie so SSR reads run as the visitor; first element of each
  View entry is shipped and the browser resumes the stream after hydration.
- Secrets per command (MFA code) via `headers: Redacted.make({...})`; never put credentials in input or Model.
- Testing: `HtmlPlay.make(Component.provide(Bank.layer...))` + in-memory client; `NewCommandId` pinning; known
  TestClock caveats (Effect-TS/ui#411, alchemy #3690).
- Component sketch from the doc:

```ts
export const Summary = Html.component({
  name: "Summary",
  props: Schema.Struct({ accountId: AccountId }),
  model: Schema.Struct({}), message: UiSchema.TaggedEnum({}),
  queries: { summary: { query: Bank.AccountSummary, args: ({ props }) => ({ key: props.accountId }) } },
}).make({ init: () => ({}), update: {}, view: (h) => /* AsyncResult.match(h.queries.summary, ...) */ });
```

Foldkit adapter (`domain/foldkit.mdx`, `@alchemy.run/domain/Foldkit`) is the same idea for Foldkit 0.x and is what
the tutorial (part 6) and the better-auth example use.

---

## 9. `@alchemy.run/better-auth` (docs `better-auth/**`, `packages/better-auth/src/BetterAuth.ts`)

### 9.1 How Alchemy provisions it

```ts
export interface BetterAuthProps extends Omit<BetterAuthOptions, "database" | "secondaryStorage" | "secret"> {
  readonly id?: string;        // namespaces secret + migration action (multiple instances)
  readonly migrate?: boolean;  // deploy-time additive migration (default true where supported)
  readonly secret?: string | Redacted<string> | Effect<Redacted<string>, never, RuntimeContext>; // default: Alchemy.Random(`${id}Secret`), stable across deploys
}
BetterAuth(options): Effect<BetterAuthInstance, never, Database>
// instance: { auth (raw Better Auth, per execution), api (every auth.api.* as Effect with BetterAuthApiError), fetch (HttpEffect for routes), getSession(headers?), Infer }
```

- Better Auth instance is memoized **per execution** (Worker event / DO call / Lambda invoke) because DB sockets
  are IoContext-pinned; background promises awaited via finalizer (`ctx.waitUntil`).
- Database Layers (`@alchemy.run/better-auth/<X>`): `CloudflareD1(db)` (native binding; migrations via D1 HTTP API
  at deploy; local simulator in dev; **no interactive transactions** → some plugins unsupported, e.g. SCIM in 1.7),
  `CloudflareHyperdrive`, `Neon`, `Postgres`, `MySQL`, `AuroraDataApi`, `Drizzle` (you own migrations), `SQLite`
  (Bun only), `Memory` (tests). Optional `SecondaryStorage` (e.g. Cloudflare KV).
- Migrations: additive only, re-run when the schema fingerprint (plugins, additionalFields, model names, indexes)
  or DB identity changes; never at runtime.
- Better Auth version pinned: `better-auth ^1.7.5`, `@better-auth/api-key ^1.7.7`, kysely `^0.29.4`.
- Upgrade guide 1.6→1.7 calls out "**Legacy OIDC / MCP**: Convert client registrations and legacy token tables" —
  i.e. Better Auth 1.7 has replaced its legacy oidc/mcp plugins; Alchemy only points to upstream for this.

### 9.2 Sign-in providers documented

`email-password` (with Resend for verification + reset emails, `requireEmailVerification`,
`revokeSessionsOnPasswordReset`), `github`, `google`, `microsoft`, `custom-oauth` (Keycloak via `genericOAuth`
plugin + discovery). Tutorial (6 parts): browser sign-in, session middleware, GitHub.

Mail sender pattern (reusable for a magic-link `sendMagicLink` hook):

```ts
export const makeSendMail = mailConfig.pipe(Effect.map(({ from, apiKey, http }) =>
  (to: string, subject: string, text: string) =>
    http.execute(HttpClientRequest.post("https://api.resend.com/emails").pipe(
      HttpClientRequest.bearerToken(apiKey),
      HttpClientRequest.bodyJsonUnsafe({ from, to: [to], subject, text }),
    )).pipe(Effect.flatMap(HttpClientResponse.filterStatusOk), Effect.asVoid, Effect.timeout("10 seconds"), Effect.scoped, Effect.runPromise)));
```

(`examples/cloudflare-email` uses Cloudflare `send_email`, which is pinned to verified destinations — not suitable
for magic links to arbitrary users.)

### 9.3 What is NOT in Alchemy's Better Auth docs

- **Magic link**: not documented (only Neon Auth's managed `magicLink` setting in `packages/neon/src/Auth.ts`).
  Better Auth's `magicLink` plugin should pass straight through `plugins: [...]` with `sendMagicLink` using the
  mail sender above; its `verification` table usage is core.
- **OAuth provider / MCP plugin**: not documented. Would be passed in `plugins` the same way; tables migrated at
  deploy. Must check the plugin's transaction needs against D1 (or use Neon/Hyperdrive Postgres).
- **API keys**: used in `examples/cloudflare-git-service/src/api/auth.ts` → `plugins: [apiKey()]`, verified in
  middleware with `auth.api.verifyApiKey({ body: { key } })` → `verified.key.referenceId` = user id. This is the
  simplest "bearer tokens first" path for MCP before OAuth.

---

## 10. APIs (`website/src/content/docs/apis/**`)

Every Alchemy Function/Server returns `{ fetch, ...rpcs }`.

| Modality | Schema | Use |
| --- | --- | --- |
| Schemaless RPC | none | internal Worker→Worker/DO/Container calls; typed from the bound class; structured clone; no validation |
| Effect RPC | `RpcGroup` | trust boundary, Effect/TS consumers (Domain Api is built on this) |
| Effect HTTP | `HttpApi` | trust boundary, non-Effect consumers, OpenAPI, curl |

Effect HTTP sketch: `HttpApiEndpoint.get("getTask", "/:id", { params, success, error })` →
`HttpApiGroup.make(...).add(...)` → `HttpApi.make(...)`; handlers via `HttpApiBuilder.group`; serve with
`HttpRouter.toHttpEffect(HttpApiBuilder.layer(Api).pipe(Layer.provide(group), Layer.provide(platform)))`.
`TaggedErrorClass(..., { httpApiStatus: 404 })` maps errors. For the tutor: the Domain Api (Effect RPC) for the web
app; `toHttpApi` or a hand-shaped `HttpApi` for a public REST/export endpoint; schemaless RPC for internal
Worker↔DO glue.

---

## 11. AI (`website/src/content/docs/ai/**`, `packages/ai`) — skim

- `AI.Process<T>()("Name", { as: [CurrentActor] })` + prose Layer:
  ``Assistant.toLayer({ description })`Take a deposit with ${() => Bank.DepositMoney}. Read the balance with ${() => Bank.AccountSummary}.` ``
  Each mention becomes a tool (`Bank_DepositMoney_send`, `Bank_AccountSummary_get`) with the command's schemas.
  Nothing else in the model is reachable.
- Sessions are started **as** an actor: `assistant.start(learnerId, { as: CurrentActor.context(learner) })`;
  every command runs as that actor, so `decide` rules apply (a session started as Ada can't touch Bob's data).
- Hosting: `AICloudflare.ProcessSessions(...)` — one DO per session; transcript/status readable from outside;
  front-end via RPC from the session's object.
- Models: `AIAnthropic.Model(Smart, { model: "claude-opus-5-5", apiKey?: Config.Redacted(...), parameters })`
  via `@effect/ai-anthropic`; `ANTHROPIC_API_KEY` bound as a secret at deploy. Also OpenAI, Workers AI, AI Gateway.
- Harness = Layer: `Pi.HarnessLive` or `OpenCode.HarnessLive` (not Claude Agent SDK). Storage per harness in DOs.
- MCP *client* side: `AI.McpServer<Docs>()("docs")` + `McpClient.layerHttp(...)` to mention external MCP servers.
- Domain integration: policies hand work to a session (`triage.get(id).send(msg, { requestId })`, never waits);
  sessions report back only via commands; prove what a session can't break with aggregate transitions.
- Relevance: a hosted Socratic tutor agent could be `AI.Process("Tutor", { as: [CurrentLearner] })` mentioning
  `RecordCheck`, `GetTopic`, `DueReviews`; rules stay enforced server-side regardless of what the LLM does. But it
  adds Pi/OpenCode harness complexity; a plain `LanguageModel.generateText({ toolkit })` with
  `DomainAi.toToolkit(TutorApi, { headers })` is the lighter in-app option.

---

## 12. Effect Cluster (`website/src/content/docs/cluster/**`) — skim

- Entities (one instance per id, messages one at a time), workflows, singletons, crons; Postgres for shard locks
  and persisted messages; pools of runners on Docker/AWS ECS/GCP/K8s/Fly/Hetzner; on Cloudflare each instance is a DO
  (no DB, state in memory until idle unless persisted).
- Raw entity state is **in memory** and lost after `maxIdleTime` (default 1 min) or runner restart — "keep state
  that must outlive it in a database". So raw Cluster entities are *not* a persistence model for learners.
- Per-learner entities fit naturally *through Domain*: `DomainCluster.layerEntities()` gives durable per-aggregate
  entity ids in `alchemy_domain_objects`. Choose it if you need non-Cloudflare hosting / Postgres; otherwise the
  Cloudflare DO host is simpler.

---

## 13. Mapping to the tutor

### 13.1 Model shape

Bounded context `Tutor`. Ids: `LearnerId` (= Better Auth user id), `TopicId` (`${learnerId}/${slug}` so the key
says who owns it), `SkillId` (string within a topic), `SessionId`, `ClientId`.

| Tutor concept | Domain building block |
| --- | --- |
| Skill map per learner+topic (topics, skills, prerequisites) | `Topic` **aggregate** keyed by `TopicId`; state holds skills, prereq edges, per-skill level, review state, open misconceptions. One instance = consistency boundary for level/prereq rules within a topic. |
| Append-only evidence log of graded checks | The `Topic` event stream itself: `CheckRecorded` events (never edited; only `Rewrite` for erasure). Followable via a view's `events` read, exportable. |
| Derived levels 0–5 changed only by server rules | `decide.RecordCheck` computes the level change and emits `LevelChanged` with `reason`; `SetLevel` command exists but `decide` only allows evidence-backed changes; aggregate `invariants` + `transitions` proved by `Verify.model`. |
| Spaced review (simple now, FSRS later) | Review state in `Topic` state; next-due computed in `decide` by an **exported opaque function** `nextReview(...)` (prover-friendly); optional `schedule(ReviewDue, { after, commandId: \`due:${topic}/${skill}\` })` to drive notifications. |
| `get_due_reviews` | `DueReviews` **view keyed by `LearnerId`** (`keyOf: { Topic: ({event}) => event.learnerId }`) folding `{ [topicId/skillId]: dueAt }`; tool filters by `now`. Or a Projection to D1 + Query if you need sorting/paging across many topics. |
| `list_topics` | `LearnerTopics` view keyed by `LearnerId`. |
| `get_topic` | `TopicView` view keyed by `Topic` (client-safe projection of the aggregate state). |
| Misconceptions | `MisconceptionObserved` / `MisconceptionResolved` events in `Topic` (they also gate promotions). |
| Sessions (tutoring sessions) | `StudySession` aggregate keyed by `SessionId` (Started/Ended/ChecksLinked), or just `sessionId` on `CheckRecorded`. |
| Connected clients (revocable) | Source of truth for tokens = Better Auth (api-key plugin first, OAuth provider later). Optional `ConnectedClients` aggregate per learner recording `ClientConnected/ClientRevoked` for the UI and audit; `Session` middleware rejects revoked/unknown tokens on every call. |
| Scopes `tutor.read` / `tutor.write` | Middleware: `Session` provides `CurrentLearner { learnerId, scopes, clientId }`; a second middleware `RequireWrite` on every write command fails `InsufficientScope` (or check in `decide`). Views/queries only need `Session`. |
| Export JSON | `ExportLearner` **Query** (runs in Worker): reads `LearnerTopics`, each `TopicView`, and each topic's events (via a view that emits all events, `list`/`events`), or reads an `EvidenceLog` Projection in D1. Return a shaped schema, not raw state. |
| Real account delete | `EraseLearner` **Saga**: find topics/sessions → `vault.shred(learnerId)` → `topics.rewrite(id, new DeleteTopic())` + `rewritten` for each → delete sessions → delete Better Auth user + api keys/OAuth clients (External System) → done. Projections get `rewrite` handlers that delete rows. Keep PII out of replies; set receipt retention; scrub traces. |
| Free-text answers / notes / display name | `Domain.Sealed(Schema.String)` under the learner's key → shredding makes every copy (incl. backups, exports in D1) unreadable at once. |
| GDPR residency | `DomainCloudflare.layerDurableObjects({ jurisdiction: "eu" })` from day one (adding later starts empty). |
| MCP server (~10 tools) | Hand-written Effect `Toolkit` + `McpServer`, handlers call `TutorApi.clientInProcess` with the incoming request's headers; or `DomainAi.toMcp(TutorApi, { expose })` for a quick internal prototype. |
| Web app | Effect UI via `DomainEffectUI.make(TutorApi)` (experimental) or Foldkit adapter (more settled); one origin with `/api` forwarded to the domain Worker. |
| Magic-link sign-in | Better Auth `magicLink` plugin in `BetterAuth({ plugins: [...] })`, mail via Resend `makeSendMail`. |
| Hosted agent | `@alchemy.run/ai` Process started `as` the learner, mentioning `RecordCheck`/`TopicView`/`DueReviews`; Anthropic via `AIAnthropic.Model`; or plain Effect AI `LanguageModel` + `DomainAi.toToolkit`. |

### 13.2 Code sketch (TypeScript, Effect 4 / Domain beta.87 style; untested)

```ts
// packages/domain/src/ids.ts
export const LearnerId = Schema.String.pipe(Schema.brand("LearnerId"));
export const TopicId   = Schema.String.pipe(Schema.brand("TopicId"));      // `${learnerId}/${slug}`
export const Level     = Schema.Int.pipe(Schema.between(0, 5));
export const learnerOf = (t: string) => LearnerId.make(t.split("/")[0]!);  // exported → opaque to the prover

// packages/domain/src/CurrentLearner.context.ts
export const Caller = Schema.Struct({
  learnerId: LearnerId,
  clientId: Schema.NullOr(Schema.String),                 // null = first-party web session
  scopes: Schema.Array(Schema.Literals(["tutor.read", "tutor.write"])),
});
export class CurrentLearner extends Domain.RequestContext<CurrentLearner>()("Tutor/CurrentLearner", Caller) {}

// packages/domain/src/Session.middleware.ts
export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}, { httpApiStatus: 401 }) {}
export class InsufficientScope extends Schema.TaggedError<InsufficientScope>()("InsufficientScope", { needed: Schema.String }, { httpApiStatus: 403 }) {}
export class Session extends RpcMiddleware.Service<Session, { provides: CurrentLearner }>()("Tutor/Session", { error: Unauthorized }) {}
export class RequireWrite extends RpcMiddleware.Service<RequireWrite>()("Tutor/RequireWrite", { error: InsufficientScope }) {}

// packages/domain/src/Topic/RecordCheck.command.ts
export const Answer = Domain.Sealed(Schema.String);           // learner's free text, shreddable
export class CheckRecorded extends Domain.Event("CheckRecorded", {
  learnerId: LearnerId, skillId: Schema.String, sessionId: Schema.NullOr(Schema.String),
  kind: Schema.Literals(["recall", "explain", "apply", "transfer"]),
  atLevel: Level, passed: Schema.Boolean, score: Schema.Int.pipe(Schema.between(0, 100)),
  answer: Schema.NullOr(Answer), by: Schema.NullOr(Schema.String),   // clientId: audit which connector graded it
}) {}
export class LevelChanged extends Domain.Event("LevelChanged", {
  skillId: Schema.String, from: Level, to: Level,
  reason: Schema.Literals(["promotion", "demotion", "manual-lower", "manual-raise-with-evidence"]),
}) {}
export class ReviewScheduled extends Domain.Event("ReviewScheduled", { skillId: Schema.String, dueAt: Schema.Int /* epoch ms */ }) {}
export class UnknownSkill extends Domain.Rejection("UnknownSkill", { skillId: Schema.String }) {}
export class NotYours extends Domain.Rejection("NotYours", {}, { httpApiStatus: 403 }) {}

export class RecordCheck extends Domain.Command("RecordCheck", {
  middleware: [Session, RequireWrite],
  input: { topicId: TopicId, skillId: Schema.String, kind: CheckRecorded.fields.kind, passed: Schema.Boolean,
           score: CheckRecorded.fields.score, answer: Schema.NullOr(Answer), sessionId: Schema.NullOr(Schema.String) },
  events: [CheckRecorded, LevelChanged, ReviewScheduled],
  rejects: [UnknownSkill, NotYours],
  reply: { level: Level, nextReviewAt: Schema.NullOr(Schema.Int) },       // no PII in replies (stored with receipts)
}, { description: "Record one graded check of a skill. The server decides whether the level changes." }) {}

export class SetLevel extends Domain.Command("SetLevel", {
  middleware: [Session, RequireWrite],
  input: { topicId: TopicId, skillId: Schema.String, level: Level },
  events: [LevelChanged],
  rejects: [UnknownSkill, NotYours, Domain.Rejection("NotSupportedByEvidence")/* declare as its own class */],
}, { description: "Lower a level freely; raise it by one only when recent passing evidence at that level exists." }) {}

// packages/domain/src/Topic/Topic.aggregate.ts
// exported => opaque to the prover; FSRS (floats, exp/pow) lives here later
export const nextReview = (review: ReviewState, passed: boolean, now: number): number => /* SM-2/FSRS */ now + 86_400_000;
export const promotes = (recent: ReadonlyArray<Recent>, level: number): boolean =>   // whole-number logic: provable if inlined
  recent.filter((r) => r.atLevel === level && r.passed).length >= 3;

export class Topic extends Domain.Aggregate("Topic", {
  id: TopicId,
  state: TopicState,            // { _tag: "New" } | { _tag: "Active", learnerId, skills: Record<SkillId, { level, prereqs, recent, review, misconceptions }> }
  initial: { _tag: "New" },
  commands: [CreateTopic, AddSkill, RecordCheck, SetLevel, ObserveMisconception, ResolveMisconception],
  keyOf: (cmd) => cmd.topicId,
  invariants: {
    LevelsInRange: (t) => t._tag !== "Active" || Object.values(t.skills).every((s) => s.level >= 0 && s.level <= 5),
    PrereqsGateLevel: (t) => t._tag !== "Active" || Object.values(t.skills).every((s) =>
      s.level < 3 || s.prereqs.every((p) => (t.skills[p]?.level ?? 0) >= 2)),
  },
  transitions: {
    LevelRisesByAtMostOne: ({ before, after }) => /* for each skill: after.level <= before.level + 1 */ true,
    LevelRisesOnlyWithEvidence: ({ before, after, command }) =>
      /* any rise ⇒ command is RecordCheck with passed, or SetLevel */ true,
    OnlyTheOwnerChangesATopic: Effect.fn(function* ({ before }) {
      return before._tag !== "Active" || (yield* CurrentLearner).learnerId === before.learnerId;
    }),
    AnswersAreSealedForTheirLearner: ({ command, after }) => /* answer?.subject === learnerId */ true,
  },
  decide: {
    RecordCheck: Effect.fn(function* (t, cmd, { now }) {
      const me = yield* CurrentLearner;
      if (t._tag !== "Active" || t.learnerId !== me.learnerId) return yield* new NotYours();
      const skill = t.skills[cmd.skillId];
      if (!skill) return yield* new UnknownSkill({ skillId: cmd.skillId });
      const at = DateTime.toEpochMillis(now);
      const events: Array<CheckRecorded | LevelChanged | ReviewScheduled> = [
        new CheckRecorded({ ...cmd, learnerId: me.learnerId, atLevel: skill.level, by: me.clientId }),
      ];
      const recent = [...skill.recent, { atLevel: skill.level, passed: cmd.passed }].slice(-5);
      if (cmd.passed && skill.level < 5 && promotes(recent, skill.level) && prereqsAllow(t, skill, skill.level + 1))
        events.push(new LevelChanged({ skillId: cmd.skillId, from: skill.level, to: skill.level + 1, reason: "promotion" }));
      else if (!cmd.passed && skill.level > 0 && failedTwiceAt(recent, skill.level))
        events.push(new LevelChanged({ skillId: cmd.skillId, from: skill.level, to: skill.level - 1, reason: "demotion" }));
      events.push(new ReviewScheduled({ skillId: cmd.skillId, dueAt: nextReview(skill.review, cmd.passed, at) }));
      return events;
    }),
    // SetLevel: lower → ok; raise by 1 → only if promotes(recent, target-1); else NotSupportedByEvidence
  },
  evolve: { /* fold CheckRecorded into recent/review, LevelChanged into level, ReviewScheduled into review.dueAt */ },
  reply: { RecordCheck: (t, cmd) => ({ level: /* skill level */ 0, nextReviewAt: null }) },
}) {}

// Read side
export class TopicView extends Domain.View("TopicView", {
  from: [Topic], key: Topic, middleware: [Session], rejects: [NotYours],
  state: TopicViewState, initial: {...}, evolve: {...}, version: 1,
}) {}
export class LearnerTopics extends Domain.View("LearnerTopics", {
  from: [Topic], key: LearnerId, keyOf: { Topic: ({ event }) => event.learnerId /* needs learnerId on events */ },
  middleware: [Session], rejects: [NotYours], state: ..., initial: ..., evolve: { TopicCreated: ..., LevelChanged: ... },
}) {}
export class DueReviews extends Domain.View("DueReviews", {
  from: [Topic], key: LearnerId, keyOf: { Topic: ({ event, source }) => learnerOf(source.id) },
  middleware: [Session], rejects: [NotYours],
  state: Schema.Struct({ due: Schema.Record(Schema.String, Schema.Int) }), initial: { due: {} },
  evolve: { ReviewScheduled: (v, e, { source }) => ({ due: { ...v.due, [`${source.id}#${e.skillId}`]: e.dueAt } }) },
}) {}
const ownKey = Effect.fn(function* (request) {                        // validate for LearnerId-keyed views
  if (request.key !== (yield* CurrentLearner).learnerId) return yield* new NotYours();
});
export const TutorReads = Layer.mergeAll(LearnerTopics.toLayer(Effect.succeed(ownKey)), DueReviews.toLayer(Effect.succeed(ownKey)), /* TopicView by learnerOf(key) */);

// Erase
export class DeleteTopic extends Domain.Rewrite("DeleteTopic", { of: Topic, delete: true }) {}
export class EraseLearner extends Domain.Saga("EraseLearner", { key: LearnerId, input: {} }) {}
export const EraseLearnerLive = EraseLearner.toLayer(Effect.gen(function* () {
  const topics = yield* Topic; const lists = yield* LearnerTopics; const vault = yield* Domain.Vault; const auth = yield* AuthAccounts; // external system
  return Effect.fn(function* ({ key }) {
    const found = yield* Activity.make({ name: "find", success: Schema.Array(TopicId),
      execute: lists.get(key).pipe(Effect.map((v) => Object.keys(Option.getOrUndefined(v)?.topics ?? {}).map(TopicId.make)), Effect.orDie) });
    yield* Activity.make({ name: "shred-key", execute: vault.shred(key).pipe(Effect.orDie) });
    for (const id of found)
      yield* Activity.make({ name: `delete:${id}`, execute: topics.rewrite(id, new DeleteTopic()).pipe(Effect.flatMap(topics.rewritten), Effect.orDie) });
    yield* Activity.make({ name: "delete-auth-user", execute: auth.deleteUser(key) });  // Better Auth user, sessions, api keys, OAuth clients
  });
}));

export class TutorModel extends Domain.Model("Tutor", {
  aggregates: [Topic, StudySession],
  views: [TopicView, LearnerTopics, DueReviews],
  queries: [ExportLearner],
  sagas: [EraseLearner],
  rewrites: [DeleteTopic, DeleteSession],
}) {}

export class TutorApi extends Domain.Api("TutorApi", {
  model: TutorModel,
  commands: ["CreateTopic", "AddSkill", "RecordCheck", "SetLevel", "ObserveMisconception", "StartSession", "EndSession"],
  views: ["TopicView", "LearnerTopics", "DueReviews"],
  queries: ["ExportLearner"],
}) {}
```

```ts
// packages/server/src/Auth.ts — Better Auth with magic link + api keys (bearer first), OAuth provider later
export const Auth = BetterAuth({
  basePath: "/api/auth",
  plugins: [
    magicLink({ sendMagicLink: ({ email, url }) => sendMail(email, "Sign in to Tutor", url) }),  // not documented by Alchemy; passes through
    apiKey(),                                                    // used in examples/cloudflare-git-service
    // oauthProvider({...}) / mcp plugin for claude.ai connectors (PKCE + DCR) — verify Better Auth 1.7 API and D1 compatibility
  ],
});

// packages/server/src/Session.ts — one middleware for cookies (web), API keys and OAuth access tokens (MCP)
export const SessionLive = Layer.effect(Session, Effect.gen(function* () {
  const auth = yield* Auth;
  return (effect, { headers }) => Effect.gen(function* () {
    const bearer = bearerOf(headers);
    const caller = bearer
      ? yield* verifyBearer(auth, bearer)          // verifyApiKey → { referenceId, permissions } | OAuth token introspection → { sub, scope, client_id }
      : yield* cookieSession(auth, headers);       // auth.getSession(...) → scopes: ["tutor.read","tutor.write"]
    if (caller === null) return yield* new Unauthorized();
    return yield* Effect.provideService(effect, CurrentLearner, caller);
  }).pipe(Effect.provide(RuntimeContext.phantom));
}));
export const RequireWriteLive = Layer.succeed(RequireWrite, (effect) => Effect.gen(function* () {
  const me = yield* CurrentLearner;
  if (!me.scopes.includes("tutor.write")) return yield* new InsufficientScope({ needed: "tutor.write" });
  return yield* effect;
}));

// packages/server/src/Mcp.ts — hand-written tools with the tutor's own names, calling the Api in process
const RecordCheckTool = Tool.make("record_check", { description: "...", parameters: RecordCheckParams, success: RecordCheckResult, failure: TutorApi.rejections, failureMode: "return" });
const TutorTools = Toolkit.make(ListTopics, GetTopic, CreateTopic, RecordCheckTool, SetLevel, GetDueReviews /* ... */);
const TutorToolsLive = TutorTools.toLayer(Effect.gen(function* () {
  const tutor = yield* TutorApi.clientInProcess;                // per request on Workers (needs Scope)
  const headers = Effect.map(HttpServerRequest, (r) => r.headers);
  return {
    record_check: (p) => headers.pipe(Effect.flatMap((h) => tutor.RecordCheck(p, { headers: h, consistency: "strong" })), Effect.map((r) => r.reply)),
    get_due_reviews: () => /* tutor.DueReviews.get(me, { headers }) then filter dueAt <= now */ ...,
  };
}));
// Transport: McpServer.layerHttpRequestScoped({ path: "/mcp", protocols: [McpProtocol.v2026_07_28] }) on a Worker,
// or McpServer.layerHttp({ protocols: [McpProtocol.v2025_11_25] }) in a long-lived host (DO / container).
// Plus: /.well-known/oauth-protected-resource + 401 WWW-Authenticate challenge — build yourself.
```

```ts
// packages/server/src/TutorWorker.ts
const TutorLive = Layer.mergeAll(SessionLive, RequireWriteLive).pipe(
  Layer.provideMerge(TutorModel.layer(Layer.mergeAll(TutorReads, EraseLearnerLive, ExportLearnerLive))),
  Layer.provideMerge(Domain.VaultLive.pipe(Layer.provide(Layer.merge(Domain.HostKeyStore, DomainCloudflare.SecretKeyWrap(RootKey))))),
  Layer.provideMerge(AuthLive),
  Layer.provide(Layer.mergeAll(
    DomainCloudflare.layerDurableObjects({ jurisdiction: "eu", retention: { receipts: "30 days" } }),
    CloudflareD1(AuthDb), Cloudflare.SecretsStore.ReadSecretBinding,
  )),
);
// fetch: /api/auth/* → auth.fetch ; /mcp → mcp handler ; /api/* → api.fetch ; /api/export → ExportLearner
```

Tests: `Story.make(TutorModel, { layer, stub: [AuthAccounts] })` stories per rule (promotion after 3 passes,
demotion, prereq gate, SetLevel refusal, erase leaves nothing), plus `Verify.model(TutorModel, { apis: [TutorApi] })`
to prove `LevelsInRange`, `LevelRisesByAtMostOne`, `LevelRisesOnlyWithEvidence`, `OnlyTheOwnerChangesATopic`.

### 13.3 Where it fits well

- **Server-enforced level rules** are exactly what `decide` + proved `invariants/transitions` are for; an LLM
  (via MCP or the hosted agent) can only send intents (`RecordCheck`, `SetLevel`) and gets typed rejections.
- **Append-only evidence log** is native (event sourcing), with envelope `at`, `commandId`, idempotent retries
  (MCP clients retry), and per-key ordering.
- **Spaced review** maps to durable scheduled commands + a per-learner view; tests can move the clock.
- **GDPR**: Rewrite + Saga + Vault/crypto-shredding + EU jurisdiction is a rare, well-thought-out story, including
  a checklist of what a rewrite doesn't reach.
- **Live web UI**: views stream over WebSockets; Effect UI/Foldkit adapters give typed commands, cache, SSR.
- **Testing**: stories run the whole model in memory including policies/sagas and all interleavings.

### 13.4 Where it does not fit, or is too immature

1. **Churn**: Domain is ~6 weeks old with breaking changes every beta (beta.85 renamed clients/stories; beta.87:
   handlers-as-Layers, adapter moved packages, DO layout migration). Expect to rewrite glue on upgrades; pin exact
   versions; the deploy-time data migrations are a dependency on Alchemy's correctness.
2. **MCP is not claude.ai-connector-ready**: no OAuth/PRM/DCR, fixed tool names (`TutorApi_RecordCheck_send`, not
   `record_check`), every tool listed to every client (can't hide writes from `tutor.read` tokens — only reject on
   call), no elicitation. On Workers the request-scoped server requires sessionless protocol **2026-07-28**; whether
   claude.ai's connector client speaks it must be verified, otherwise host the MCP endpoint in a long-lived runtime
   (DO / container / Cluster runner) with `layerHttp` + `v2025_11_25`. Plan: own Toolkit + own OAuth (Better Auth
   provider plugin) + reuse only the Domain Api underneath.
3. **Better Auth gaps**: magic link and OAuth provider/MCP plugins are undocumented in Alchemy; they should pass
   through (`plugins: [...]`, migrations include plugin tables) but you own the integration and the D1
   "no interactive transactions" caveat (consider Neon/Hyperdrive Postgres for the auth DB if a plugin needs them).
   Better Auth 1.7 changed legacy OIDC/MCP tables.
4. **Effect UI adapter experimental** and `@effect/ui` unpublished (pkg.pr.new pin); known TestClock and
   optimistic-patch double-apply caveats. Foldkit adapter is the safer near-term choice, or plain Api client.
5. **Cross-learner/ad-hoc reads** need Projections to D1 + Queries (admin, analytics, "export everything").
   Export per learner also needs a deliberate Query (no built-in "dump this user").
6. **FSRS** (floats, `exp`/`pow`) can't be proved; keep it in an exported opaque function and store due times as
   integer epoch ms so level rules remain provable. Changing the scheduler = new events (`ReviewScheduled` carries
   the computed due date, so history stays readable) or bump view versions.
7. **Cost/latency model**: one DO per aggregate instance, per view key, per policy key; strong commands 100–400 ms
   and cold starts 1–2.5 s. Fine for a tutor's write rate, but a `strong` MCP `record_check` on a cold learner can
   take seconds. Per-topic aggregates keep history per DO small; very long-lived topics may need Compaction.
8. **Aggregate boundary choice**: prerequisites across *topics* can't be enforced inside a per-topic aggregate
   (would need a Decision or a per-learner aggregate). A single per-learner aggregate would serialize all of a
   learner's writes (fine for one learner) but grow history; per-topic is the docs' recommended shape.
9. **Erasure caveats**: receipts (with replies) are kept 30 days by default; traces/logs; emails sent; Better Auth
   tables are outside the model (delete via its API in the saga); D1 projections need `rewrite` handlers; stack
   state holds the Vault root key (`Alchemy.Random`) — protect it.
10. **Hosted agent via `@alchemy.run/ai`** depends on Pi/OpenCode harnesses and is also brand new; a direct Effect AI
    `LanguageModel` + `DomainAi.toToolkit(TutorApi, { headers })` (session headers of the learner) is simpler and
    keeps the same server-side rule enforcement.

### 13.5 Recommendation

Use `@alchemy.run/domain` as the core data/rules layer if the team accepts beta churn: it gives the evidence log,
rule enforcement with proofs, deadlines and a real erase story almost for free. Wrap it with **custom** MCP tools and
**custom** OAuth (Better Auth plugins), keep the MCP transport choice open until claude.ai protocol support is
confirmed, start with Better Auth `apiKey` bearer tokens, and use the Foldkit adapter (or Effect UI if accepting
experimental) for the web app. Keep PII sealed or out of events from day one, and set `jurisdiction: "eu"` at the
first deploy.
