# Alchemy v2 — Cloudflare provider notes (for the hosted Socratic tutor design)

Source: Alchemy repo, shallow clone of `main` @ d0ca98f (2026-11-30), at
`$SCRATCH/src/alchemy` where `$SCRATCH=/tmp/claude-0/-home-user/1c9c3fc8-9c38-5d15-b377-bd63a5f0f8d8/scratchpad`.
Docs: `website/src/content/docs/cloudflare/**` (~25.6k lines MDX, ~100 pages). Source: `packages/cloudflare/src`, `packages/cloudflare-runtime/src`.
All snippets below are copied (lightly trimmed) from those files. Nothing was installed, run, or deployed.

Package names: `alchemy` (core: `Alchemy.Stack`, `Alchemy.makeCallback`, `RemovalPolicy`, `Output`...), `@alchemy.run/cloudflare`
(imported as `* as Cloudflare`), `@alchemy.run/test/Bun` for integ tests. Effect v4-style imports (`effect/http/HttpServerResponse`,
`effect/unstable/...`). Runs on Node 24.11.1+ or Bun.

---------------------------------------------------------------------------------------------------

## 0. Setup, accounts, tokens  (`setup.mdx`, `accounts-and-tokens.mdx`, `index.mdx`)

- Install: `alchemy@latest @alchemy.run/cloudflare@latest effect @effect/platform-bun @effect/platform-node`.
- Credentials live in **profiles** (`~/.alchemy/profiles.json`), not env vars: `alchemy profile edit --add Cloudflare`.
  Either **OAuth** (browser; must turn on "Account API Token Provisioning" under Sensitive scopes so Alchemy can mint
  scoped tokens) or paste an **API token**. `--profile prod` / `$ALCHEMY_PROFILE` selects. No `wrangler login` needed.
- CI (`CI=true`): reads `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` (or `CLOUDFLARE_API_KEY` + `CLOUDFLARE_EMAIL`).
- Recommended: one profile per account; prod in its own account. "A stage decides *what* you deploy, a profile decides *where*."
- Account-owned tokens as resources (good for CI secrets via the GitHub provider):

```ts
const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;
const token = yield* Cloudflare.ApiToken.AccountApiToken("ci-token", {
  policies: [{ effect: "allow",
    permissionGroups: ["Workers Scripts Write", "Workers KV Storage Write"],
    resources: { [`com.cloudflare.api.account.${accountId}`]: "*" } }],
});   // token.value is an Output
```
- Code running *off* Workers (Lambda, Container) reaching CF resources uses "HTTP bindings" that mint a narrow
  account-owned token per binding — this is why OAuth needs token provisioning.

Canonical Stack shape (every page uses this):

```ts
// alchemy.run.ts
import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import Worker from "./src/worker.ts";

export default Alchemy.Stack(
  "MyApp",
  { providers: Cloudflare.providers(), state: Cloudflare.state() },   // state stored in Cloudflare itself
  Effect.gen(function* () {
    const worker = yield* Worker;
    return { url: worker.url };
  }),
);
```

---------------------------------------------------------------------------------------------------

## 1. Worker resource  (`compute/workers.mdx`)

### 1.1 Declaration = Runtime (Resource that carries its code)
Two nested phases: the outer `Effect.gen` is the **Construction phase** (runs at deploy-plan time to discover bindings *and*
once per isolate at runtime to build layers); the returned object holds handlers (`fetch`, `queue`, `scheduled`, RPC methods...).

```ts
export default Cloudflare.Worker(
  "Worker",
  { main: import.meta.url },          // bundle THIS file's default export as the script (rolldown)
  Effect.gen(function* () {
    return { fetch: Effect.gen(function* () { return HttpServerResponse.text("Hello, world!"); }) };
  }),
);
```
- `main: import.meta.url` → Alchemy bundles the file with **rolldown** at deploy; Effect/Alchemy/cloud SDKs marked pure so
  unused code tree-shakes. `build.pure` for your own packages; `bundle: false` to upload a prebuilt bundle (e.g. OpenNext).
- Deploy enables `workers.dev` and outputs `worker.url`.

### 1.2 Bindings model (the core idea)
```ts
export const Uploads = Cloudflare.R2.Bucket("Uploads");            // resource declaration (can be in any module)

export default Cloudflare.Worker("Worker", { main: import.meta.url },
  Effect.gen(function* () {
    const bucket = yield* Cloudflare.R2.ReadWriteBucket(Uploads);  // Binding -> typed Effect client
    return {
      fetch: Effect.gen(function* () {
        const obj = yield* bucket.get("hello.txt");
        return obj ? HttpServerResponse.text(yield* obj.text())
                   : HttpServerResponse.text("Not found", { status: 404 });
      }).pipe(Effect.catchTag("R2Error", (e) =>
        Effect.succeed(HttpServerResponse.text(e.message, { status: 500 })))),
    };
  }).pipe(Effect.provide(Cloudflare.R2.ReadWriteBucketBinding)),   // Layer decides HOW: native r2_bucket binding
);
```
- Binding is declared *where used* → deploying the Worker deploys the wiring (no wrangler.toml env lists).
- Access level is in the name: `ReadBucket` / `WriteBucket` / `ReadWriteBucket` (least privilege, typed).
- Errors (`R2Error` etc.) are tagged and live in the Effect error channel.
- The `...Binding` Layer is the implementation choice (native Worker binding vs HTTP binding with a minted token when the
  same code runs on Lambda/Container). Blog post `blog/2026-04-30-bindings.md` explains.
- State handles like `DurableObjectState.storage.get` are "colored with `RuntimeContext`": you may *yield the handle* in the
  outer phase, but only *call* it inside handlers (type-enforced boundary).

### 1.3 Worker-to-Worker (schemaless typed RPC via service bindings)
```ts
export class Greeter extends Cloudflare.Worker<Greeter,
  { greet: (name: string) => Effect.Effect<string> }>()("Greeter") {}

export default Greeter.make({ main: import.meta.url },
  Effect.gen(function* () { return { greet: (name: string) => Effect.succeed(`Hello ${name}`) }; }));

// caller
const greeter = yield* Cloudflare.Workers.bindWorker(Greeter);   // service binding, never public internet
// cross-stack:
yield* Cloudflare.Workers.bindWorker(Cloudflare.Worker.ref(Greeter, { stack: "Greeter" }));
// self-binding uses ctx.exports loopback (no deployed binding)
```
- Importing the class pulls no runtime code (`.make()` marked pure, dropped from bundles that only bind).
- For untrusted external callers use Effect RPC (schema-validated) instead.

### 1.4 Static assets, routes, domains, URLs
```ts
{ main: import.meta.url, assets: { directory: "./public", runWorkerFirst: ["/api/*", "/admin/*"] } }
// assets-only worker: omit main; htmlHandling / notFoundHandling ("404-page", "single-page-application")
domain: { name: "example.com", aliases: ["www.example.com"], redirects: ["old.example.com"] }  // CF custom domains, zone must exist
routes: [{ pattern: "example.com/api/*", zoneName: "example.com" }]
workersDev: false            // or { enabled: false, previewsEnabled: true }
```
- `worker.urls` (most significant first), `worker.url === urls[0]`; under `alchemy dev` = localhost + LAN addresses.
  Pass `site.urls` as CORS allow-list via `env`.
- `_headers`, `_redirects`, `.assetsignore` honoured.
- `Cloudflare.Worker.URL` — injects the Worker's *own* public URL as a binding (custom domain first, else workers.dev; dev
  server URL under dev). Useful for OAuth issuer / magic-link base URLs:
```ts
const url = yield* Cloudflare.Worker.URL;               // construction
fetch: Effect.gen(function* () { const publicUrl = yield* url; ... })
// async form: env: { PUBLIC_URL: Cloudflare.Worker.URL }
```

### 1.5 Async (non-Effect) Workers + `InferEnv`
```ts
export const DB = Cloudflare.D1.Database("DB");
export const Worker = Cloudflare.Worker("Worker", { main: "./src/worker.ts", env: { Uploads, DB } });
export type WorkerEnv = Cloudflare.InferEnv<typeof Worker>;   // R2Bucket, D1Database, DurableObjectNamespace, string...
```
- Service bindings to named `WorkerEntrypoint` classes: `Cloudflare.WorkerEntrypoint<Api>(target, "Api")`; self:
  `Cloudflare.WorkerEntrypoint()`; mutual bindings via `Worker.ref("Dispatcher")` (avoids `DeclarationCycleError`).
- CAUTION (doc): `ctx.props` on entrypoint bindings is delivered in `alchemy dev` but **dropped on deployed Workers** (CF
  API binding schema lacks the field yet).
- This matters for the tutor: e.g. `@cloudflare/workers-oauth-provider` / `agents` McpAgent are plain-JS async Workers;
  they can be hosted as async Workers with `InferEnv`.

### 1.6 Config: compatibility, observability, tail, access, limits
```ts
compatibility: { flags: ["nodejs_compat"], date: "2026-08-31" },
observability: { logs: { enabled: true, invocationLogs: true, persist: true },
                 traces: { enabled: true, headSamplingRate: 1 } },   // obs ON by default (logs + invocation logs)
tailConsumers: [tail],  streamingTailConsumers: [...]
access: { policies: [{ decision: "allow", include: [{ emailDomain: "example.com" }] }] },
```
- Effect-native Workers should provide `Cloudflare.Telemetry()` rather than hand-setting traces: it enables traces and mirrors
  `Effect.withSpan` into the CF trace waterfall.
- Other props on the generated reference: `limits`, `placement`, `logpush`, `crons`, `tags`.

### 1.7 Lifecycle / scopes (important for DB pools)
- Constructor runs **once per isolate**; first event builds Layers, later events reuse.
- Each event gets a fresh `Scope` closed via `ctx.waitUntil` after the response → `Effect.addFinalizer` in a handler runs
  after response is sent. `Cloudflare.waitUntil(effect)` forks background work with full context.
- Streams/WebSocket upgrades transfer the request scope to the stream.
- **No isolate-teardown hook** → finalizers added in the constructor never run. Acquire pools/connections inside handlers.
  `Drizzle.Postgres` = one pool per event (see `/sql/effect-sql/lifecycle`).

### 1.8 Versions
- Every deploy = immutable version at 100% by default. `version: { traffic: 25 }`, `version.parent` (canary of another stage's
  Worker), `preview.of` (Preview). `Cloudflare.Workers.VersionMetadata()` binding → `{ id, tag, timestamp }`.
- `codeUpdateStrategy` governs DOs during deploys (see §4).

### 1.9 Code updates (`compute/code-updates.mdx`)
- Workers: each deploy = new isolates; construction re-runs. New version takes a few seconds to propagate (tests retry 1st req).
- DOs keep the code they started with. Idle DO hibernates after ~10s, evicted 70–140s if something blocks hibernation.
- Default `codeUpdateStrategy: { mode: "deferred", maxDelay: "5 minutes" }` (0–24h); `{ mode: "immediate" }` resets all objects
  (in-flight requests fail with "Durable Object reset because its code was updated"; storage kept).
- Strategy is sent per deploy, not stored; changing only it deploys nothing.
- Old and new code coexist → **ship new DO methods one deploy before calling them**; keep RPC args/returns backward-readable.
- Test stages: `Stack.useSync(({ stage }) => ({ main: import.meta.url, codeUpdateStrategy: stage === "prod" ? undefined : { mode: "immediate" } }))`.

### 1.10 Previews (`compute/previews.mdx`) and gradual deployments (`compute/gradual-deployments.mdx`)
```ts
const parent = yield* Cloudflare.Worker.ref("Api", { stage: "prod" });
const api = yield* Cloudflare.Worker("Api", { main: "./src/api.ts",
  preview: { of: parent, message: `PR #${process.env.PR_NUMBER}` } });   // https://<stage>-<worker>.<account>.workers.dev
// parent: domain: { name: "app.example.com", previews: true }  -> https://<preview-name>.app.example.com
```
- A Preview = named copy of a Worker with own URL, vars, secrets, bindings, and **isolated same-Worker DO/Container state**
  (deleted with the Preview). Bindings are whatever *this* Worker declares (point at staging or let PR stage create own D1/KV).
- Limits: service bindings from a Preview resolve to the bound Worker's **production** deployment; crons, queue consumers and
  production routes stay on production → for multi-Worker PR envs deploy a full stage. Preview URLs are public → `access.previews`.
- `version.parent` workers cannot host DO classes; Previews can. `preview` and `version.parent` are mutually exclusive.
- Decision table: PR w/ isolated DOs → `preview.of`; canary % → `version.parent`+`traffic`; gradual → `version.traffic`;
  inspect upload → `traffic: 0`; isolated infra → separate stage.
- Gradual: one stable + at most one canary; percentages *replace* not add; ramp from CI via env var; rollback = redeploy old code;
  `Cloudflare-Workers-Version-Overrides` header for smoke tests (needs `traffic >= 1`); `api.versionId` output.

### 1.11 Workers for Platforms & Worker Loader
- WfP (`compute/workers-for-platforms.mdx`; paid add-on): `Cloudflare.WorkersForPlatforms.DispatchNamespace("Customers", {name})`;
  user Worker via `Cloudflare.Worker("CustomerA", { namespace: namespace.name, script: "<esm>" })`; platform Worker
  `yield* Cloudflare.WorkersForPlatforms.Get(Customers)` + `GetBinding` → `dispatch.get(scriptName)` Fetcher.
- Worker Loader (`compute/worker-loader.mdx`): `yield* Cloudflare.WorkerLoader("LOADER")` (no layer needed);
  `loader.load({ compatibilityDate, mainModule, modules, globalOutbound: null })` runs code in a fresh sandboxed isolate;
  `loader.get("tenant-42", () => code)` reuses warm isolates; `worker.getEntrypoint<{...}>("api")` typed JSRPC.
  Relevance to tutor: sandbox for running learner-submitted code exercises (no network) — nice optional feature.

---------------------------------------------------------------------------------------------------

## 2. Durable Objects  (`compute/durable-objects.mdx`, `hibernatable-websockets.mdx`, `cross-worker-durable-object.mdx`)

### 2.1 Shape
```ts
export default class Counter extends Cloudflare.DurableObject<Counter>()(
  "Counter",
  Effect.gen(function* () {                       // outer: Construction (once per isolate; shares Worker's layer build)
    const state = yield* Cloudflare.DurableObjectState;
    return Effect.gen(function* () {              // inner: per-instance activation (re-runs after hibernation/eviction)
      let count = (yield* state.storage.get<number>("count")) ?? 0;
      return {                                    // every fn returning Effect/Stream = typed RPC method
        increment: () => Effect.gen(function* () { count += 1; yield* state.storage.put("count", count); return count; }),
        get: () => Effect.succeed(count),
        tick: (n: number) => Stream.iterate(0, (i) => i + 1).pipe(Stream.take(n), Stream.schedule(Schedule.spaced("100 millis"))),
      };
    });
  }),
) {}
// Worker: const counters = yield* Counter;  ...  yield* counters.getByName(name).increment();
```
- `yield* Counter` in a Worker's construction registers the binding *and* the DO `exports` metadata (new declarative CF
  `exports` flow, same as Wrangler ≥4.107; can't go back to legacy `migrations` once used).
- Storage is SQLite-backed by default ("Each DO instance has its own key/value storage, backed by SQLite").
- **Streams over RPC** are first-class (`HttpServerResponse.stream(stub.tick(n).pipe(Stream.encodeText))`).
- Schemaless RPC is "the recommended way to talk to a DO"; it serializes return values and strips class identity.
  `Cloudflare.RpcDurableObject` (schema-based, serves an Effect RPC group on DO fetch) remains for `Schema.Class` identity.
- `locationHint` (`wnam enam sam weur eeur apac oc afr me`) only at creation; `rooms.jurisdiction("eu").getByName(id)` for
  compliance (different object than without jurisdiction). Dev ignores both.
- Rename class: `className` (same binding) or `renamedFrom`; move host: `transferredFrom`. `RemovalPolicy.protect()` on the
  Worker blocks accidental class deletion (`ProtectedDurableObjectClassDeletion`).

### 2.2 SQL in a DO (SQLite) + migrations
```ts
Effect.gen(function* () {
  const migrations = yield* Cloudflare.SqlMigrations("./drizzle");     // load in outer
  return Effect.gen(function* () {
    yield* migrations.apply().pipe(Effect.orDie);                        // apply on each activation, before methods
    return {};
  });
});
// or Drizzle.DurableObject({ migrations, relations })  (see /sql/drizzle/migrations#durable-object-migrations)
```

### 2.3 Durable callbacks (alarm-backed, persisted job queue per object) — *key for spaced review*
```ts
return Effect.gen(function* () {
  const onSnapshot = yield* Alchemy.makeCallback("snapshot",
    Effect.fn(function* (payload: { revision: string; body: string }) {
      yield* state.storage.put(`revisions:${payload.revision}`, payload.body).pipe(Effect.orDie);
    }));
  return {
    save: Effect.fn(function* (revision: string, body: string) {
      yield* state.storage.transaction(Effect.gen(function* () {   // write + schedule commit atomically
        yield* state.storage.put("document", { revision, body });
        yield* onSnapshot.schedule(revision, { after: "30 seconds", payload: { revision, body } });  // or { at: Date }
      }));
    }),
  };
}).pipe(Effect.provide(Cloudflare.DurableObjectCallbacks));
```
- Jobs live in the object's SQLite, delivered via the object's single native alarm. `(callbackName, jobId)` identifies a job;
  re-scheduling replaces payload/time; `onSnapshot.cancel(id)`; `getStatus` → `{ scheduledAt, progress }`.
- Delivery **at least once**; handler error type must be `never`; a dying handler is redelivered (2s doubling → hourly, never
  dropped). Use idempotency keys for external effects (emails!). Payload must be JSON (no `Date`, `BigInt`).
- Register only in the **inner** Effect. Don't call `state.abort(..., { retryAlarm: false })`. Don't hand-set the native alarm
  while the scheduler owns work. Callback names + payload shapes are persisted contracts.
- Breaking-change note in docs: callbacks "are no longer built into Durable Objects" and `makeCallback` lost its retry option
  (provide `Cloudflare.DurableObjectCallbacks`). Legacy `scheduleEvent`/`processScheduledEvents` still supported. → API churn.

### 2.4 Hibernatable WebSockets
```ts
fetch: Effect.gen(function* () {
  const [response, socket] = yield* Cloudflare.upgrade({ tags: [`user:${userId}`] });  // 101 + Socket
  yield* socket.setAttachment(Session, { id, joinedAt });   // Schema-validated attachment (<=16 KiB), survives hibernation
  return response;
}),
webSocketMessage: Effect.fn(function* (socket: Cloudflare.WebSocket, message: string | ArrayBuffer) { ... }),
webSocketClose:   Effect.fn(function* (ws, code, reason) { ... yield* ws.close(code, reason); }),
webSocketError:   Effect.fn(function* (ws, error) { ... }),
// re-hydrate in inner effect: for (const s of yield* state.getWebSockets()) { yield* s.getAttachment(Session) ... }
// Worker forwards: return yield* rooms.getByName(id).fetch(request);
```
- `state.getWebSockets("role:admin")`, `state.getTags(ws)`; ≤10 tags/socket, ≤256 chars each.
- `WebSocketAttachmentError.reason` ∈ encode|decode|missing|read|write.
- Relevant to MCP: Streamable HTTP uses SSE not WS, but a per-session DO holding SSE streams/state is the same pattern.

### 2.5 Cross-worker DOs
```ts
// src/object.ts — class is a tagged identifier only; .make() is tree-shaken from consumers
export class Counter extends Cloudflare.DurableObject<Counter, {
  increment: () => Effect.Effect<number, never, RuntimeContext>; get: () => Effect.Effect<number, never, RuntimeContext>;
}>()("Counter") {}
export default Counter.make(Effect.gen(function* () { ... }));
// host:     export class WorkerA extends Cloudflare.Worker<WorkerA, {}, Counter>()("WorkerA") {}   // 3rd type arg = Deps
//           WorkerA.make({ main: import.meta.url }, Effect.gen(...).pipe(Effect.provide(CounterLive)))
// consumer: const counters = yield* Counter.from(WorkerA);    // emits binding with scriptName: "WorkerA"
// stack:    Effect.gen(...).pipe(Effect.provide(WorkerALive))
```
- Prefer `Counter.from(Self)` inside reusable Layers; a Worker can host its own isolated namespace of the same class.
- This lets the MCP Worker and the web-app Worker share a `Learner` DO namespace hosted by one of them.

---------------------------------------------------------------------------------------------------

## 3. Workflows

### 3.1 Native Cloudflare Workflows (`compute/workflows.mdx`)
```ts
export default class MyWorkflow extends Cloudflare.Workflow<MyWorkflow>()(
  "MyWorkflow",
  { schedules: ["0 * * * *"] },                         // optional native cron on the workflow (account cap: 100)
  Effect.gen(function* () {
    const kv = yield* Cloudflare.KV.ReadWriteNamespace(KV);     // bindings resolved in construction
    return Effect.fn(function* (input: { value: string }) {
      const greeted = yield* Cloudflare.Workflows.task("greet", Effect.succeed(`Hello, ${input.value}!`), {
        retries: { limit: 3, delay: "5 seconds", backoff: "exponential" }, timeout: "1 minute",
        rollback: ({ output }) => Effect.void });
      yield* Cloudflare.Workflows.sleep("cooldown", "30 seconds");            // sleepUntil("deadline", date)
      const approval = yield* Cloudflare.Workflows.waitForEvent<{ approved: boolean }>("approval",
        { type: "approval", timeout: "1 day" });
      return { received: input.value };
    });
  }),
) {}
// Worker: const workflow = yield* MyWorkflow; yield* workflow.create({ params: { value }, id?, retention? });
//         (yield* workflow.get(id)).status() / sendEvent / pause / resume / restart / terminate; createBatch([...])
```
- `Effect.fail` → CF step retry policy; `Effect.die/orDie` → terminal (`NonRetryableError`). Errors are privately encoded so
  `catchTag` survives replay; limits 16 KiB / 64 nesting levels for encoded failures.
- **All I/O inside `task`** (outside runs on every replay). Each task attempt gets a fresh scope (Drizzle.Postgres pool per attempt).
- Lifecycle events → Queue: `Cloudflare.Queues.Subscription("WorkflowEvents", { source: worker.env.MY_WORKFLOW, events:
  ["instance.completed","instance.errored"], queueId: queue.queueId })`.
- Async form: `env: { MY_WORKFLOW: Cloudflare.Workflow<{value:string}>("MyWorkflow", { className: "MyWorkflow" }) }`;
  `scriptName` to bind another script's workflow.

### 3.2 Effect workflows (`compute/effect-workflows.mdx`) — portable `effect/workflow`
```ts
export const Greet = Workflow.make("Greet", {
  payload: { id: Schema.String, name: Schema.String }, success: Schema.String,
  idempotencyKey: ({ id }) => id });
export const GreetLive = Workflows.layer(Greet, Effect.fn(function* ({ name }) {
  return yield* Activity.make({ name: "greet", success: Schema.String, execute: Effect.succeed(`hello ${name}`) });
}));
// Worker:
Effect.gen(function* () {
  const greet = yield* Workflows.RunWorkflow(Greet);          // only compiles where implemented
  return { fetch: Effect.gen(function* () { const run = yield* greet.start({ id: "g-1", name: "sam" }); ... }) };
}).pipe(Effect.provide(GreetLive.pipe(Layer.provideMerge(Cloudflare.Workflows.layerDurableObjectEngine()))))
// or Cloudflare.Workflows.NativeEngine (runs on CF Workflows; shows in dashboard)
```
- Engines: **DO engine** (one DO per run named by execution id; journal in its SQLite; each wake = one durable alarm callback;
  `{ jurisdiction: "eu" }` option) or **NativeEngine** (CF Workflows; step limits, ≤1 year waits).
- `DurableClock.sleep({ name, duration })` (≤1 min sleeps in-memory unless `inMemoryThreshold: 0`), `DurableDeferred.make/await`
  + `run.signal(Approval, value)`, `withCompensation`, `run.interrupt`, `run.status` (NotStarted|Running|Completed|Failed|
  Interrupted|Died). Same code runs on AWS Lambda or in-memory in tests. Works under `alchemy dev` (local workerd DOs).

---------------------------------------------------------------------------------------------------

## 4. Queues (`messaging/queues.mdx`) and Cron (`messaging/cron.mdx`)
```ts
export const Jobs = Cloudflare.Queues.Queue("Jobs");
// producer
const jobs = yield* Cloudflare.Queues.WriteQueue(Jobs);   // .send(body) / .sendBatch(≤100)    + Provide WriteQueueBinding
// consumer (construction phase registers it as the queue consumer at deploy)
const jobsQ = yield* Jobs;
yield* Cloudflare.Queues.consumeQueueMessages<Job>(jobsQ,
  { batchSize: 25, maxWaitTime: "5 seconds", maxRetries: 3, retryDelay: "30 seconds", deadLetterQueue: deadLetters },
  (messages) => Stream.runForEach(messages, (m) => Effect.log(m.body.key)));
// .pipe(Effect.provide(Cloudflare.Queues.EventSourceLive))
// QueueSink: Stream.run(yield* Cloudflare.Queues.QueueSink(Enriched))   (+ QueueSinkBinding)
```
- At-least-once, batch ack on success / retry all on failure (per-message ack/retry available). DLQ not alerted → consume it.
- `Queues.Subscription` routes CF platform events (Workflow instances, Worker builds, R2/KV account-wide...) to a Queue.

Cron:
```ts
yield* Cloudflare.Workers.cron("0 12 * * *", (controller) => Effect.log(`scheduled at ${controller.scheduledTime}`));
yield* Cloudflare.Workers.cron("*/5 * * * *", () => syncFeeds);    // one call per schedule, dispatch by controller.cron
// .pipe(Effect.provide(Cloudflare.Workers.CronEventSourceLive))
// async workers: { main, crons: ["0 12 * * *"] }; output: worker.crons
```
- Failing cron handler is swallowed by the event source (log it yourself). Min granularity 1 minute.

---------------------------------------------------------------------------------------------------

## 5. Storage: KV, R2 (+presign), D1 (+Drizzle), Hyperdrive (+Postgres), shared/branched DBs

### 5.1 KV (`data/kv.mdx`)
```ts
export const Cache = Cloudflare.KV.Namespace("Cache");             // named app+stage+id → per-stage isolation
const kv = yield* Cloudflare.KV.ReadWriteNamespace(Cache);         // + Cloudflare.KV.ReadWriteNamespaceBinding
yield* kv.put(`session:${id}`, token, { expirationTtl: 3600, metadata: { userId } });
const { value, metadata } = yield* kv.getWithMetadata<{ userId: string }>(`session:${id}`);
const cfg = yield* kv.get<Config>("config", "json");  const page = yield* kv.list({ prefix: "session:" });
```
- Eventually consistent (~1 min). Errors: `NamespaceError`. Read/Write/ReadWrite access levels; `*NamespaceBinding` (native)
  vs `*NamespaceHttp` (CF API + minted token, for off-Workers code). Min TTL 60s.
- Tutor use: OAuth client registrations / short-lived auth codes / magic-link tokens are OK-ish in KV but its eventual
  consistency makes one-shot codes racy → prefer D1/DO for single-use tokens.

### 5.2 R2 (`data/r2.mdx`, `data/r2-presigned-urls.mdx`)
```ts
export const Uploads = Cloudflare.R2.Bucket("Uploads", {
  cors: [{ allowedMethods: ["GET","PUT"], allowedOrigins: ["https://app.example.com"], allowedHeaders: ["content-type"] }],
  // locationHint, jurisdiction: "eu", domains: [{ name: "assets.example.com" }], publicAccess, lifecycleRules, forceDestroy
});
const presignPut = yield* Cloudflare.R2.PresignPutObject(Uploads);   // + Layer.mergeAll(PresignPutObjectToken, PresignGetObjectToken)
const url = yield* presignPut({ key, contentType: "image/png", expiresIn: 300 });   // default 900s, max 7 days
```
- Presign deployed: Alchemy mints a bucket-scoped API token; URLs at `https://{accountId}.r2.cloudflarestorage.com`. Dev: local
  endpoint `http://localhost:{port}/cdn-cgi/local/r2/s3` (rejects expired/tampered; ignores CORS → CORS bugs show only deployed).
- Async workers: `env: { UPLOADS_S3: Cloudflare.R2.S3Credentials(Uploads, { access: "write" }) }` → JSON secret for aws4fetch.
- No presigned POST. Store keys not URLs. Full bucket destroy fails unless `forceDestroy`; `RemovalPolicy.retain()`.
- `Alchemy.remote()` on a bucket → use real R2 in dev.

### 5.3 D1 (`data/d1.mdx`, `data/d1-drizzle.mdx`)
```ts
export const Database = Cloudflare.D1.Database("Database", {
  migrations: "./migrations",            // .sql files applied on deploy, numeric order; tracked in __alchemy_migrations
  readReplication: { mode: "auto" },     // optional; read-your-writes via sessions API through `raw`
  // primaryLocationHint: "weur", jurisdiction
});
const db = yield* Cloudflare.D1.QueryDatabase(Database);           // + Cloudflare.D1.QueryDatabaseBinding
yield* db.prepare("SELECT * FROM users WHERE id = ?").bind(1).all();   // first/run/batch
const sql = yield* SQL.D1(db);       // from "@alchemy.run/cloudflare/D1/SQL" — implements Effect SqlClient
const users = yield* sql`SELECT * FROM users WHERE id = ${id}`;
const orm = yield* Drizzle.D1(db);   // @alchemy.run/drizzle, drizzle-orm@1.0.0-rc.5, @effect/sql-d1
```
- 10 GB cap per DB; design is "many small databases" (per app/tenant/user). Picks up wrangler/drizzle-kit migration state.
- **No interactive transactions or streaming queries on D1** — only `batch` (atomic). Drizzle migrations: commit
  `drizzle-kit generate` output, D1 applies on deploy. Local dev uses local D1 (workerd).

### 5.4 Hyperdrive → external Postgres (`data/hyperdrive.mdx`, `data/drizzle.mdx`)
```ts
// providers: Layer.mergeAll(Cloudflare.providers(), Neon.providers())   (or Planetscale.providers())
export const Db = Effect.gen(function* () {
  const project = yield* Neon.Project("app-db", { region: "aws-us-east-1" });
  const branch  = yield* Neon.Branch("app-branch", { project /*, migrations: "./migrations" or Drizzle.Schema */ });
  return { project, branch };
});
export const Hyperdrive = Effect.gen(function* () {
  const { branch } = yield* Db;
  return yield* Cloudflare.Hyperdrive.Connection("app-hyperdrive", {
    origin: branch.origin,          // DIRECT endpoint (Hyperdrive pools)
    dev: branch.pooledOrigin,       // alchemy dev creates NO Hyperdrive; worker connects straight to DB → use provider pooler
  });
});
// Worker (needs compatibility.flags: ["nodejs_compat"] for pg socket/tls):
const hd = yield* Cloudflare.Hyperdrive.Connect(Hyperdrive);      // + Cloudflare.Hyperdrive.ConnectBinding
const sql = yield* SQL.Postgres({ url: hd.connectionString });    // @alchemy.run/sql/Postgres (@effect/sql-pg)
const db  = yield* Drizzle.Postgres(hd.connectionString);         // pool opened lazily per request scope, closed after
```
- Origins are typed Outputs `{ scheme, host, port, database, user, password }` — Neon `branch.origin/pooledOrigin`,
  PlanetScale `role.origin/pooledOrigin` (PSBouncer 6432), MySQL `password.origin`.
- MySQL in workerd: prepared statements & eval parsers auto-disabled.
- Off-Worker consumers (CI, containers, psql) should use the provider pooled URI (`branch.pooledConnectionUri`).
- Private DB (`data/hyperdrive-private-database.mdx`): `Cloudflare.Tunnel.Tunnel` + `cloudflared` (e.g. ECS Fargate) +
  `Cloudflare.Connectivity.DirectoryService({ type: "tcp" ... })` (Workers VPC service) + Hyperdrive `origin` with `serviceId`.
  Hyperdrive connects at creation → whole path must be live first; Workers VPC only trusts public CAs/Origin CA (RDS CA → verify off).

### 5.5 Shared DB across stages / branch per PR (`data/shared-database.mdx`, `data/branch-from-shared-database.mdx`)
```ts
export const NeonDb = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack;
  const schema = yield* Drizzle.Schema("app-schema", { schema: "./src/schema.ts", out: "./migrations" });
  const project = stage.startsWith("pr-")
    ? yield* Neon.Project.ref("app-db", { stage: "staging" })        // typed ref resolved from staging state at plan time
    : yield* Neon.Project("app-db", { region: "aws-us-east-1" });
  const branch = yield* Neon.Branch("app-branch", { project, migrations: schema });   // copy-on-write per stage
  return { project, branch, schema };
});
```
- `Resource.ref(id, { stage?, stack? })`; `InvalidReferenceError` if staging not deployed. PlanetScale variant uses
  `staging-${stage}` for per-PR parallel staging. Destroying PR stage deletes only branch.
- This is the clean story for **Postgres + PR previews** (Neon branch per PR + Hyperdrive per PR + Worker per PR).
  D1 has no equivalent branching — each stage gets its own empty D1 and replays migrations.

## 6. Secrets (`security/secrets-env.mdx`, `security/secrets-store.mdx`)
```ts
const apiKey = yield* Config.Redacted("API_KEY");   // in construction: read from env at deploy, bound as secret_text, read from binding at runtime
// Stack-level secret source per stage:
secrets: ({ stage }) => stage === "prod" ? Doppler.Secrets({ project: "my-app", config: "prd" }) : Alchemy.Secrets.DotEnv(),
// Infra-minted token persisted in state (32 hex bytes; .text is Redacted):
export const AuthTokenValue = Random("AuthTokenValue");
// Account-level Secrets Store (rotate without redeploy, shared across Workers):
export const Store = Cloudflare.SecretsStore.Store("AuthSecrets");
export const AuthToken = Effect.gen(function* () {
  return yield* Cloudflare.SecretsStore.Secret("AuthToken", { store: yield* Store, value: (yield* AuthTokenValue).text });
});
const authToken = yield* Cloudflare.SecretsStore.ReadSecret(AuthToken);   // + ReadSecretBinding; handler: const t = yield* authToken
```
- Async env routing: `Redacted<string>` → `secret_text`, `string` → `plain_text`, else `json`.
- **One Secrets Store per account** → provider *adopts* existing store, never deletes it on destroy.
- Footgun called out: template-literal on a `Redacted` yields `"<redacted>"` — always `Redacted.value(...)`.
- Reads fail with typed `SecretError`.

## 7. Edge security: Access, Turnstile, Rate limiting

### Access (`security/access.mdx`) — Zero Trust login wall (staff/admin only, not learner auth)
```ts
{ main: import.meta.url,
  access: { policies: [{ decision: "allow", include: [{ emailDomain: "example.com" }], sessionDuration: "12h" }] },
  dev: { access: { aud: "dev", identity: { email: "dev@example.com" } } } }      // dev stub, inert on deploy
// handler:
const access = yield* Cloudflare.Access.Context;   // undefined if not via Access
const identity = yield* access.getIdentity();       // email, groups, idp, device posture, service-token
// shared app: export const TeamOnly = Cloudflare.Access.Application("TeamOnly", { type: "self_hosted", policies: [...] }); access: TeamOnly
```
- Covers custom domains, routes, workers.dev, version preview URLs; `access.previews` default on.
- Tutor use: put `admin.*`/ops dashboards and preview deployments behind Access; NOT for learners (they use magic link).

### Turnstile (`security/turnstile.mdx`)
```ts
const widget = yield* Cloudflare.Turnstile.Widget("SignupForm", { domains: ["example.com"], mode: "managed" });
widget.sitekey  // public output;   widget.secret  // Redacted<string>, pass to Worker env
```
- **No runtime binding** — you POST to `https://challenges.cloudflare.com/turnstile/v0/siteverify` yourself. Mutations in place
  keep keys. Tutor use: protect the magic-link request form and the OAuth `/register` (DCR) endpoint from abuse.

### Rate limiting (`compute/rate-limiting.mdx`)
```ts
const throttle = yield* Cloudflare.RateLimit("THROTTLE", { namespaceId: 1001, simple: { limit: 10, period: 60 } }); // period 10|60
const { success } = yield* throttle.limit({ key: ip });     // + Cloudflare.Workers.RateLimitBinding; RateLimitError typed
```
- No cloud resource; config ships with the binding. Approximate, per-location → for exact quotas use a DO counter.
- Tutor use: per-IP limit on magic-link sends, per-token limit on MCP tool calls, per-learner limit on hosted-agent turns
  (exact per-learner token budget belongs in the learner DO / DB).

## 8. Observability: Analytics Engine, tracing, Axiom

- **Analytics Engine** (`observability/analytics-engine.mdx`): `Cloudflare.AnalyticsEngine.Dataset("Events", { dataset:
  "app_events" })` (pure config, materialized on first write); `yield* Cloudflare.AnalyticsEngine.WriteDataset(Events)` +
  `WriteDatasetBinding` → `writeDataPoint({ indexes: [acct], blobs: ["signup"], doubles: [1] })`; `DatasetError`.
  Query later with SQL. Good for tool-call counts, review completion, LLM token usage per learner.
- **Workers tracing** (`observability/workers-tracing.mdx`): provide `Cloudflare.Telemetry({ headSamplingRate?, persist? })`.
  Requires `compatibility.date >= 2026-07-28` (deploy *fails* if older — deliberate). Effect spans nest with CF auto-instrumented
  fetch/KV/R2/D1 spans; scalar annotations forwarded; `effect.exit` attribute. Single Tracer: when combined with
  `Axiom.Telemetry`, omit Axiom `traces` (logs/metrics still flow). Dev: no deploy-time effect.
- **Axiom** (`observability/axiom-observability.mdx`): `Axiom.Dataset` per signal (kind immutable), `Axiom.ApiToken` with
  `datasetCapabilities` (token captured once into state → state is sensitive), `Axiom.Telemetry({ token, logs, metrics, traces })`
  layer on the Worker; or account-level `ObservabilityDestination` (Logpush OTLP push) to export the CF waterfall.

## 9. AI: Workers AI, AI Gateway, effect-ai (`ai/effect-ai.mdx`, `ai/ai-gateway.mdx`, `ai/workers-ai.mdx`)
```ts
// Anthropic direct via @effect/ai-anthropic (pattern from docs, shown with OpenAI):
const apiKey = yield* Config.Redacted("ANTHROPIC_API_KEY");        // bound as secret_text
const languageModel = AnthropicLanguageModel.layer({ model: "..." }).pipe(
  Layer.provide(AnthropicClient.layer({ apiKey })), Layer.provide(FetchHttpClient.layer));
fetch: Effect.gen(function* () { const r = yield* LanguageModel.generateText({ prompt }); ... }).pipe(Effect.provide(languageModel))

// Workers AI native:  const ai = yield* Cloudflare.Workers.AI(); ai.model({ model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" })  + AIBinding
// AI Gateway:          const gw = yield* Cloudflare.AI.QueryGateway(Gateway); gw.model({...})  + QueryGatewayBinding
//   Gateway props: cacheTtl, cacheInvalidateOnUpdate, rateLimitingInterval/Limit/Technique: "sliding", collectLogs, authentication
```
- Chat history: `Chat.layerPersisted` over `Cloudflare.AI.DurableObjectChatPersistence` (bytes in `state.storage`, one DO per
  session; source `packages/cloudflare/src/AI/DurableObjectChatPersistence.ts` prefixes keys `${storeId}:${k}`).
- **Source-only (not in the docs):** BYOK on AI Gateway — `Cloudflare.AI.ProviderKey({ gatewayId, providerSlug: "anthropic",
  store, value })` / `Cloudflare.AI.GatewayProvider` (`packages/cloudflare/src/AI/ProviderKey.ts`, `GatewayProvider.ts`). The
  provider key lives in Secrets Store scoped `ai_gateway`, named `{gatewayId}_{providerSlug}_{alias}`, "never bound into the
  Worker runtime"; gateway must have `storeId`. Every prop change replaces (no update API). `QueryGatewayClient` exposes
  `getUrl(provider)`, `run(...)`, `getLog/patchLog`, `raw`, `id`, `model(...)` — but `.model()` is documented only for Workers AI
  models; using Anthropic through the gateway with @effect/ai-anthropic would mean pointing `AnthropicClient` at `getUrl("anthropic")`
  (undocumented — verify). Also `GatewayDynamicRouting.ts` exists.

## 10. Email (relevant to magic links) (`email/index.mdx`, `email/send-and-receive.mdx`)
```ts
export const Email = Cloudflare.Email.SendEmail("Email", { /* destinationAddress | allowedDestinationAddresses | allowedSenderAddresses */ });
const email = yield* Cloudflare.Email.Send(Email);              // + Cloudflare.Email.SendBinding
yield* email.send({ from: "bot@example.com", to, subject, text });   // SendEmailError typed; sendRaw / raw
```
- Requires `Cloudflare.Email.Routing` on the zone. **Docs state `to:` must be a verified destination on the account** →
  the documented `send_email` path cannot email arbitrary learners. `Cloudflare.Email.SendingSubdomain` (Cloudflare Email
  Service sender domain, `previewEnabled`, onboarding post-2026-07-02) exists in source/docs, but docs don't say it lifts the
  verified-recipient restriction. → For magic links, plan on a transactional provider (Resend/Postmark/SES via HTTP + Config.Redacted)
  unless CF Email Service sending to arbitrary recipients is verified separately. Local dev writes `.eml` files to
  `.alchemy/local/email` — great for testing magic-link flows.

---------------------------------------------------------------------------------------------------

## 11. Serving APIs from a Worker (`apis/effect-http-api.mdx`, `apis/effect-rpc.mdx`, `apis/schemaless-rpc.mdx`)

Three "modalities": **Effect HttpApi** (REST, trust boundary, any client), **Effect RPC** (procedures, typed Effect client,
trust boundary), **Schemaless RPC** (internal Worker↔Worker/DO, zero runtime validation).

### 11.1 Effect HttpApi on a Worker
```ts
// shared, importable by clients
export class Task extends Schema.Class<Task>("Task")({ id: Schema.String, title: Schema.String, completed: Schema.Boolean }) {}
export class TaskNotFound extends Schema.TaggedError<TaskNotFound>()("TaskNotFound", { id: Schema.String }, { httpApiStatus: 404 }) {}
const getTask = HttpApiEndpoint.get("getTask", "/:id", { params: TaskParams, success: Task, error: TaskNotFound });
export class TasksGroup extends HttpApiGroup.make("Tasks").add(getTask).add(createTask) {}
export class TaskApi extends HttpApi.make("TaskApi").add(TasksGroup) {}

// worker
const HttpPlatformStub = Layer.succeed(HttpPlatform.HttpPlatform, {     // no FileSystem in isolates
  fileResponse: () => Effect.die("not supported"), fileWebResponse: () => Effect.die("not supported") });
export default Cloudflare.Worker("Worker", { main: import.meta.url },
  Effect.gen(function* () {
    const tasks = yield* Cloudflare.R2.ReadWriteBucket(Tasks);
    const tasksGroup = HttpApiBuilder.group(TaskApi, "Tasks", (h) => h.handle("getTask", ({ params }) => ...).handle(...));
    return {
      fetch: yield* HttpRouter.toHttpEffect(                               // built once per isolate at boot
        HttpApiBuilder.layer(TaskApi).pipe(
          Layer.provide(tasksGroup),
          Layer.provide([Etag.layer, HttpPlatformStub, Path.layer]),
          Layer.provide(HttpRouter.cors({ allowedOrigins: ["*"], allowedMethods: ["GET","POST","OPTIONS"], allowedHeaders: ["Content-Type"] })))),
    };
  }).pipe(Effect.provide(Cloudflare.R2.ReadWriteBucketBinding)));
// client: const client = yield* HttpApiClient.make(TaskApi, { baseUrl });  client.Tasks.getTask({ params: { id } })
```
- Construction phase runs at plan time AND runtime → only pure construction (bindings, building layers), never per-request work.
- Invalid payloads → automatic 400 with structured errors. Binding errors not in the endpoint error set → `Effect.orDie` → 500.
- **HttpApi inside a DO**: DO returns `{ fetch: yield* HttpRouter.toHttpEffect(HttpApiBuilder.layer(TaskDOApi)...) }` and the Worker
  uses `HttpApiClient.makeWith(TaskDOApi, { baseUrl: "http://localhost", httpClient: Cloudflare.toHttpClient(tasksDO.getByName(id)) })`
  — typed client whose calls are DO fetches. (Pattern for per-session MCP handling inside a DO.)
- Gap: nothing in these docs about auth middleware (bearer tokens, OAuth) — that is Effect `HttpApiMiddleware` territory.

### 11.2 Effect RPC
```ts
fetch: RpcServer.toHttpEffect(TaskRpcs).pipe(Effect.provide(Layer.mergeAll(handlersLayer, RpcSerialization.layerNdjson)))
// sugar:
export default class Worker extends Cloudflare.RpcWorker<Worker>()("Worker", { main: import.meta.url, schema: TaskRpcs },
  Effect.gen(function* () { return RpcServer.toHttpEffect(TaskRpcs).pipe(Effect.provide(Layer.mergeAll(handlers, RpcSerialization.layerNdjson))); }));
const tasks = yield* Cloudflare.RpcWorker.bind(TaskWorker);        // typed client over service binding (Proxy defers per-request)
// DO:
export default class Counter extends Cloudflare.RpcDurableObject<Counter>()("Counter", { schema: CounterRpcs },
  Effect.gen(function* () { const state = yield* Cloudflare.DurableObjectState;
    return Effect.gen(function* () { return CounterRpcs.toLayer({ setTitle: ({ title }) => state.storage.put("title", title), ... }); }); }));
// Worker forwards browser connections: return yield* counters.fetch(name, request);   (HTTP or WS upgrade)
// Browser: RpcWebSocketClient.layer(CounterClient, CounterRpcs, "wss://example.com/counters/alice")  (@alchemy.run/cloudflare/Workers/RpcWebSocketClient, browser-safe)
```
- Returning the handler *Layer* from an RpcDurableObject enables **both HTTP (NDJSON) and hibernating WebSocket RPC (JSON)**.
- Hibernation: idle sockets survive; Alchemy restores metadata from attachments + heartbeats. In-flight calls/streams are **not
  replayed** — socket closes with 1012; no resumable subscriptions. Serializer change detection is content-type only.
- Security note from docs: authenticate and authorize the name *before* `counters.fetch(name, request)`; derive the DO name
  from the authenticated user. Knowing the URL must not grant access.
- Full-stack example: `frontend/full-stack-tanstack-rpc-drizzle.mdx` (TanStack + AtomRpc client + RpcWorker + Drizzle/Hyperdrive;
  notes Hyperdrive caches reads 60s by default!).

### 11.3 Schemaless RPC
- Any non-`fetch` function member returning Effect/Stream is remotely callable; class instance type is the interface. Return
  values are serialized (class identity lost). Async consumers: `Cloudflare.toRpcAsync<Backend>(env.BACKEND)` (from
  `@alchemy.run/cloudflare/Bridge`) decodes error envelopes (throws) and stream envelopes.
- "Zero runtime validation by design" → never at a trust boundary.

---------------------------------------------------------------------------------------------------

## 12. Frontends (`frontend/effect-ui.mdx` read fully; `frontends.mdx`, `vite.mdx`, `vite-spa.mdx`, `tanstack-start.mdx`, `static-site.mdx`)

Family `Cloudflare.Website.*` (Vite, Foldkit, EffectUI, Astro, Nextjs, Vinext, Nuxt, SvelteKit, Waku, Octane, StaticSite). Each
builds programmatically and returns a plain `Worker` (so `domain`, `env`, `compatibility`, `assets` all apply). Builds are memoized
by content-hashing non-gitignored inputs + lockfile (`memo: { include: [...] }`). No wrangler.json. Alchemy appends its own Vite
plugin `@alchemy.run/cloudflare-runtime/vite` — **incompatible with `@cloudflare/vite-plugin` (remove it)**.

### 12.1 Effect UI (`Cloudflare.Website.EffectUI`) — full read
- Install `@alchemy.run/frontend-frameworks` (dev dep; loaded at deploy time from `/effect-ui`). **"Effect UI is in public preview and
  isn't on npm yet"** — install a snapshot build of `@effect/ui` per its README.
- Modes decided by the app's `vite.config.ts`: browser-only SPA (no plugin), SSR (`HtmlServerVite.plugin` + `serverOutDir`),
  SSG (plugin without `serverOutDir`), hybrid (SSR + `prerender` list).
```ts
// vite.config.ts (SSR)
import { plugin as htmlServer } from "@effect/ui/html/HtmlServerVite";
export default defineConfig({ build: { outDir: "dist/client" },
  plugins: [htmlServer({ entry: "/src/entry.server.ts", serverOutDir: "dist/server" })] });

// src/entry.server.ts — default export is a Layer adding routes to HttpRouter
/// <reference types="@effect/ui/html/HtmlServerViteDocument" />
import { layerHttp } from "@effect/ui/html/HtmlServerHttp";
import { document } from "virtual:@effect/ui/document";
export default layerHttp(App, { routes: AppRoute, document });
export const prerender = ["/about", "/404"];

// src/entry.client.ts — hydrate
const Main = HtmlHydrate.hydrate(App, Router.props(AppRoute), document.getElementById("app")!,
  JSON.parse(document.getElementById("state")!.textContent!)).pipe(Layer.provide(BrowserRouter.layer({ routes: AppRoute })));
Layer.launch(Main).pipe(Effect.runFork);
```
- `index.html` marks `<!--app-html-->`. Server output must not overlap client output.
- **Bindings in Effect UI server code are read the async way**: `Effect.promise(() => import("cloudflare:workers"))` then
  `(env as WebsiteEnv).GREETINGS.get(...)` — imported lazily because prerendering imports the server entry in Node. Prerendered
  pages can't read bindings. i.e. *no* Alchemy Effect-native bindings (`yield* Cloudflare.KV.ReadNamespace(...)`) inside Effect UI SSR
  — it's the `env` + `InferEnv` style:
```ts
export const Greetings = Cloudflare.KV.Namespace("Greetings");
export const Website = Cloudflare.Website.EffectUI("Website", { env: { GREETINGS: Greetings } /*, rootDir: "applications/web" */ });
export type WebsiteEnv = Cloudflare.InferEnv<typeof Website>;
// extra API routes: export default Layer.mergeAll(HttpRouter.add("GET", "/api/greeting", ...), layerHttp(App, {...}))
```
- Asset routing: GET/HEAD serve client assets + prerendered pages first; everything else hits the Worker. Browser-only →
  `notFoundHandling: "single-page-application"`; SSG w/o server → `404.html`. Override via `assets`.
- `VITE_`-prefixed `env` keys are inlined into `import.meta.env` (e.g. `VITE_API_URL: backend.url.as<string>()`); never put
  secrets there or in SSR state.
- Custom `main` (browser-only app + edge routes via `env.ASSETS.fetch`) — cannot combine with `HtmlServerVite.plugin`.
- Dev: `alchemy dev` runs Vite dev server with the Worker in workerd; every page renders on request; same bindings.
  `dev: { host, port, strictPort }` for multi-app stacks.
- Source: `packages/cloudflare/src/Website/EffectUI.ts`; build target `packages/frontend-frameworks/src/effect-ui/cloudflare.ts`
  (wraps `virtual:@effect/ui/server` handler in a generated `virtual:alchemy/effect-ui-worker` with a `fetch` default export).
  Also `effect-ui/aws.ts` and `node.ts` targets exist → same app could be hosted on Lambda/Node.
- Implication for the tutor: the Effect UI web app can call the backend either (a) via `/api/*` routes in its own HttpRouter
  layer, (b) via a service binding to the API Worker (`env: { API: ApiWorker }` + `toRpcAsync`, or an RpcWorker), or
  (c) directly from the browser to the API Worker with `HttpApiClient`/`RpcClient` (CORS via `worker.urls`).

### 12.2 Vite / SPA / TanStack Start / StaticSite (brief)
- `Cloudflare.Website.Vite("Website", { env: { BUCKET: Bucket, BACKEND: Backend }, dev: { port: 3000 } })` — pure-Vite apps
  (React SPA, TanStack Start React/Solid, React Router incl. RSC, Vue, SolidStart). `index.html` must be at `rootDir`.
- vite-spa shows three ways to reach an Effect backend Worker: raw binding, `env.BACKEND.fetch`, `toRpcAsync<Backend>(env.BACKEND)`.
- TanStack Start reads bindings via `cloudflare:workers` env in server functions.
- `StaticSite` runs any build command (Zola/Hugo) and deploys the dir; can put a custom Worker in front.
- Inconsistency: `vite.mdx` "Local dev" says bindings "point at the **real** cloud resources, so there is no emulation fidelity
  gap", while `local-development.mdx` says websites' bindings hit local simulators and "no cloud resources". Treat
  local-development.mdx (newer, more specific) as authoritative; confirm before relying on it.

---------------------------------------------------------------------------------------------------

## 13. Local development (`local-development.mdx`, tutorial part-4)
- `alchemy dev` runs Workers in **workerd** (pinned exact version) driven by Alchemy's **own** runtime package
  `@alchemy.run/cloudflare-runtime` (`/core` local runtime, `/rolldown`, `/vite` plugins). It is a port that tracks miniflare /
  workers-shared / workflows-shared at a pinned workers-sdk commit (`packages/cloudflare-runtime/README.md`) — **not** a
  dependency on miniflare or wrangler. Miniflare-compatible routes (`/cdn-cgi/handler/scheduled`, `/cdn-cgi/handler/email`).
- Hot reload in ms; local resource ids are `dev:`-prefixed ("proof no cloud call ran"); debugger attachable.
- Emulated: Workers, DOs (incl. SQLite), KV, R2 (+S3 endpoint for presign), D1 (`migrations`/`importFiles` applied every reconcile),
  Queues (batching/retry/DLQ), Hyperdrive (**connects directly to your DB** — so dev needs a reachable Postgres; use `dev:` pooled
  origin), Workflows (real step semantics), Containers (Docker, FUSE ok), Secrets Store (seeded with real values), Websites (framework
  dev servers + HMR). Also email (.eml), Browser Rendering (local headless Chrome), Images (sharp), Stream, tail consumers,
  secret_key, Access stub, cron on real schedule.
- Not emulated (e.g. Vectorize, DNS records) → deployed to real cloud into your personal stage automatically.
- `Alchemy.remote()` per resource/scope opts out of emulation (hybrid: real queue + local worker). Switching local↔live =
  replacement. Location hints & jurisdictions ignored in dev. `Worker.URL`/`worker.urls` = localhost.
- Tests: `Test.make({ providers, dev: true })` runs `deploy(Stack)` against local simulators (Bun & Vitest adapters).

## 14. Tutorial shape (parts 1–6) — canonical end-to-end
1. Stack + `Cloudflare.state()` (state store = a Worker + DO in your account, auth token & encryption key in Secrets Store,
   bootstrapped once per account; alt `State.localState()` → `.alchemy/`) + R2 Bucket, deploy.
2. Worker binding the bucket (`ReadWriteBucket` + `ReadWriteBucketBinding`), GET/PUT, R2Error handling.
3. Integ tests: `@alchemy.run/test/Bun` `Test.make({ providers, state })`, `beforeAll(deploy(Stack))`, `afterAll(destroy(Stack))` on CI,
   `forceDestroy` on buckets.
4. `alchemy dev`, `Test.make({ dev: true })`, toggle from CI.
5. CI/CD: separate GitHub stack mints `Cloudflare.ApiToken.AccountApiToken("CIToken", { policies: [...Workers Scripts Write,
   D1 Write, Queues Write, Secrets Store Write, ...] })` and pushes it into GitHub secrets (GitHub provider); workflow sets
   `STAGE = pr-<n> | prod | branch`, deploys on push/PR, destroys on PR close, PR preview comments; optional separate test/prod accounts.
6. Observability: Axiom datasets + ingest token + `Axiom.Telemetry`, custom spans, logs with context.

## 15. Other bits worth knowing (brief)
- **Containers** (`compute/containers.mdx`, `run-a-container.mdx`, `container-lifecycle.mdx`): typed container class paired with a
  DO (`schedulingPolicy: "durable_object"`); image from `main` (bundled Effect program), `context` (Dockerfile) or `image`;
  one container at a time per DO; local Docker in dev. Overkill for the tutor unless running learner code with real toolchains
  (Worker Loader is the lighter sandbox for JS).
- **Access MCP Server / MCP Portal** resources exist in source (`packages/cloudflare/src/Access/McpServer.ts`, `McpPortal.ts`):
  Cloudflare Zero Trust MCP gateway that fronts an upstream MCP server (auth types `oauth | bearer | unauthenticated`, capability
  overrides). Enterprise/team-oriented; not documented in the Cloudflare docs section. Not a substitute for implementing OAuth
  in the tutor, but could front it for an org customer.
- **Worker props** in source (`packages/cloudflare/src/Workers/Worker.ts`): `limits` (CF `PutScriptRequest.limits`, e.g. cpu ms),
  `placement` (smart placement / region), `version.affinity: { cookie: "session_id", ip: true }` (sticky canary via a Transform Rule
  setting `Cloudflare-Workers-Version-Key`; needs a domain/route), `entrypoints`, `cache`, `logpush`, `tags`, `rules`.
  DO class `storage?: "sqlite" | "legacy-kv"` default `"sqlite"`.
- **Workers Cache** (`compute/cache.mdx`), **TCP sockets** (`compute/tcp.mdx`), **Browser rendering**, **Pipelines/Iceberg/K2/Artifacts**,
  **Tunnel**, **federated APIs** exist — not needed for the tutor's v1.
- Versions: everything is `2.0.0-beta.87` (blog posts up to beta-87, 2026-11-12). Expect API churn (e.g. DO callbacks change).

## 16. Gaps, warnings, experimental flags (collected)
1. **Whole framework is beta** (`2.0.0-beta.87`); docs include migration notes for breaking changes (DO callbacks no longer built-in,
   `makeCallback` lost retry options; Workers `exports` flow can't be reverted; older Alchemy can't redeploy after upgrade).
2. **Effect UI**: public preview, not on npm; snapshot install. SSR server code uses `cloudflare:workers` env (no Effect-native
   bindings); prerendered pages can't read bindings; custom `main` can't combine with `HtmlServerVite.plugin`.
3. `ctx.props` on entrypoint bindings dropped on deploy (CF API lacks the field), works only in dev.
4. Previews: service bindings resolve to the target's *production* deployment; crons/queue consumers stay on production; Preview URLs public.
5. D1: no interactive transactions/streaming; 10 GB cap; no branch-per-PR (only fresh DB per stage).
6. Hyperdrive in dev is bypassed (direct DB connection) — needs reachable DB + pooled `dev` origin; Hyperdrive caches reads 60s by default.
7. KV eventual consistency (~60s) and ≥60s TTL.
8. Rate-limit binding is approximate & per-location; periods only 10 or 60 s.
9. Turnstile has no runtime binding (manual siteverify).
10. Cron failures swallowed silently by the event source; 1-minute granularity; Workflow schedules capped at 100/account.
11. Workflows: all I/O must be inside `task`; error encoding limits 16 KiB/64 levels; payload/result serialization rules.
12. DO callbacks: at-least-once, JSON-only payloads, persisted names/shapes are contracts, don't touch native alarm.
13. WebSocket RPC: in-flight calls not replayed across hibernation/reset (close 1012); attachments ≤16 KiB; ≤10 tags/socket.
14. Telemetry: compat date ≥ 2026-07-28 required (deploy fails otherwise); single Tracer (Cloudflare wins over Axiom traces);
    CF dashboard doesn't show span status yet.
15. Email `send_email`: only verified destinations per docs → not usable for magic links to arbitrary users without verification.
16. Secrets Store: one per account, adopted and never deleted; `Redacted` template-literal footgun.
17. AI Gateway `.model()` documented only for Workers AI models; BYOK (`ProviderKey`/`GatewayProvider`) is source-only, every change
    replaces; using Anthropic through the gateway with @effect/ai-anthropic is undocumented.
18. Workers for Platforms is a paid add-on. Python Workers open beta.
19. Doc inconsistency: vite.mdx says dev bindings hit real cloud; local-development.mdx says local simulators.
20. No first-party docs anywhere in the Cloudflare section about MCP servers, OAuth 2.1 / DCR, or user auth — all to be built with
    Effect HttpApi (+ middleware) or by hosting `@cloudflare/workers-oauth-provider` / `agents` (McpAgent) as an async Worker.

---------------------------------------------------------------------------------------------------

## 17. Mapping to the tutor

Target components: data store (skill maps, append-only evidence log, spaced-review schedule) · remote MCP server (Streamable HTTP,
bearer first, then OAuth 2.1 + PKCE + DCR for claude.ai connectors) · web app on same data (Effect UI) · due-review scheduler ·
optional hosted agent (Anthropic API) · magic-link sign-in.

### 17.1 Topology (one Stack, stages `dev_<me>` / `pr-<n>` / `staging` / `prod`, prod in its own account/profile)
```
                  ┌────────────── Cloudflare account ───────────────────────────────────────────┐
claude.ai ──MCP──▶│ McpWorker (Effect, HttpApi)  /mcp  /.well-known/*  /oauth/{authorize,token,register}
                  │     │ bearer/OAuth verify → learnerId                                       │
browser ─────────▶│ Web (Cloudflare.Website.EffectUI, SSR)  /  /api/* (HttpRouter layer)        │
                  │     │ service binding / RpcWorker.bind                                      │
                  │  ┌──▼──────────────────────────────┐                                        │
                  │  │ Core/Api Worker (hosts DOs)     │── Hyperdrive ──▶ Postgres (Neon/PS)    │
                  │  │  Learner DO (1 per learner)     │      or D1 (alt)                       │
                  │  │   - review callbacks (alarms)   │                                        │
                  │  └──┬──────────────────────────────┘                                        │
                  │     ├─ Queue "notifications" → consumer → email provider (magic link, digests)│
                  │     ├─ Effect workflow (DO engine) for multi-step agent/study sessions      │
                  │     ├─ AI Gateway (+BYOK Anthropic key in Secrets Store) / Config.Redacted  │
                  │     ├─ KV (OAuth client metadata cache, public JWKS), R2 (exports, uploads) │
                  │     └─ Analytics Engine (usage), Telemetry()+Axiom, RateLimit bindings      │
                  └──────────────────────────────────────────────────────────────────────────────┘
```

### 17.2 Store: D1 vs Hyperdrive → Postgres
- **Recommendation: Postgres (Neon) via Hyperdrive as the system of record**, with `Drizzle.Postgres(hd.connectionString)`.
  Reasons: the evidence log is append-only and grows unbounded across all learners (D1 10 GB cap per DB pushes you to sharding);
  interactive transactions (D1 has only `batch`); analytics/reporting SQL; Neon branch-per-PR via `Neon.Project.ref(...,{stage:"staging"})`
  + `Neon.Branch` gives real PR previews with data (D1 can't branch); and the DB stays portable if MCP ever runs off Cloudflare.
  Costs: `nodejs_compat`, pool-per-request (fine; Hyperdrive pools), Hyperdrive's 60 s default read cache (disable caching or
  use a no-cache config for the review queue / read-your-writes paths), dev needs Neon pooled origin (`dev: branch.pooledOrigin`).
- **D1 alternative** (simplest, fully local in dev, no external vendor): one D1 for app data with committed drizzle migrations
  (`Cloudflare.D1.Database("Db", { migrations: "./drizzle" })`, `Drizzle.D1`). Viable for an MVP; the design fits D1's "many
  small DBs" model only if you shard per learner — at which point a **per-learner DO with SQLite** is the more natural version.
- **Hybrid worth considering**: Learner DO (SQLite-backed, `Cloudflare.SqlMigrations` / `Drizzle.DurableObject`) owns the hot,
  per-learner state — skill map, current schedule, in-progress session — and serializes all writes for that learner (no races
  between the MCP tool call and the web app). Evidence events are appended in the DO and written through to Postgres (outbox via
  DO callback or a Queue) for cross-learner analytics and durable history. Start with Postgres-only if simpler; add the DO when
  concurrency or latency demands it.

### 17.3 Durable Objects: per learner, not per MCP session
- **`Learner` DO keyed by learnerId** (`learners.getByName(learnerId)`), hosted by the Core Worker and bound from the MCP and Web
  Workers via `Learner.from(CoreWorker)` (cross-worker DO, `Worker<Core, {}, Learner>`). Typed schemaless RPC methods:
  `recordEvidence`, `nextReview`, `gradeReview`, `skillMap`, streams for live updates. Guarantees one-writer ordering per learner.
- MCP Streamable HTTP sessions: the protocol allows stateless handling; keep the MCP Worker **stateless** (validate token →
  learnerId → call the Learner DO), store `Mcp-Session-Id` metadata (if used) in the Learner DO or KV. A *per-MCP-session DO* is only
  needed if you need server-initiated SSE streams/resumability; if so, model it as `McpSession` DO and keep learner state in `Learner`.
- Web live updates (review due, progress): `Cloudflare.RpcDurableObject` on the Learner DO gives hibernating WebSocket RPC to the
  browser (`RpcWebSocketClient.layer(...)` in Effect UI). Authorize before `learners.fetch(learnerId, request)`; derive name from session.
- Protect with `RemovalPolicy.protect()` on the host Worker (prevents accidental DO class deletion), and ship new DO methods one deploy
  before callers use them (code-updates rule). Test stages: `codeUpdateStrategy: { mode: "immediate" }`.

### 17.4 Review scheduling (spaced repetition) and emails
- **Per-learner timers: `Alchemy.makeCallback` + `Cloudflare.DurableObjectCallbacks` inside the Learner DO.** On `gradeReview`, in one
  `state.storage.transaction(...)` write the new interval/due date and `onDue.schedule(itemId, { at: dueDate, payload: {...} })`
  — atomic with the schedule change; re-scheduling the same id replaces; `cancel` on mastery/deletion. Handler enqueues a
  notification (idempotency key = learnerId+itemId+due) → at-least-once safe. This avoids scanning all learners.
- **Daily digest / sweep: Cron** (`Cloudflare.Workers.cron("0 * * * *", ...)` per timezone bucket) or a **Workflow with `schedules`**
  that queries Postgres for due counts and enqueues digests. Use cron for "what's due now" sweeps as the safety net behind DO alarms.
- **Queue `Notifications`** (`WriteQueue` producer, `consumeQueueMessages` consumer with `maxRetries` + `deadLetterQueue`) → email
  provider over HTTPS (Resend/Postmark key via `Config.Redacted` or Secrets Store). CF `send_email` only reaches verified
  addresses per docs, so don't plan magic links on it. Local dev: Queues emulated; for CF email, `.eml` files.
- **Effect workflows (DO engine)** for long multi-step flows: e.g. a hosted-agent tutoring session that waits on learner replies
  (`DurableDeferred`), timed nudges (`DurableClock.sleep`), and compensations; or onboarding "diagnostic → map → first review in 1 day".
  Portable to Lambda/in-memory tests. Native CF Workflows (`Cloudflare.Workflow`) if dashboard visibility of steps matters.

### 17.5 MCP server Worker
- Effect-native `Cloudflare.Worker("Mcp", { main, compatibility: { flags: ["nodejs_compat"], date: "2026-08-25" }, domain: "mcp.<domain>" })`
  serving an Effect `HttpApi` (or Effect's MCP server module, if used) via `HttpRouter.toHttpEffect`; `Cloudflare.Worker.URL` gives the
  canonical issuer/resource URL for `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server` metadata.
- Phase 1 bearer tokens: personal access tokens hashed in Postgres (or Learner DO); `Cloudflare.RateLimit` keyed by token;
  `Alchemy.Random` for server-owned secrets (token pepper, cookie signing key), promoted to `SecretsStore.Secret` for rotation without redeploy.
- Phase 2 OAuth 2.1 (PKCE + DCR): not provided by Alchemy — implement endpoints in HttpApi (auth codes single-use → store in Postgres
  or DO, not KV due to eventual consistency) or host `@cloudflare/workers-oauth-provider` as an async Worker with `env` bindings
  (`InferEnv`). Throttle `/register` with RateLimit (+ optional Turnstile on human-facing consent page). Consent page = Web app.
- Bindings: `Learner.from(Core)` (or `RpcWorker.bind(Core)`), `Hyperdrive.Connect`, `WriteQueue(Notifications)`, `WriteDataset(Usage)`.

### 17.6 Web app (Effect UI)
- `Cloudflare.Website.EffectUI("Web", { env: { CORE: CoreWorker, SESSIONS: SessionsKV, VITE_MCP_URL: mcp.url.as<string>() },
  domain: "app.<domain>" })` with SSR (`HtmlServerVite.plugin`, `serverOutDir`), marketing pages prerendered.
- Server routes (`HttpRouter.add` merged with `layerHttp`) handle magic-link request/verify, sessions (signed cookie), OAuth consent;
  they reach data through the `CORE` service binding (`toRpcAsync<Core>(env.CORE)` or fetch to an HttpApi), since Effect UI SSR reads
  bindings via `cloudflare:workers` env rather than Alchemy's Effect bindings.
- Risk: Effect UI preview/snapshot-only; keep the API surface in a separate Effect Worker so the frontend is swappable
  (`Cloudflare.Website.Vite` + TanStack Start is the documented, stable fallback with the same binding model).

### 17.7 Hosted agent (optional)
- `@effect/ai-anthropic` `AnthropicClient.layer({ apiKey })` with `Config.Redacted("ANTHROPIC_API_KEY")` (bound as `secret_text`) — or,
  better, a shared `SecretsStore.Secret` read live (rotation without redeploy). Optionally route via `Cloudflare.AI.Gateway` (caching off
  for tutoring, `collectLogs`, rate limiting, `authentication: true`) with a BYOK `Cloudflare.AI.ProviderKey({ providerSlug: "anthropic" })`
  so the key never enters the Worker (source-only feature; verify the client base-URL wiring).
- Conversation memory: `Chat.layerPersisted` over `Cloudflare.AI.DurableObjectChatPersistence` in the Learner (or per-session) DO.
- Long agent loops: run inside a DO method or an Effect workflow step (CPU-time budget counts only compute, waiting on Anthropic is free);
  stream tokens to the browser over the DO's WebSocket RPC or `HttpServerResponse.stream`.

### 17.8 Cross-cutting
- Secrets: `.env`/Doppler per stage via Stack `secrets:`; Secrets Store for shared/rotating keys (one store per account, adopted).
- Observability: `Cloudflare.Telemetry()` (compat date ≥ 2026-07-28) + `Axiom.Telemetry` for logs/metrics; Analytics Engine for product
  metrics (tool calls, reviews done, tokens). Access in front of admin/ops Worker and preview URLs.
- Environments: PR stage = own Workers + Neon branch + Hyperdrive; `staging` owns the Neon project; prod in a separate account/profile;
  `Cloudflare.state()` remote state; CI token minted by `AccountApiToken` in a separate GitHub stack (tutorial part 5).
- Local dev: everything except Postgres runs locally (workerd DOs, queues, workflows, cron); point Hyperdrive `dev` at a Neon dev branch
  pooled URL (or local Postgres). Integration tests via `Test.make({ dev: true })` locally and against deployed PR stages in CI.
