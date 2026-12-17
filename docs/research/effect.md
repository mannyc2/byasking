# Effect and Effect UI for the hosted Socratic tutor

Research notes for the Effect slice (effect.website, ui.effect.website). Other threads cover Ratstack, Alchemy and general system design; they appear here only where they meet Effect.

Everything here was read from the published package sources (npm tarballs ship `src/` plus `ai-docs/`), the Effect-TS/ui repo on GitHub, and ui.effect.website pages. effect.website itself refused automated fetches, so its prose pages were not read; the package sources and the `ai-docs` examples they ship are the same material, written by the same team, and are newer.

Code sketches for the tutor live in `research/effect-sketches/` (8 files, about 530 lines). They type-check under `tsc --strict --exactOptionalPropertyTypes` against **effect 4.1.7**, and the 3 tests pass under Vitest 5.1.2. The Effect UI sketch in section 6 is **not** type-checked, because Effect UI is not on npm.

---

## 1. Key findings

1. **Effect 4 is the current line, and it reorganized everything.** effect 4.1.7 (released 2026-11-27) is the LTS line. HTTP, HttpApi, RPC, SQL, AI, MCP, Cluster, Workflow, Reactivity, Persistence, Crypto/JOSE, Observability, CLI and Testing now ship inside the single `effect` package as `effect/<namespace>` imports. Every satellite package (`@effect/sql-pg`, `@effect/ai-anthropic`, `@effect/platform-node`, `@effect/vitest`, `@effect/atom-react`, `@effect/opentelemetry`) moves in lockstep at 4.1.7. The old `@effect/platform 0.9x`, `@effect/ai 0.3x` and `@effect/sql 0.4x` packages are the v3 line, and most tutorials and most LLM training data describe v3. Expect generated code to be wrong unless the agent reads `node_modules/effect/AGENTS.md` and `ai-docs/`.
2. **Stability is explicit and uneven.** Core (`Effect`, `Layer`, `Schema`, `Context`, `Schedule`, `Stream`, `TestClock`, `Cron`, `JsonSchema`, `TxRef`) is marked `@stability stable`. **Every namespace module is `@stability unstable`**, which per the package's policy means breaking changes may land in minor releases. That covers http, http-api, sql, ai (including McpServer), cluster, workflow, persistence and reactivity. AgUi/AgUiServer are `experimental`. Pin exact versions and upgrade deliberately.
3. **effect/ai's McpServer is a complete MCP server, beyond basic tools/resources.** It offers:
   - transports: Streamable HTTP, request-scoped HTTP for serverless, and stdio
   - protocol revisions 2024-11-05 through 2026-07-28, negotiated per client
   - per-request auth middleware that provides typed services to tool handlers
   - per-request `visibility`, which hides tools from tokens without a scope
   - the SEP-2640 Skills extension (`McpServer.skill`), so the tutor's SKILL.md can be served as a real MCP skill
   - prompts, resources and templates, completions, elicitation, subscriptions, cache hints
   - an in-memory test client (`McpTest.makeClient`)
   - tool annotations (`Tool.Readonly`, `Destructive`, `Idempotent`), which map to MCP hints
   - a Tool's parameter Schema becomes its MCP `inputSchema`, so the 500-character text caps travel to clients as JSON Schema
4. **It has no OAuth authorization server.** You verify tokens yourself with `effect/jose` (`Jwt.verify`, remote JWKS) and serve the protected-resource metadata route yourself, or put a separate AS in front.
5. **Hosting risk for MCP on Cloudflare Workers.** `McpServer.layerHttpRequestScoped` (the serverless variant, one server per request) accepts only *sessionless* protocol revisions, which in 4.1.7 means **only 2026-07-28**. Clients that still speak 2025-11-25 or older need `layerHttp`, a long-lived server fiber with sessions. On Workers that means sessions live inside one isolate, so a Durable Object or a container is needed for affinity. Which revision Claude.ai, Claude Code, ChatGPT and Cursor speak today is the deciding fact, and it is an open question below.
6. **One Toolkit serves both the MCP server and the first-party agent.** `Toolkit.make(...)` plus `.toLayer(handlers)` is consumed by `McpServer.toolkit(...)` for external clients and by `LanguageModel.generateText({ toolkit })` / `Chat` for the hosted agent. The two can't drift apart. This is the biggest structural win for the tutor.
7. **Durable execution exists in two forms, and the choice is a hosting decision.** `effect/workflow` + `effect/cluster` (Workflow, Activity, DurableClock, DurableDeferred, compensation, ClusterCron, Singleton) needs a long-lived runner with SQL storage. `SingleRunner.layer({ runnerStorage: "sql" })` on the same Postgres makes this one process, not a cluster. On Workers, use the platform's own queues/workflows/cron through Alchemy instead.
8. **Effect UI is not React.** It is its own Elm-architecture renderer with schema-typed models and messages, built-in query cache and commands, SSR with hydration, a router, forms and a 53-component headless kit. It is a public preview, MIT, published only as pkg.pr.new snapshots (not npm), with a peer dependency on effect ^4.1.4. Ratstack itself uses it only for two pages and keeps Foldkit until it ships. The safe fallback is React + `@effect/atom-react` + `AtomHttpApi`, which are on npm at 4.1.7.
9. **The type system catches the auth wiring.** In the sketch, `Layer.Services<typeof Main>` for the whole MCP HTTP server is exactly `SqlClient | Tutor | Digest`. The per-request `CurrentLearner` that every tool needs is fully discharged by the auth middleware, and forgetting the middleware on a toolkit is a compile error, not a runtime 401 hole.
10. **Little real use for STM/Tx here.** The tutor's contention is between devices and clients writing the same learner row, which only the database can arbitrate (`SELECT … FOR UPDATE` in one transaction). In-process semaphores, Tx and STM don't help across instances. PubSub (domain events), Stream (SSE) and Schedule (retries) are where Effect's concurrency earns its keep.

---

## 2. Versions and maturity

| Area | Import | Version (2026-11-30) | Stability tag | Notes |
|---|---|---|---|---|
| Core: Effect, Layer, Context, Schema, Stream, Schedule, Config, DateTime | `effect` | 4.1.7 | mostly stable | LTS line. Needs TS 5.9+ (tsgo / TS 7 recommended), Node 22.19+, `strict` |
| HTTP server/client, router | `effect/http` | 4.1.7 | unstable | |
| HttpApi (typed API, OpenAPI, Scalar, client) | `effect/http-api` | 4.1.7 | unstable | |
| RPC | `effect/rpc` | 4.1.7 | unstable | McpServer is built on it (JSON-RPC serialization) |
| SQL core, Model, migrations | `effect/sql`, `effect/schema` (Model) | 4.1.7 | unstable | |
| Postgres driver | `@effect/sql-pg` | 4.1.7 | unstable | native wire protocol, LISTEN/NOTIFY, pg_dump schema dumps |
| PGlite (in-process Postgres for tests) | `@effect/sql-pglite` | 4.1.7 | unstable | |
| AI core, Tool, Toolkit, Chat, McpServer, McpClient, McpTest | `effect/ai` | 4.1.7 | unstable | AgUi/AgUiServer experimental |
| Anthropic provider | `@effect/ai-anthropic` | 4.1.7 | unstable | |
| Cluster | `effect/cluster` | 4.1.7 | unstable | |
| Workflow | `effect/workflow` | 4.1.7 | unstable | |
| Persistence (RateLimiter, PersistedQueue, KV, cache, CircuitBreaker) | `effect/persistence` | 4.1.7 | unstable | |
| Crypto, JOSE | `effect/crypto`, `effect/jose` | 4.1.7 | unstable | |
| Reactivity, Atom | `effect/reactivity`, `@effect/atom-react` | 4.1.7 | unstable | |
| Observability | `effect/observability`, `@effect/opentelemetry` | 4.1.7 | unstable | |
| Testing | `effect/testing`, `@effect/vitest` | 4.1.7 | TestClock stable | |
| Effect UI | `@effect/ui`, `@effect/ui-kit`, `ui-devtools`, `ui-opentui`, `ui-native` | snapshot only | preview / experimental | not on npm, peer effect ^4.1.4 |

Related ecosystem pins seen while researching: Alchemy 2.0.0-beta.87 ("Infrastructure as Effects") depends on effect ^4.1.4. Ratstack's repo pins effect 4.1.4 and uses TS 7 with `@effect/tsgo`. All three can share one Effect version.

## 3. v3 → v4 pitfalls (what generated code will get wrong)

| v3 | v4 |
|---|---|
| `Context.Tag`, `Effect.Service` | `Context.Service<Self, Shape>()("id")` with a static `layer` and `.of()` |
| `FiberRef` | `Context.Reference` (default-valued service) |
| `Either` | `Result` |
| `Effect.catchAll` / `catchSome` | `Effect.catch`, `catchTag`, `catchTags`, `catchReason(s)`, `unwrapReason` |
| `STM`, `TRef`, … | `Tx*` modules + `Effect.tx` |
| `Data.TaggedError` | `Schema.TaggedError<X>()("X", fields, { httpApiStatus })`, `Schema.Error` |
| `Effect.withSpan` around a function | `Effect.fn("name")(function*…, ...pipelineSteps)` (traced), `Effect.fnUntraced` |
| `@effect/platform`, `@effect/sql`, `@effect/ai`, `@effect/rpc` | `effect/http`, `effect/sql`, `effect/ai`, `effect/rpc` |
| Schema filters `Schema.between`, `maxLength` | `.check(Schema.isBetween({…}))`, `Schema.isMaxLength(n)`; `Schema.Literals([...])` |
| `Schema.Union(A, B)` | `Schema.Union([A, B])` |
| `Schedule.intersect` / `both` | gone. Use retry options `{ schedule, times, while }` or `Schedule.min/max` |
| `Option.fromNullable` | `Option.fromNullishOr` |
| `Cron.unsafeParse` | `Cron.parseUnsafe` |

Mitigation: pin the coding agent to `node_modules/effect/AGENTS.md`, `MIGRATION.md` and `ai-docs/src/**`. Run `@effect/tsgo` or `effect-tsrs` diagnostics in CI, as Ratstack does.

---

## 4. The advanced surface, area by area

Each entry gives real API names, how the tutor would use it, and caveats.

### 4.1 Services, Layers, dependency injection
- `Context.Service<Self, Shape>()("pkg/path/Name")` with a `static readonly layer` and `Name.of({...})`. `Name["Service"]` gives the shape type.
- `Layer.effect`, `Layer.succeed`, `Layer.provide`, `Layer.provideMerge`, `Layer.mergeAll`.
- `Layer.unwrap(effect)` picks the implementation at build time from Config. The sketch uses it for `SCHEDULER=ladder|fsrs`.
- `Layer.effectDiscard` + `Effect.forkScoped` run background loops tied to the app's lifetime, such as a NOTIFY listener.
- `Layer.launch`.
- **`LayerMap.Service`** gives keyed, lazily built, ref-counted resources with `idleTimeToLive`. The tutor uses it for one `AnthropicClient` per BYO-key learner, dropped after 10 idle minutes. `RcMap` is the lower-level primitive.
- `ManagedRuntime` embeds Effect in a non-Effect host. `NodeRuntime.runMain` handles signals and exit codes.
- `Layer.Services<typeof L>` is useful in CI as a type assertion that the top-level graph only needs infrastructure.

### 4.2 Schema
- **Branded ids:** `Schema.String.pipe(Schema.brand("LearnerId"))` so a SkillId can't be passed as a LearnerId. `Level = Schema.Int.check(Schema.isBetween({minimum:0, maximum:5})).pipe(Schema.brand("Level"))`.
- **Caps as data:** `Schema.String.check(Schema.isMaxLength(500)).annotate({ description })`. The same rule then reaches the MCP inputSchema, the HTTP API and the DB insert.
- **Transformations:** `decodeTo`/`encodeTo`, `withDecodingDefault`, `TaggedUnion`, `Opaque`, `Redacted`, `DateTimeUtc`, `NullOr`, `optionalKey`, `toCodecJson`.
- **Exports:** `Schema.toJsonSchemaDocument` (MCP tool schemas use it), `toStandardSchemaV1`, `toStandardJSONSchemaV1` (for interop with non-Effect validators).
- **`Model.Class` (effect/schema):** one field list yields `select / insert / update / json / jsonCreate / jsonUpdate` variants.
  - Helpers: `Model.UuidV4Insert`, `DateTimeInsert`, `DateTimeUpdate`, `FieldExcept`, `FieldOnly`, `Field`, `GeneratedByDb`, `Sensitive`, `JsonFromString`.
  - `X.insert.makeEffect({...})` fills ids and timestamps from Effect's Clock, so TestClock controls them.
- `effect/testing` `TestSchema` + `it.prop` generate arbitraries from schemas (fast-check under the hood).

### 4.3 Typed errors
- `Schema.TaggedError` classes per actionable case: `SkillNotFound`, `LevelChangeRefused { missing }`. They are yieldable (`return yield* new X(...)`).
- `Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })` at the service boundary keeps infrastructure failures out of domain signatures. The sketch does this as an `Effect.fn` pipeline step.
- "Reason" errors (`catchReason`, `unwrapReason`) model one error class with a `reason` union, e.g. `AiError.AiErrorReason`.
- MCP-facing errors extend `McpSchema.McpErrorBase` with a code in −32000…−32019. Tool failures are better returned as data with `failureMode: "return"`, so the model sees "refused: missing a teachback" and can act on it.

### 4.4 Resources and Scope
- `Effect.acquireRelease` and `Layer.effect` with scoped acquisition: pools, listeners and SSE streams close with their scope.
- `PgClient.listen(channel)` returns a scoped `Queue.Dequeue` that holds a connection until the scope closes.

### 4.5 Concurrency
- `Fiber`, `Effect.forkChild`/`forkScoped`, `Queue`, `PubSub`, `Deferred`, `Semaphore`, **`PartitionedSemaphore`** (per-key limits), `Tx*` + `Effect.tx` (STM replacement), `RequestResolver` (batching and dedup).
- In the tutor:
  - `PubSub<TutorEvent>` fans "check recorded" out to SSE, metrics and the agent.
  - `Stream.fromQueue(pg.listen(...))` carries cross-instance updates.
  - A per-learner `PartitionedSemaphore` would only matter for in-process LLM fan-out limits.
- **Caveat:** `SqlResolver` batches share the *first* caller's context. Never rely on a per-request tenant service inside a resolver; put `learner_id` in the request payload.

### 4.6 Schedule and retry
- `Effect.retry({ schedule: Schedule.exponential("50 millis").pipe(Schedule.jittered), times: 3, while: e => e._tag === "SqlError" })` retries transient failures only.
- `Schedule.spaced`, `fixed`, `fibonacci`, `cron`, `windowed`, `upTo`, `during`.
- `HttpClient.retryTransient` for outbound HTTP. Provider calls can also use `ExecutionPlan` (below).

### 4.7 Stream
- Use it for SSE to the web client, `LanguageModel.streamText` for token streaming, and Postgres NOTIFY to SSE.
- `Stream.unwrap`, `fromQueue`, `fromPubSub`, `mapEffect` with concurrency, `groupedWithin` for batching analytics writes.

### 4.8 HTTP server, client and HttpApi
- **Definition:** `HttpApi.make` / `HttpApiGroup` / `HttpApiEndpoint` with Schema payloads, path params and errors. Errors carry `httpApiStatus`. `HttpApiSchema.status`, `asNoContent`, `asText`. Ready-made `HttpApiError`s.
- **Security:** `HttpApiMiddleware.Service({ provides, requires, security, error, requiredForClient })`. `HttpApiSecurity.bearer`, `apiKey({ in: "header" | "query" | "cookie" })`, `basic`. The web app uses a cookie apiKey (session), and the MCP server uses bearer.
- **Server:** `HttpApiBuilder.group(...)` handlers and `HttpApiBuilder.layer(api, { openapiPath })`. `HttpApiScalar` serves the docs UI. `HttpRouter.serve`, `HttpRouter.toWebHandler` (Workers), `HttpRouter.middleware`, `provideRequest`.
- **Client:** `HttpApiClient.make(api, { transformClient })` derives a typed client, which Effect UI queries and the CLI can share. `HttpApiTest.groups` runs in-memory API tests.
- **Ratstack pattern:** `OpenApi.fromApi` projects a capability set into an HttpApi group.

### 4.9 SQL (Postgres)
- `PgClient.layerConfig({ url: Config.Redacted("DATABASE_URL"), maxConnections })` uses the native protocol. `listen`/`notify` give cross-instance push. `onAcquire` hooks run per connection. Pool timeouts are configurable.
- Migrations: `PgMigrator.layer({ loader: fromRecord | fromGlob | fromFileSystem })` runs at boot. It needs FileSystem/Path/ChildProcessSpawner from `@effect/platform-node`, because it can `pg_dump` a schema snapshot.
- Queries:
  - the `sql` tagged template, with `sql.insert`, `sql.in` and `sql.and` helpers
  - `SqlSchema.findAll`, `findOne` (fails with `NoSuchElementError`), `void`, `single`
  - `SqlModel.makeRepository(Model, { tableName, idColumn })` gives insert/update/findById/delete
  - `sql.withTransaction(eff)` (retry it whole, since each attempt is a fresh transaction)
- **Tutor patterns (sketch `repo.ts`):**
  - `record_check` runs as one transaction: `SELECT … FOR UPDATE` on the mastery row, insert the check, compute the next review, update mastery.
  - Row-level security: `set_config('app.learner_id', $1, true)` as the first statement inside each transaction, plus Postgres RLS policies. Cheap defense in depth against a missing `WHERE learner_id`.
  - Level rules are a pure function over evidence rows (`canRaise`), so the transactional part stays small.

### 4.10 RPC
- `effect/rpc` provides `Rpc.make`, `RpcGroup`, `RpcServer`, `RpcClient`, and serialization (JSON, NDJSON, JSON-RPC, MsgPack) over HTTP, WebSocket, workers or sockets. Cluster entities and McpServer are built on it.
- The tutor probably doesn't need its own RPC surface beyond HttpApi, unless the web client wants typed streaming (Effect UI also offers `AtomRpc`).

### 4.11 AI: models, tools, chat
- `LanguageModel.generateText` / `generateObject` (Schema-typed output) / `streamText`.
- Providers: `AnthropicClient.layer({ apiKey: Redacted })` or `layerConfig`, plus `FetchHttpClient.layer`. `AnthropicLanguageModel.model(id)` returns an `AiModel` you `Effect.provide`. `.captureRequirements` builds it once.
- `Tool.make(name, { description, parameters, success, failure, failureMode, dependencies })`:
  - annotations: `Tool.Readonly`, `Tool.Destructive`, `Tool.Idempotent`
  - `dependencies` declares per-call services (`CurrentLearner`)
  - `Toolkit.make(...)` with `.toLayer(Effect.gen(...))` for handlers
- `Chat.fromPrompt` / `Chat.fromJson`, `chat.generateText`, `chat.exportJson`, `chat.history`. History is serializable, so the hosted agent can persist conversations in Postgres.
- `ExecutionPlan` sets a provider fallback order and retries per step (e.g. try the BYO key, then the house key with a smaller model). `Telemetry` emits OpenTelemetry `gen_ai.*` spans.
- `McpClient` (with OAuth) lets the agent consume *other* MCP servers. Not needed for the tutor.
- `Skill` and `AgUi`/`AgUiServer` (experimental) implement the AG-UI protocol for streaming agent events to a UI.

### 4.12 McpServer in depth
- **Transports:**
  - `layerHttp` (Streamable HTTP, long-lived, sessions; options `allowedOrigins`, `allowSessionTermination`, `allowSubscriptions`, `cacheHints`, `extensions`, `registrations`)
  - `layerHttpRequestScoped` (serverless; sessionless revisions only; no elicitation or broadcasts)
  - `layerStdio` (Claude Desktop/Code local)
  - `layer` (bring your own)
- **Protocols:** `McpProtocol.v2026_07_28`, `v2025_11_25`, `v2025_06_18`, `v2025_03_26`, `v2024_11_05`. List several, and the client picks.
- **Registrations:** `McpServer.toolkit(tk, { content mappers })`, `prompt`, `resource` (static and templated, with completions), `skill` (SEP-2640, since 4.1.1, with supporting files), `elicit` (ask the user structured questions mid-tool), `clientCapabilities`.
- **Middleware:** `McpServer.middleware<{ provides: CurrentLearner }>()(fn | Effect<fn>)` receives headers, session id and request context. It is the only way to satisfy request-level dependencies. Failures must be `McpErrorBase` and go out as JSON-RPC errors. Local middleware runs inside global middleware.
- **Visibility:** `McpServer.visibility(() => Effect.map(CurrentLearner, me => me.scopes.has("tutor.write")))`. Hidden tools are absent from `tools/list` and fail as unregistered on call. Compose with `.combine(Auth)`. The sketch's test proves a read-only token lists only `get_due_reviews`.
- **Testing:** `McpTest.makeClient(registrations, { protocols })` gives an in-memory client with `listTools`, `callTool`, `readResource`, `subscribe`, `notifications`.
- **Auth:** there is no OAuth AS. Options: verify JWTs from an external AS with `effect/jose` (`Jwt.verify`, `Jwks.layerRemote`), and serve `/.well-known/oauth-protected-resource` from an HttpRouter route. Hash personal tokens with `effect/crypto` `Digest.sha256` (the sketch does this). Password hashing is `Password` (Argon2id/PBKDF2). Encryption of BYO keys at rest uses `Aead`.

### 4.13 Cluster and Workflow (durable execution)
- **Workflow:** `Workflow.make(tag, { payload, idempotencyKey, success, error, suspendedRetrySchedule })` with `.toLayer(handler)`, `.execute(payload, { discard })`, `.poll`, `.resume`.
- **Activity:** `Activity.make({ name, success, error, execute })` results are memoized on replay. Only completed activities are memoized, so side effects before a suspension can repeat; make them idempotent.
- **Durable primitives:**
  - `DurableClock.sleep({ name, duration })` persists sleeps longer than 60 s
  - `DurableDeferred` waits for an external signal, e.g. "learner answered"
  - `DurableQueue` is at-least-once
  - `Workflow.withCompensation` gives saga rollback
  - `WorkflowEngine.layerMemory` for tests
- **Cluster:** `Entity`/`Rpc` sharded actors, `Singleton`, `ClusterCron` (one run per cluster, not per replica), `ClusterWorkflowEngine.layer`, `SingleRunner.layer({ runnerStorage: "sql" })` (single process, messages and runner state in your SQL DB; needs `SqlClient` + `Digest`), `TestRunner`, plus HTTP and socket runners and K8s helpers for real clusters.
- **Tutor uses (sketch `workflows.ts`):**
  - `RetentionCheck`: a week after a level change, mark a review due. The idempotency key is the level-change id, so double triggers are harmless.
  - `DeleteAccount`: revoke tokens with compensation, then delete rows.
  - `DailyDigest`: a `ClusterCron` at 07:00.
  - Data export: a `DurableQueue` or `PersistedQueue`.
- **Caveat:** this needs a long-lived process. The design's scheduler doesn't strictly need workflows (due dates are just a column queried by time), so treat Workflow as optional. It is worth it for deletion/export sagas and delayed checks if the host is long-lived.

### 4.14 Persistence utilities
- `RateLimiter.consume({ key, limit, window, algorithm: "fixed-window" | "token-bucket", onExceeded: "fail" | "delay" })` with memory or Redis stores, plus adaptive limits. The tutor uses it for free-tier agent turns per learner and per-client MCP limits.
- Also `PersistedQueue` (memory, Redis, SQL), `KeyValueStore`, `PersistedCache`, `CircuitBreaker` (around the LLM provider).

### 4.15 Config
- `Config.String/Int/Literals/Redacted/URL/Duration/Port`, `Config.withDefault`, `Config.nested`, `Config.schema(codec)`. `Redacted` keeps secrets out of logs and traces.
- ConfigProvider can be swapped (env, JSON, Alchemy-provided bindings).

### 4.16 Observability
- `Effect.fn("Tutor.recordCheck")` creates a span per call for free. `Effect.annotateCurrentSpan`, `Metric.counter/histogram/gauge` (checks recorded, level changes, review latency, LLM tokens).
- Export with `effect/observability` (`Otlp.layer` / `layerFromConfig`, `PrometheusMetrics`) or `@effect/opentelemetry` `NodeSdk`. AI calls emit `gen_ai` semantic-convention spans.

### 4.17 Testing
- `@effect/vitest`: `it.effect` (TestClock and TestConsole provided), `it.live`, `it.prop` / `it.effect.prop` (schema-driven property tests), `layer(...)` shares a layer across a describe block.
- `TestClock.adjust("3 days")` makes the scheduler deterministic. In the sketch, an advanced clock plus the ladder gives an exact due date.
- In-memory stand-ins: `McpTest.makeClient`, `HttpApiTest.groups`, `WorkflowEngine.layerMemory`, `TestRunner`, `@effect/sql-pglite` (real Postgres semantics in-process), `RateLimiter.layerStoreMemory`.

### 4.18 Reactivity and Atom (if the frontend is React)
- `effect/reactivity`: `Reactivity` key invalidation, `Atom`, `AtomHttpApi` (atoms derived from an HttpApi client), `AtomRpc`, `Hydration`, `AsyncResult`.
- `@effect/atom-react` provides hooks (`useAtomValue`, `useAtomSet`, …). This is the fallback frontend stack if Effect UI isn't ready.

---

## 5. Effect UI (ui.effect.website)

**What it is:** its own renderer and component model, in an Elm architecture. It is not a React library.
- Packages: `@effect/ui` (+ `@effect/ui/html`), `@effect/ui-kit` (53 headless, unstyled, accessible components: dialog, menu, combobox, tabs, …), `@effect/ui-devtools` (which includes an MCP server for inspecting a running app), `@effect/ui-opentui` (terminal), `@effect/ui-native`.
- Zero third-party runtime dependencies, MIT, repo `Effect-TS/ui`.
- **Status:** public preview. It is distributed only as pkg.pr.new commit snapshots, not npm, with a peer dependency on `effect ^4.1.4`.

**Component model:**
- `Html.component({ name, props, model, message, events, queries }).make({ init, update, view, subscriptions })`.
- Props, model, messages and events are all Schemas, so the runtime can log, serialize, replay and hydrate them.
- Messages are `UiSchema.TaggedEnum` facts named in the past tense (`RequestedSave`, `SucceededSaveNote`).
- `update` slices take `$` (model + props + queries) and return the next model, or a step built with `$.evolve`, `$.combine`, `.run(Command.make(...))` or `$.send`.
- `view(h, model)` uses an `h.div.attr(...).on(...).children(...)` builder.

**Data:**
- `Query.Service({ args, success, error, staleTime, tags })` caches one entry per args. Its `toLayer` captures services, such as a typed HttpApi client.
- A component declares `queries: { due: { query: DueReviews, args: ... } }` and reads `h.queries.due` as an `AsyncResult`. Options include `debounce`, `queryMany` and `dropPrevious`.
- `Query.StreamService` gives server push: all watchers share one stream, each element replaces the value, and it closes after `idleTimeToLive`.
- `Query.InfiniteService` handles pagination.
- **Commands:** `Command.Service({ args, success, mode: "queue" | "switch" | "concurrent", group, invalidates, optimistic })` holds all I/O. `invalidates` returns query tags to refetch.
- The query cache never retries; the fetcher decides.

**Other features:**
- `Router`/`Route`; `Validation.make` forms with Schema fields (including `Schema.Redacted` for secrets such as a BYO API key); `UiAtom.share` / `family`.
- SSR: `@effect/ui/html/HtmlServerHttp` `layerHttp(App, { routes, budget, document })`, `HtmlServer.serializeState`, `HtmlHydrate`. The server ships query results with the page, and hydration has a fetch-free window.
- Testing: `Story` / `Scene` / `HtmlPlay` replay a message log (`Story.fromLog`).
- **No chart components.** Skill-level bars and the review heat strip would be hand-drawn SVG.

### Sketch (not type-checked; Effect UI isn't on npm)
```ts
import { Command, Query, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { Effect, Schema } from "effect"

// Queries call the typed client derived from the same HttpApi the server implements.
export class DueReviews extends Query.Service<DueReviews>()("tutor/DueReviews", {
  success: Schema.Array(SkillView), staleTime: "1 minute", tags: [ReviewsTag]
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const api = yield* TutorApiClient          // HttpApiClient.make(TutorApi)
    return () => api.reviews.due()
  }))
}

// Server push: the SSE stream fed by Postgres NOTIFY (repo.ts learnerUpdates).
export class LearnerLive extends Query.StreamService<LearnerLive>()("tutor/LearnerLive", {
  success: LearnerSnapshot
}) { static readonly layer = this.toLayer(Effect.gen(function*() { const sse = yield* LearnerSse; return () => sse.stream })) }

const TodayMessage = UiSchema.TaggedEnum({ ClickedStart: { skillId: SkillId }, SucceededStart: {} })

export class StartReview extends Command.Service<StartReview>()("tutor/StartReview", {
  args: { skillId: SkillId }, success: TodayMessage, mode: "switch", invalidates: () => [ReviewsTag]
}) { /* toLayer: POST /sessions, return TodayMessage.SucceededStart() */ }

export const TodayPage = Html.component({
  name: "TodayPage", props: Schema.Struct({}), model: Schema.Struct({}), message: TodayMessage,
  queries: { due: { query: DueReviews, args: () => ({}) } }
}).make({
  init: () => ({}),
  update: { ClickedStart: ($, m) => $.run(StartReview.make({ skillId: m.skillId })) },
  view: (h) => h.main.children(
    h.h1("Due today"),
    // h.queries.due is an AsyncResult: Initial | Success | Failure (with waiting flag)
    ...renderDue(h, h.queries.due)
  )
})
```

**Recommendation:** prototype the dashboard in Effect UI, because the query/command/stream model fits Today, Topic, Skill, History and Settings well, and SSR plus hydration is built in. Keep a React + `@effect/atom-react` fallback, because Effect UI's API can still move and there is no npm release. Both consume the same `HttpApiClient`, so switching costs only the view layer.

---

## 6. Mapping onto the tutor

```
                      ┌──────────── packages/domain ─────────────┐
                      │ branded ids, Level, FreeText(500), Model │
                      │ classes, TaggedErrors, canRaise (pure)   │
                      └───────┬───────────────┬──────────────────┘
                              │               │
   external MCP clients       │               │        web (Effect UI or React+Atom)
   (Claude, Code, etc.)       ▼               ▼              │ HttpApiClient
        │  Bearer/OAuth  ┌─────────┐   ┌────────────┐        │ cookie session
        └──────────────► │McpServer│   │  HttpApi   │ ◄──────┘  + SSE stream
                         │ toolkit │   │ + OpenAPI  │
                         │ skill   │   └─────┬──────┘
                         │ visibil.│         │
                         └────┬────┘         │
                  TutorTools (one Toolkit) ◄─┼──── TutorAgent (effect/ai Chat,
                              │              │      ClientMap per BYO key,
                              ▼              ▼      RateLimiter, ExecutionPlan)
                      ┌──────────────────────────┐
                      │ Tutor service (repo.ts)  │── PubSub<TutorEvent> → SSE/metrics
                      │ ReviewScheduler (ladder | │
                      │   fsrs via Layer.unwrap)  │
                      └────────────┬─────────────┘
                                   ▼
                      Postgres (PgClient, PgMigrator, RLS, LISTEN/NOTIFY)
                      + optional SingleRunner/Workflow storage in the same DB
```

| Tutor part (design doc) | Effect pieces | Sketch file |
|---|---|---|
| Domain: learners, topics, skills, mastery, checks, level rules 1–5, 500-char caps | Branded `Schema`, `Model.Class` variants, `Schema.TaggedError`, pure `canRaise` returning `Allowed \| Refused{missing}` | `domain.ts` |
| Scheduler: ladder 1/3/7/14/30/60, later ts-fsrs | `ReviewScheduler` service; `ladder`/`fsrs` layers chosen by `Layer.unwrap(Config.Literals(...))`; time from `DateTime.now` (Clock) | `scheduler.ts` |
| Data access | `PgClient.layerConfig`, `PgMigrator.fromRecord`, `SqlSchema.findOne/findAll`, `withTransaction` + `FOR UPDATE`, RLS via `set_config`, `Effect.retry` on `SqlError` only, `PubSub` events, `pg.listen` → `Stream` | `repo.ts` |
| Ten MCP tools | One `Toolkit`. `Tool.make` with `dependencies: [CurrentLearner]`, `failureMode: "return"` for domain refusals, and annotations | `tools.ts` |
| MCP server, auth (bearer → OAuth PKCE+DCR), scopes tutor.read/write | `McpServer.layerHttp` with two protocol revisions, `middleware<{provides: CurrentLearner}>` (SHA-256 token hash lookup; JWT via `effect/jose` later), `visibility` for write scope, `skill` + `prompt` for SKILL.md, `allowedOrigins` | `mcp.ts` |
| Hosted agent with BYO key | `TutorAgent` using `Chat.fromJson`/`exportJson` (persisted history), the same `TutorTools`, `LayerMap` `ClientMap` per learner key (Aead-encrypted at rest), `RateLimiter` free tier, model id from `Config` (default `claude-sonnet-5-5`, to confirm) | `agent.ts` |
| Background work (retention check, deletion, digest, export) | `Workflow` + `Activity` + `DurableClock.sleep("7 days")`, `withCompensation`, `ClusterCron`, `SingleRunner` on Postgres | `workflows.ts` |
| Frontend pages | Effect UI `Query.Service`, `Query.StreamService`, `Command.Service`, `Validation` forms, SSR + hydrate, hand-drawn SVG. Fallback: React + Atom | section 5 (unchecked) |
| Tests | `it.effect` + `TestClock`, `it.prop` on level rules, `McpTest.makeClient` visibility test with a fake `Tutor` layer | `tutor.test.ts` (3 passing) |
| Ops | `Effect.fn` spans everywhere, `Otlp.layer`, metrics, `gen_ai` telemetry | — |

### Excerpts

Level rule as data (domain.ts):
```ts
export const Level = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 })).pipe(Schema.brand("Level"))
export const FreeText = Schema.String.check(Schema.isMaxLength(500)).annotate({ description: "Short text, at most 500 characters" })
export const canRaise = (from: Level, evidence: ReadonlyArray<Evidence>, today: string): Decision => { /* 2 correct, 1 unprompted,
  L4 needs another day, L5 needs edge_case + teachback → Allowed | Refused { missing } */ }
```

Auth and scope gating for MCP (mcp.ts):
```ts
const Auth = McpServer.middleware<{ provides: CurrentLearner }>()(Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const digest = yield* Digest.Digest
  return (effect, { headers }) => Effect.gen(function*() {
    const header = headers["authorization"] ?? ""
    if (!header.startsWith("Bearer ")) return yield* new Unauthorized({ message: "Missing bearer token" })
    const hash = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(header.slice(7)))
    /* look up clients.token_hash → learner + scopes */
    return yield* Effect.provideService(effect, CurrentLearner, { id, scopes })
  })
}))
const CanWrite = McpServer.visibility(() => Effect.map(CurrentLearner, (me) => me.scopes.has("tutor.write")))

export const McpRegistrations = Layer.mergeAll(
  McpServer.toolkit(ReadTools).pipe(Layer.provide(Auth.layer)),
  McpServer.toolkit(WriteTools).pipe(Layer.provide(CanWrite.combine(Auth).layer)),
  McpServer.skill({ uri: "skill://tutor/socratic/SKILL.md", files: { "SKILL.md": SKILL_MD } }),
  McpServer.prompt({ name: "socratic_tutor", content: () => Effect.succeed(SKILL_MD) })
).pipe(Layer.provide(TutorToolsLive))

export const McpHttp = McpServer.layerHttp({ name: "socratic-tutor", version: "0.1.0", path: "/mcp",
  protocols: [McpProtocol.v2026_07_28, McpProtocol.v2025_11_25], allowedOrigins: [...], registrations: McpRegistrations })
// Layer.Services<typeof Main> === SqlClient | Tutor | Digest   (checked with tsc)
```

BYO-key clients as keyed resources (agent.ts):
```ts
export class ClientMap extends LayerMap.Service<ClientMap>()("tutor/ClientMap", {
  lookup: (learnerId: LearnerId) => Layer.unwrap(Effect.gen(function*() {
    const own = yield* (yield* KeyVault).anthropicKey(learnerId)
    return AnthropicClient.layer({ apiKey: own ?? (yield* Config.Redacted("ANTHROPIC_API_KEY")) })
  })).pipe(Layer.provide(FetchHttpClient.layer)),
  idleTimeToLive: "10 minutes"
}) {}
```

Durable retention check (workflows.ts):
```ts
export const RetentionCheck = Workflow.make("RetentionCheck", {
  payload: { learnerId: LearnerId, skillId: SkillId, levelChangeId: Schema.String },
  idempotencyKey: (p) => p.levelChangeId
})
export const RetentionCheckLive = RetentionCheck.toLayer(Effect.fn(function*(p) {
  yield* DurableClock.sleep({ name: "wait-a-week", duration: "7 days" })
  yield* Activity.make({ name: "MarkReviewDue", execute: /* idempotent UPDATE */ })
}))
```

Deterministic scheduler test (tutor.test.ts):
```ts
it.effect("third correct review is due in 7 days", () => Effect.gen(function*() {
  yield* TestClock.adjust("10 days")
  const next = yield* (yield* ReviewScheduler).next(mastery({ reps: 1 }), "correct")
  assert.strictEqual(DateTime.toEpochMillis(next.dueAt), (10 + 7) * 86_400_000)
}).pipe(Effect.provide(ReviewScheduler.ladder)))
```

---

## 7. Integration risks and decisions for the synthesis

1. **MCP transport vs. host.** This is the biggest decision.
   - **Long-lived host** (container or VM; Alchemy can deploy either): `layerHttp` with `[v2026_07_28, v2025_11_25]` serves every client. Cluster/Workflow work too.
   - **Cloudflare Workers:** `layerHttpRequestScoped` is the clean fit, but it speaks only 2026-07-28. If major clients are still on 2025-11-25, you need `layerHttp` via `HttpRouter.toWebHandler` inside a Durable Object (session affinity), which is what Cloudflare's own McpAgent does. This is inference from the docs, not tested.
2. **Durable work on Workers.** effect/workflow's engine wants a long-lived runner. On Workers use Cloudflare Queues, Workflows and Cron Triggers declared in Alchemy, and keep effect/workflow for a long-lived host. Ratstack's "Effect is not BEAM" guidance agrees: durability lives in storage. It answers at commit, dispatches off the request (`waitUntil` + an idempotency-keyed sweep), and keeps no module-level Deferred, Cache or Semaphore in Workers.
3. **Postgres from Workers.** `@effect/sql-pg` uses TCP sockets. On Workers that means Hyperdrive or a Postgres-compatible HTTP driver, and pooling semantics change. The other path is D1/SQLite (`@effect/sql-d1` exists in the ecosystem; not verified for 4.1.7 here). This affects the RLS and `FOR UPDATE` plan.
4. **Unstable namespaces.** Pin `effect` and every `@effect/*` package to one exact version (they release together). Budget an upgrade check per minor release.
5. **Effect UI preview.** No npm release. Keep the view layer thin over `HttpApiClient` so React + Atom is a drop-in fallback.
6. **OAuth.** McpServer won't do PKCE, DCR or CIMD for you. Pick an AS: a hosted IdP, Cloudflare's `workers-oauth-provider`, or Better Auth (which Ratstack uses). Verify tokens in the MCP middleware with `effect/jose`.
7. **LLM-generated code.** v3 idioms will creep in. Enforce the Effect language service diagnostics in CI and point agents at the shipped `AGENTS.md` and `ai-docs`.

## 8. Open questions

- Which MCP protocol revisions do Claude.ai custom connectors, Claude Code, ChatGPT and Cursor negotiate today? This decides `layerHttpRequestScoped` vs `layerHttp`. (The system-design thread has leads on the 2026-07-28 auth spec.)
- Hosting: Workers + Durable Objects vs. a long-lived container? (The Alchemy thread.)
- Does the tutor need effect/workflow at all, or is "due_at column + scheduled sweep" enough for v1? My view: a sweep is enough for M0–M2, and workflows are worth adding for deletion/export once the host is chosen.
- Which Claude model should the hosted agent default to? It is kept in `TUTOR_MODEL` config, so this is cheap to change.
- Is Effect UI's API stable enough by M3 (frontend), or do we start on React + Atom?

## 9. Sources

- npm tarballs, read in full where relevant: `effect@4.1.7` (`src/**`, `ai-docs/src/**`, `AGENTS.md`, `README.md`), `@effect/sql-pg@4.1.7`, `@effect/ai-anthropic@4.1.7`, `@effect/platform-node@4.1.7`, `@effect/vitest@4.1.7`, plus the version lists of the other `@effect/*` packages.
- `MIGRATION.md` in the Effect repo (raw.githubusercontent.com, Effect-TS/effect, v4 branch).
- Effect UI: github.com/Effect-TS/ui (README, packages' READMEs, `LLMS.md`, examples `10_counter`, `40_server-rendering`, `45_hydration`, notes fixtures), ui.effect.website pages (article.md). `/llms.txt` and `/docs` returned errors.
- Cross-reference: `research/ratstack.md` (Ratstack thread) for how Ratstack composes Effect, Effect UI and Alchemy.
- Type-checked sketches: `research/effect-sketches/` (tsc strict + exactOptionalPropertyTypes, effect 4.1.7, TS 5.9.3; `vitest run`: 3 passed).
