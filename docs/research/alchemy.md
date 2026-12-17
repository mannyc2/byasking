# Alchemy (alchemy.run): deep read and how it maps onto the Socratic tutor

Scope: Alchemy only. Ratstack, Effect/Effect UI and general system design are covered in `ratstack.md`, the Effect notes and `system-design.md`; they appear here where Alchemy composes with them.

Sources: a clone of `github.com/alchemy-run/alchemy` at commit `d0ca98f` (2026-11-30), its docs (`website/src/content/docs/**`, ~984 MDX pages, which is what alchemy.run serves), package sources and examples, the npm registry, and the GitHub repo page. Nothing was installed, run or deployed, and no accounts were created. Every code block is either copied from the docs/source (lightly trimmed) or marked as an untested sketch.

The longer per-area notes this file condenses are kept beside it in `research/alchemy-notes/`:
- `cloudflare.md`: every Cloudflare resource, bindings, Durable Objects, Workflows, Queues, storage, frontends, local dev, gaps.
- `domain-auth.md`: `@alchemy.run/domain` (event sourcing), Better Auth, MCP adapter, APIs, AI, Effect Cluster, a Domain sketch of the tutor.
- `neon-sql-ci.md`: Neon, the migration engine, Drizzle/Prisma, GitHub provider, CI/PR previews, v1→v2, maturity, a full GitHub Actions workflow.

---

## 0. TL;DR

1. **Alchemy v2 is "infrastructure as Effects".** It is a ground-up rewrite on **Effect v4** (deps `effect ~4.1.7`). A stack is an `Effect.gen` program; resources are Effects you `yield*`; providers are Layers; secrets are `Config.Redacted`; telemetry is OTel via Effect. If the tutor is written in Effect (the Effect and Ratstack threads both point there), infra and app become **one typed program**, which no other IaC tool offers.
2. **A Worker carries its own infra.** The Worker's construction phase declares the bindings it uses (`yield* Cloudflare.R2.ReadWriteBucket(Uploads)`), so deploying the Worker deploys its wiring, access level is in the type, and swapping a Layer swaps the backend. There is no wrangler.toml and no separate IAM.
3. **Very good Cloudflare coverage**: Workers, Durable Objects (SQLite, typed RPC, alarm-backed durable callbacks, hibernating WebSocket RPC), D1, KV, R2, Queues, cron, Hyperdrive, Workflows (native and `effect/workflow`), Secrets Store, Access, rate limits, AI Gateway, Analytics Engine, Previews and gradual deploys. Plus **Neon** (branch-per-PR), **GitHub** (secrets, variables, environments, PR comments as code) and DNS adapters.
4. **Local dev is a real differentiator**: `alchemy dev` runs Workers, DOs, D1, KV, R2, Queues, Workflows and cron in workerd with millisecond reloads, and the same integration tests run locally (`Test.make({ dev: true })`) or against a deployed stage.
5. **Environments are cheap**: stages (`dev_$USER`, `pr-<n>`, `staging`, `prod`) are just names; a PR stage gets its own Workers, its own Neon branch, its own D1/DOs, and a PR comment; a cleanup job destroys it on close. Credentials for CI are minted as code.
6. **No Vercel provider in v2** (v1 had one) and **no Supabase**. The design doc's current stack (Next.js on Vercel + Neon/Supabase) can't be fully managed by Alchemy. Adopting Alchemy effectively means taking the doc's "Cloudflare Workers" alternative, which is also what Ratstack and `system-design.md` lean towards.
7. **Nothing for MCP auth**: no OAuth 2.1, PKCE, DCR or `.well-known` metadata anywhere in Alchemy. `@alchemy.run/better-auth` gets us a deploy-migrated Better Auth with an `apiKey` path for "bearer tokens first"; the OAuth-provider plugin is ours to wire and verify. The Domain package's `toMcp` adapter is too thin for a claude.ai connector (fixed tool names like `TutorApi_RecordCheck_send`, no per-client tool filtering).
8. **Maturity is the main risk**: `2.0.0-beta.87`, 87 betas since 2026-04-13, 10–50 breaking changes in most recent betas, providers split into packages only at beta.84 (2026-10-22), `@alchemy.run/domain` ~6 weeks old, one maintainer with ~70% of recent changelog credits. Pin exact versions and budget for upgrades.
9. **Recommendation**: use Alchemy for the tutor **if** we go Cloudflare-native in Effect (likely, given the other threads). Data: a **Learner Durable Object (SQLite) per learner** plus a small global store, which is what `system-design.md` recommends and which Alchemy supports end to end; keep Neon via Hyperdrive as the documented swap if we stay on Postgres. Hand-write the MCP surface and OAuth. Treat `@alchemy.run/domain` and Effect UI as opt-in betas, not foundations, until they settle. The full sketch is in §9.

---

## 1. What it is, and the shape of the project

- Package `alchemy@2.0.0-beta.87` (npm `latest`, published 2026-11-12), Apache-2.0. README: "alchemy v2 is in beta. Expect breaking changes." Getting started needs Node 24.11.1+ or Bun: `pnpm add alchemy@latest @alchemy.run/cloudflare@latest effect @effect/platform-bun @effect/platform-node`.
- pnpm monorepo, one package per provider since beta.84:
  - compute/cloud: `aws`, `cloudflare` (+ `cloudflare-runtime`, its own workerd-based local runtime), `gcp`, `fly`, `hetzner`, `railway`, `kubernetes`, `docker`, `digitalocean`, `modal`, `e2b`, `daytona`, `boat`, `archil`
  - data: `neon`, `planetscale`, `prisma`, `turso`, `convex`, `sql` (Effect SQL + migration engine + `PostgresState`), `drizzle`, `redis`
  - secrets: `doppler`, `infisical`, `1password`
  - app-level: `better-auth`, `domain` (event-sourced DDD/CQRS), `effect-cluster`, `rivet`, `ai`, `opencode`, `pi`, `frontend-frameworks`, `git` (a self-hosted git server on Workers, not a GitHub client), `github`, `stripe`, `acme`, `axiom`
  - tooling: `alchemy-test` (test harness), `integration-tests`
- "v1" is the npm `0.x` line (last `0.94.0`, 2026-08-01, docs at v1.alchemy.run): async/await, a different state format. v2 is not state-compatible; migration is "pin v1's physical names, then `alchemy deploy --adopt`".
- The SDK layer is Alchemy's own generated cloud SDKs (`@distilled.cloud/*`), not Terraform providers or the official SDKs. Full control and pure TypeScript, but also a large in-house surface to trust.

## 2. The core model: infrastructure as Effects

### 2.1 Stack, providers, outputs

```ts
// alchemy.run.ts
import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Neon from "@alchemy.run/neon";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export default Alchemy.Stack(
  "Tutor",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), Neon.providers()),
    state: Cloudflare.state(),
    secrets: [Alchemy.Secrets.DotEnv(), Alchemy.Secrets.ProcessEnv()],
  },
  Effect.gen(function* () {
    const api = yield* Api;              // declaring a resource is just yielding an Effect
    return { url: api.url };             // the returned value = stack outputs
  }),
);
```

- Providers are Effect **Layers**. Using a resource whose provider isn't in `providers` is a **type error**, not a runtime surprise.
- A resource has a **logical id** (stable, chosen by you) and a **physical name** `{stack}-{stage}-{logicalId}-{instanceId}`. The instanceId changes on replacement, so replace-then-delete never collides on names.
- Props are inputs; attributes come back as lazy `Output<T>` (Pulumi-style). Operators: `Output.map`, `mapEffect`, `all`, `interpolate`, `literal`, `asOutput`, `fromEffect`, `ref`, `stackRef`. `Redacted` survives through Output evaluation, so secrets never print.
- Declaration never touches the cloud. `yield*` registers a node; the engine builds a DAG and deploys it in parallel topological order at plan/apply. Props that reference each other give `DeclarationCycleError` (fixed with `.ref()` / Tag+Layer two-pass, below).

### 2.2 Lifecycle engine

- **plan → reconcile → (replace) → delete.** A provider's `reconcile` is one convergent, idempotent "observe → ensure → sync" function used for both create and update; `delete` must be idempotent. Optional hooks: `diff` (noop / update / replace), `read` (state recovery and adoption), `precreate` + `observe` (break cycles), `list` (powers `nuke`), `lookup` (unmanaged resources), `tail` / `logs`.
- A second **convergence pass** runs after apply; intermediate states are persisted, so a crashed deploy resumes instead of leaking.
- **Replacement** creates the new instance first, then deletes the old (`deleteFirst` flips it).
- **Removal policies**: `RemovalPolicy.retain()`, `retain(stage === "prod")`, `destroy()`, and `protect()` which *refuses* replace or delete. `GitHub.Repository` and `Cloudflare.Zone` retain by default. A protected Worker also blocks deleting a Durable Object class (`ProtectedDurableObjectClassDeletion`).
- **Renames**: `Alchemy.renamedFrom("OldId")` moves state to the new logical id instead of delete+create.
- **Adoption**: with no prior state the engine calls `read`. Resources it can prove it owns (tags/naming) are silently re-imported, which is how a wiped state store recovers. Foreign resources fail with typed `OwnedBySomeoneElse` unless `--adopt` (or the `adopt()` combinator from `alchemy/AdoptPolicy`, resolved at plan time).
- **Drift**: `alchemy drift` re-observes every resource and diffs against persisted state; exit codes 0 / 1 / 2 (drifted) / 3 (interrupted deploy) are made for a scheduled job. `--repair` restores the last deployed state. Providers without `read` (e.g. `Command.Build`) are skipped.
- **Actions**: `Action("Seed", effect)` is a deploy-time DAG node that re-runs when its input hash changes (`--force` re-runs). No delete hook; bodies must be retry-safe. They use `*Local` binding layers (e.g. `Cloudflare.D1.QueryDatabaseLocal`) running on CLI credentials. This is the natural home for migrations and seed data.
- `plan` is `deploy --dry-run`; `--detailed` shows a declaration diff as YAML with secrets redacted. `alchemy unsafe nuke` is deliberately hidden from `--help` ("we don't want agents to discover and use it"); it is account-wide, not stack-scoped, and should never appear in our scripts.

### 2.3 Resource = runtime ("Effectful constructor")

The idea that makes v2 different from Terraform/Pulumi/SST: **a compute resource carries its own code**, and the code declares the infra it needs.

```ts
export const Uploads = Cloudflare.R2.Bucket("Uploads");

export default Cloudflare.Worker("Api", { main: import.meta.url },
  Effect.gen(function* () {                      // Construction phase: plan time AND once per isolate cold start
    const bucket = yield* Cloudflare.R2.ReadWriteBucket(Uploads);   // declares the binding + returns a typed client
    return {
      fetch: Effect.gen(function* () {           // Runtime phase: per request
        const obj = yield* bucket.get("hello.txt");
        return HttpServerResponse.text(obj ? yield* obj.text() : "missing");
      }),
    };
  }).pipe(Effect.provide(Cloudflare.R2.ReadWriteBucketBinding)),
);
```

- `ALCHEMY_PHASE` (plan | runtime) and `ALCHEMY_DEV` distinguish the passes. A `globalThis.__ALCHEMY_RUNTIME__` define plus rolldown tree-shaking keeps provisioning code out of the deployed bundle; Effect/Alchemy/SDKs are marked pure.
- `Alchemy.RuntimeContext` is a type-level colour: a handle (e.g. DO storage) may be *yielded* in construction but only *called* in handlers.
- **Scopes**: each event gets a fresh Scope closed via `ctx.waitUntil`. Instance finalizers **never run** on workerd, so acquire DB connections per request (`Drizzle.Postgres` is one pool per event).
- Three declaration styles: inline; class (`class Api extends Cloudflare.Worker<Api>()("Api") {}` + `Api.make(...)`); Tag + Layer (`.make()` is pure, so importing the class to bind it pulls no runtime code). The Tag/Layer split is what allows circular bindings.
- Async (non-Effect) Workers are supported: `Cloudflare.Worker("W", { main, env: { DB, Uploads } })` with `Cloudflare.InferEnv<typeof W>`. This matters because `@cloudflare/workers-oauth-provider` and the `agents` SDK are plain-JS.

### 2.4 Bindings and Layers: least privilege by type

- A binding is a contract (`Binding.Service`) plus implementation Layers: `*Binding` (native platform binding), `*Http` (a narrow token minted at deploy, for code running off-platform, e.g. Lambda or a Container), `*Local` (CLI credentials, for Actions).
- Access is in the name: `ReadBucket` / `WriteBucket` / `ReadWriteBucket`. On AWS the same call emits a least-privilege IAM policy plus env vars.
- **Services can own their infrastructure**:

```ts
export const ReviewQueueKV = Layer.effect(ReviewQueue, Effect.gen(function* () {
  const ns = yield* Cloudflare.KV.Namespace("ReviewQueue");
  const kv = yield* Cloudflare.KV.ReadWriteNamespace(ns);
  return { enqueue: (id) => kv.put(id, "1"), /* ... */ };
}));
```

  Swapping the Layer swaps the backend *and* the provisioned infra. Providing a Cloudflare-only Layer to an AWS Lambda is a compile error. This is the pattern to use for the tutor's repositories (Postgres vs D1 behind one `LearnerRepo` service).

### 2.5 Event sources, sinks, workflows, telemetry

- Sources: `Cloudflare.Queues.consumeQueueMessages<T>(queue, { batchSize, maxRetries, retryDelay, deadLetterQueue }, stream => ...)` + `Queues.EventSourceLive`; `Cloudflare.Workers.cron("0 12 * * *", c => ...)` + `CronEventSourceLive`; `GitHub.consumeRepositoryEvents`. A failing cron handler is swallowed, so log it yourself.
- Sinks: `Cloudflare.Queues.QueueSink(queue)` (auto-splits into 100-message / 256 KB batches).
- Workflows: either native `Cloudflare.Workflow` (tasks with retries/timeout/rollback, `sleep`, `waitForEvent`) or **portable `effect/workflow`** with the engine chosen by Layer: `Cloudflare.Workflows.NativeEngine` or `layerDurableObjectEngine()` (one DO per run, journal in its SQLite, `{ jurisdiction: "eu" }`). Same code runs in-memory in tests or on Lambda.
- Telemetry: OTel built in. Exporters are Layers (`Alchemy.Telemetry.layerOtlp`, `Axiom.Telemetry`, `Cloudflare.Telemetry()` which mirrors `Effect.withSpan` into Workers Observability). Every signal is tagged `alchemy.stack` / `alchemy.stage`.

## 3. State, stages, secrets, profiles

### 3.1 State stores

| Store | What it creates | Notes |
| --- | --- | --- |
| `Alchemy.localState()` (default) | `.alchemy/state/<stack>/<stage>/*.json` | Per checkout; useless for CI or worktrees |
| `Cloudflare.state()` | A Worker + SQLite-backed DO; bearer token and encryption key in Secrets Store | Auto-bootstraps locally; in CI run `alchemy state bootstrap` first. CI token needs **Secrets Store Write** (it binds the secret to an ephemeral edge-preview worker on every run) |
| `AWS.state()` | DynamoDB table + S3 overflow + KMS `alias/alchemy-state` | |
| `GCP.state()` | GCS bucket | |
| `postgresState({ url: Config.Redacted("STATE_DATABASE_URL") })` | Tables in your Postgres (`@alchemy.run/sql/PostgresState`) | Advisory lock per stack/stage, so concurrent deploys serialise |

- Secrets inside state are encrypted client-side with `AWS.stateEncryption()` (per-stage data keys, KMS context scoped by stage) or `passphraseEncryption()` (`ALCHEMY_STATE_PASSPHRASE`), or a custom `StateEncryption` Layer. A custom store is any Layer providing `State`.
- `alchemy state` / Inspecting State gives a state explorer and `state delete` for recovery.

### 3.2 Stages

- Defaults: `live_$USER` (deploy), `dev_$USER` (dev), `test_$USER` (tests), so a bare `alchemy dev` never clobbers a deployed stage. Plus whatever you name: `pr-42`, `staging`, `prod`.
- Resolution: `--stage` > `$ALCHEMY_STAGE` > default. Names must match `[a-z0-9][-_a-z0-9]*`.
- Stage logic is code: `const { stage } = yield* Alchemy.Stack`, or `Stack.useSync(({ stage }) => props)` to compute props per stage.
- Typed cross-stage/stack references: `Neon.Project.ref("app-db", { stage: "staging" })`, `Cloudflare.Worker.ref("Api", { stage: "prod" })`, and typed Stack handles `class Backend extends Alchemy.Stack<Backend, { url: string }, "prod" | \`pr-${number}\`>()("Backend") {}` read with `yield* Backend` (same stage) or `Backend.stage.prod`. Missing upstream gives `InvalidReferenceError` at plan time.
- **Worktrees**: default stage names are per *user*, so parallel agents in separate git worktrees collide. The docs' answer: derive the stage from the worktree directory in package scripts (`live_${USER}_$(basename "$(git rev-parse --show-toplevel)")`), set `ALCHEMY_TEST_STAGE` for tests, tell agents in `AGENTS.md`/`CLAUDE.md` never to call `alchemy` directly, and use a remote state store so any checkout can destroy a dead worktree's stages. Directly relevant: the owner parallelises work across many Claude threads.

### 3.3 Profiles vs stages

"A stage decides *what* you deploy, a profile decides *where*." Profiles live in `~/.alchemy/profiles.json` (`alchemy profile create|edit --add Cloudflare`), hold OAuth or API-token credentials per provider, and are selected by `--profile` / `$ALCHEMY_PROFILE`. In CI (`CI=true`) providers read env vars (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`). Recommended: prod in its own Cloudflare account and its own profile.

### 3.4 Secrets

- Any `Config` read in the **construction** phase is automatically bound to the Worker as a secret (`secret_text` on Cloudflare); `Config.Redacted` + `Redacted.value` keeps it out of logs and plans.
- **Footgun**: a `Config` read only inside a handler is never bound, so it's undefined in production. Read all config in construction.
- Async Workers put `Config` values in `env`.
- Stack-level `secrets: [Doppler.Secrets({...}), Alchemy.Secrets.DotEnv(), Alchemy.Secrets.ProcessEnv()]`; later entries override earlier ones, each can be a per-stage callback. Infisical and 1Password providers exist too.

## 4. Dev mode, tests, CI and PR previews

### 4.1 `alchemy dev`

- Re-runs the stack under `bun --watch` (or `node --watch`), stage `dev_$USER`, approvals implied. A failed apply keeps healthy resources serving.
- Workers run in **workerd** (Alchemy's own `cloudflare-runtime` package) with local simulators for KV, R2, D1, Queues, Hyperdrive, Workflows, Containers, cron and DOs. Local ids are `dev:`-prefixed; HMR is tens of milliseconds; each worktree picks a free port.
- Resources with no local provider (Neon, GitHub, DNS...) deploy **live** into `dev_$USER`; `Alchemy.remote()` forces a resource or scope live. Moving between local and live is a replacement. Live dev resources keep running after `dev` exits: `alchemy destroy --stage dev_$USER`.
- `Command.Dev` runs framework dev servers (Vite etc.) inside the same session. AWS dev runs Lambda in Docker with ~40 emulated services (floci).
- Provider authors use `ProviderLayer.dual(Resource, { live, local, dataPlane })` / `LocalProvider.make({ start, resolveConfig, stop })`.

### 4.2 Tests

- `@alchemy.run/test/{Bun,Vitest,Alchemy}`: `Test.make({ providers, state })` returns `test / beforeAll / afterAll / deploy / destroy`. `const stack = beforeAll(deploy(Stack))` deploys the **real** stack once per file to `test_$USER`; tests are Effects with `HttpClient` in scope.
- `dev: true` (or `ALCHEMY_DEV=1`) runs the same suite against local workerd simulators, so one file runs locally and live in CI.
- Helpers: `Test.getWhenReady(url)` retries 404/5xx through edge propagation; poll async work with bounded `Effect.repeat({ schedule, until, times })`. DO tests should deploy with `codeUpdateStrategy: { mode: "immediate" }` or they can see old code for up to 5 minutes.

### 4.3 CI: credentials as code

- A separate `stacks/github.ts`, deployed once by a human with `--profile admin` (Global API Key or a token-management token, **not** OAuth), mints a scoped `Cloudflare.ApiToken.AccountApiToken("CIToken", { policies: [...] })` and writes it straight into the repo with `GitHub.Secret` / `GitHub.Variable`. The token value is returned once by Cloudflare and never printed. Default permission set: Workers Scripts, KV, R2, D1, Queues, Pages, Account Settings, **Secrets Store Write**, Workers Tail Read. Optional: separate test and prod Cloudflare accounts with prefixed secrets switched on `STAGE`.
- AWS equivalent: GitHub OIDC provider + IAM role (no stored keys).
- Workflow: `STAGE = pr-<n>` on PRs, `prod` on main; a concurrency group per stage; deploy job; a **cleanup job on PR close that runs `alchemy destroy --stage pr-<n>`** with a guard that refuses `prod`. `alchemy provider check-env` is a preflight.
- The stack can comment on the PR itself: `const github = yield* GitHub.GitHubEnv; yield* GitHub.Comment("preview", { owner, repository, issueNumber: github.pr, body: Output.interpolate\`Preview: ${api.url}\` })`.
- There is also a root `action.yml` (`alchemy-run/alchemy@main`): prod from main, `staging-<n>` previews, destroy on close.

## 5. Provider catalog (what the tutor could use)

### 5.1 Cloudflare (`@alchemy.run/cloudflare`): the deepest provider

| Resource | Alchemy surface | What matters for us |
| --- | --- | --- |
| Worker | `Cloudflare.Worker(id, props, Effect)`; async form with `env` + `InferEnv` | Bundled by rolldown from `main: import.meta.url`; `workers.dev` URL output; `domain`, `routes`, `assets` (`runWorkerFirst`, SPA handling); `Cloudflare.Worker.URL` binding gives the Worker its own public URL (use for OAuth issuer and magic-link base URL); versions, gradual deploys (`version.traffic`), Previews (`preview.of`) |
| Durable Object | `class X extends Cloudflare.DurableObject<X>()("X", Effect)` | SQLite storage by default; outer Effect = per isolate, inner Effect = per activation; every method returning Effect/Stream is typed RPC (`stub.getByName(id).method()`); `Cloudflare.SqlMigrations` / `Drizzle.DurableObject({ migrations })` applied per instance on activation; `locationHint`, `jurisdiction("eu")`; cross-worker hosting via `X.from(HostWorker)`; `codeUpdateStrategy` (`deferred` up to 5 min by default, or `immediate`) |
| Durable callbacks | `Alchemy.makeCallback(name, handler)` + `Cloudflare.DurableObjectCallbacks` | A persisted job queue in the object's SQLite, fired by its alarm. `schedule(id, { at \| after, payload })` inside `state.storage.transaction` commits atomically with the data write. At-least-once, retried forever with backoff, JSON payloads only. **This is per-learner review timers for free.** |
| Hibernating WebSockets / RPC | `Cloudflare.upgrade`, `Cloudflare.RpcDurableObject` | Typed WebSocket RPC to the browser (`RpcWebSocketClient.layer`), schema-checked attachments ≤16 KiB; in-flight calls are not replayed across hibernation (close 1012) |
| Workflows | `Cloudflare.Workflow` (native: `task`, `sleep`, `waitForEvent`, `schedules`) or `effect/workflow` with `Cloudflare.Workflows.NativeEngine` / `layerDurableObjectEngine()` | All I/O inside tasks; same Effect workflow runs in memory in tests |
| Queues | `Queues.Queue`, `WriteQueue` (+`WriteQueueBinding`), `consumeQueueMessages` (+`EventSourceLive`), `QueueSink` | Batching, retries, DLQ (not alerted: consume it) |
| Cron | `Cloudflare.Workers.cron(expr, handler)` (+`CronEventSourceLive`) | **Failures are swallowed**: log and alert yourself; 1-minute granularity |
| D1 | `D1.Database(id, { migrations, readReplication, jurisdiction })`, `QueryDatabase`, `SQL.D1`, `Drizzle.D1` | 10 GB per DB, **no interactive transactions** (atomic `batch` only), no branching (each stage = empty DB + migrations), fully local in dev |
| KV | `KV.Namespace`, `ReadWriteNamespace` | Eventually consistent (~60 s), min TTL 60 s: **don't store single-use auth codes in KV** |
| R2 | `R2.Bucket`, `ReadWriteBucket`, `PresignPutObject` | Exports and uploads; `forceDestroy`; CORS only enforced when deployed |
| Hyperdrive | `Hyperdrive.Connection({ origin, dev })`, `Hyperdrive.Connect` | Direct origin behind Hyperdrive; in dev **no Hyperdrive is created** and the Worker connects straight to `dev` (use Neon's pooled origin); **reads cached 60 s by default** (disable for schedule paths); needs `nodejs_compat` |
| Secrets | `Config.Redacted` (auto-bound `secret_text`), `Alchemy.Random` (server-owned random secret kept in state), `SecretsStore.Store/Secret/ReadSecret` | One Secrets Store per account, adopted and never deleted; `${redacted}` in a template literal prints `<redacted>`: always `Redacted.value` |
| Edge security | `access: { policies }` (Zero Trust), `Turnstile.Widget` (no runtime binding: call siteverify yourself), `Cloudflare.RateLimit` | Access for admin pages and preview URLs only; rate-limit binding is approximate, per location, 10 s or 60 s windows (exact quotas belong in the Learner DO) |
| Email | `Email.SendEmail` / `Email.Send` | `to:` must be a **verified** destination: unusable for magic links to arbitrary learners. Local dev writes `.eml` files, handy for testing a Resend-based flow |
| AI | `Workers.AI`, `AI.Gateway` / `QueryGateway`, `AI.DurableObjectChatPersistence`; source-only `AI.ProviderKey` (BYOK) | Anthropic via `@effect/ai-anthropic` with `Config.Redacted("ANTHROPIC_API_KEY")` is the documented-by-analogy path; routing Anthropic through AI Gateway with BYOK is undocumented (verify) |
| Observability | `Cloudflare.Telemetry()`, `Axiom.Telemetry`, `AnalyticsEngine.Dataset` | Effect spans nest with Cloudflare's auto-instrumented spans; requires `compatibility.date >= 2026-07-28` (deploy fails otherwise) |
| Websites | `Cloudflare.Website.{Vite, EffectUI, Foldkit, Astro, Nextjs, Vinext, Nuxt, SvelteKit, StaticSite, …}` | Each builds and returns a plain Worker; builds memoized by content hash; incompatible with `@cloudflare/vite-plugin` |
| Other | Worker Loader (sandboxed isolates: run learner-submitted JS with no network), Containers (DO-paired), Workers for Platforms (paid), Tunnel, Browser Rendering | Worker Loader is a nice optional "run my code" exercise sandbox |

Previews (`preview.of`) are **not** full environments: service bindings resolve to the bound Worker's production deployment, and crons and queue consumers stay on production. For the tutor's multi-Worker previews, deploy a full `pr-<n>` stage instead.

### 5.2 Neon (`@alchemy.run/neon`, published since 2026-10-21)

- Resources: `Project`, `Branch`, `Role`, `Auth` (Neon Auth = managed Better Auth), Functions, Buckets, Data API, AI Gateway, `OrganizationApiKey` (project-restricted keys for CI), governance.
- `Neon.Branch(id, { project, parentBranch, parentLsn | parentTimestamp, initSource: "schema-only" | "parent-data", expiresAt, protected, endpoints })`. Fork inputs are fixed at creation (changing them replaces); `expiresAt` makes Neon delete stragglers itself.
- Outputs `connectionUri`, `pooledConnectionUri`, `origin`, `pooledOrigin`. Rule: **direct origin behind Hyperdrive, pooled for everything else** (dev, CI, psql).
- **Neon roles give no least privilege**: "Every role has the same access as the owner… and bypass row-level security." If we use Postgres RLS (`system-design.md`'s fallback), the app role must be created with SQL (`NOLOGIN` group role + grants, no BYPASSRLS) in a migration, not with `Neon.Role`.
- Branch-per-PR pattern: `staging` owns the project; PR stages `Neon.Project.ref("app-db", { stage: "staging" })` and fork a `Neon.Branch` that is destroyed with the stage. Planning a PR before `staging` exists fails with `InvalidReferenceError`.

### 5.3 SQL and the migration engine (`@alchemy.run/sql`, `@alchemy.run/drizzle`, `@alchemy.run/prisma`)

- One `migrations` prop on D1, Neon Project/Branch, PlanetScale, Fly Postgres, Aurora, DSQL and others. Applied **at deploy time**, from the machine running `alchemy deploy`, before dependent Workers go live, so the old code briefly runs against the new schema (expand/contract only; there are no down migrations).
- Forward-only, linear, content-hashed, tracked in `__alchemy_migrations`. `NonLinearMigrationHistoryError` if a new file sorts before an applied one (common after merging two PRs with timestamped files: fix with `git mv`), `RewrittenMigrationHistoryError` if an applied file changes. Postgres runs each file in its own transaction; D1 batches with no transaction. Existing drizzle-kit, Prisma or wrangler history is adopted once, one way. Choose **one** migration owner per database.
- `Drizzle.Schema` can run `drizzle-kit generate` during deploy; don't do that in CI, commit the SQL. Drizzle is `1.0.0-rc.5` and Prisma ORM v8 is an RC: more pre-release surface.
- Minor nit: the Neon migration connection uses `ssl.rejectUnauthorized: false`.
- Durable Object SQLite is different: migrations apply **per object on activation**, not at deploy, so a bad migration surfaces lazily, learner by learner. Test it with `Test.make({ dev: true })` before merging.

### 5.4 GitHub (`@alchemy.run/github`)

- `GitHub.Repository` (retained by default), `Secret`, `Variable`, `Environment` (reviewers, branch policies), `Comment` (updates in place, kept after destroy), `GitHubEnv` (reads `GITHUB_SHA`, `GITHUB_REPOSITORY`, and a `PULL_REQUEST` var the workflow must export), `consumeRepositoryEvents` (Cloudflare-only event source).
- Main use for us: the "credentials as code" stack (§4.3) and the PR preview comment.

### 5.5 DNS

- `domain: { name, dns: Cloudflare.DNS.Adapter() | AWS.Route53.Adapter() | Hetzner.DNS.Adapter() }`. Keep the tutor's zone on Cloudflare: a Worker on non-Cloudflare DNS goes through Cloudflare for SaaS and loses `previews`, apex hostnames and `redirects`. `Cloudflare.Zone` is retained by default.

### 5.6 Missing for this design

- **Vercel**: no v2 provider (v1 had `Project` and `ProjectDomain`). v2 only mentions Vercel for OIDC token detection and `@vercel/nft`.
- **Supabase**: no provider.
- Also gone since v1: Upstash, Sentry, ClickHouse, Coinbase.
- Email sending to arbitrary addresses: not via Cloudflare `send_email`; use Resend/Postmark over HTTPS with a `Config.Redacted` key (the Better Auth docs show the Resend pattern).

## 6. Effect integration (where this meets the Effect thread)

- **Hard dependency on Effect v4** (`effect ~4.1.7`, imports like `effect/http/HttpServerResponse`, `Context.Service`, `effect/unstable/...`). Whatever Effect version the app pins, Alchemy pins too; they must move together.
- Serving APIs from Workers, three documented modes:
  - **Effect HttpApi** (trust boundary, OpenAPI): `HttpRouter.toHttpEffect(HttpApiBuilder.layer(Api).pipe(...))` built once per isolate, plus an `HttpPlatform` stub (isolates have no filesystem). An HttpApi can also run inside a DO and be called with `HttpApiClient.makeWith(Api, { httpClient: Cloudflare.toHttpClient(stub) })`.
  - **Effect RPC**: `Cloudflare.RpcWorker` / `RpcWorker.bind(Other)`; `RpcDurableObject` serves the same handler Layer over HTTP (NDJSON) and hibernating WebSockets.
  - **Schemaless RPC**: internal Worker↔Worker/DO only (`Cloudflare.Workers.bindWorker`), no runtime validation.
- **MCP**: Alchemy has no MCP server of its own; you use Effect's `McpServer` (`layerHttp` or `layerHttpRequestScoped`) inside a Worker. On Workers the request-scoped server needs the **sessionless MCP protocol 2026-07-28**; Ratstack serves 2026-07-28 statelessly and holds legacy (2025-11-25 and older) sessions in a Durable Object. Whether claude.ai's connector client speaks 2026-07-28 is the key open question for the Effect/system-design synthesis.
- Workflows: `effect/workflow` with engine chosen by Layer (DO engine or native).
- SQL: `SQL.Postgres`, `SQL.D1` implement Effect's `SqlClient`; pools are per request scope (instance finalizers never run on workerd).
- AI: `@effect/ai-anthropic` layers inside a Worker; `Chat.layerPersisted` over `Cloudflare.AI.DurableObjectChatPersistence`.
- **Effect UI** hosting: `Cloudflare.Website.EffectUI` supports SPA, SSR, SSG and hybrid (mode decided by the app's `vite.config.ts`). Caveats: "Effect UI is in public preview and isn't on npm yet" (snapshot install); SSR server code reads bindings via `cloudflare:workers` `env`, not Alchemy's Effect bindings; prerendered pages can't read bindings; a custom `main` can't combine with `HtmlServerVite.plugin`. `Cloudflare.Website.Vite` (TanStack Start etc.) is the stable fallback with the same binding model, and `Website.Foldkit` is what Alchemy's own Domain and Better Auth examples use.
- Effect Cluster (`@alchemy.run/effect-cluster`): raw entities keep state only in memory (lost after idle). Only relevant as a non-Cloudflare host for Domain.

## 7. Domain, Better Auth and MCP (the app-level packages)

### 7.1 `@alchemy.run/domain` (event-sourced DDD/CQRS)

- Command, Event, Rejection, Aggregate (`decide` / `evolve` / `reply`), Decision (multi-aggregate atomic commit), View (live read model), Projection (into D1 etc.), Query, Policy, Saga, Rewrite/Compaction (history surgery), Sealed values + Vault (crypto-shredding), Api, and adapters for HTTP/OpenAPI, MCP, CLI, Foldkit and Effect UI. In-memory "story" tests run every interleaving; `Verify.model` proves invariants and transitions.
- On Cloudflare: one DO class per model; each aggregate instance, view key, policy key and saga run is its own DO. Cross-learner reads need a Projection into D1 plus a Query. `jurisdiction: "eu"` must be set on first deploy (adding it later starts the model empty).
- Fit is excellent on paper: the evidence log *is* the event stream; level rules live in `decide` and "level ∈ 0..5, rises by at most one and only with evidence" can be proved; review deadlines are durable scheduled commands; account delete is a saga that shreds the learner's key first. FSRS floats can't be proved, so keep FSRS in an opaque function and store due times as integer ms.
- But: first shipped in beta.84 (2026-10-22), 20 breaking changes in beta.87 alone, ~67k lines. Ratstack (`ratstack.md`) builds on it, which is evidence it works and also evidence of the churn ("expect upgrades to cost a day each").
- `DomainAi.toMcp` is not connector-ready: forced tool names (`TutorApi_RecordCheck_send`), every tool listed to every client, no OAuth/PRM/DCR, no elicitation. Useful part: tool calls reuse the same session middleware as the web app.

### 7.2 `@alchemy.run/better-auth` (Better Auth 1.7.5)

- `BetterAuth(options)` as an Effect service; the database is a Layer (`CloudflareD1`, `CloudflareHyperdrive`, `Neon`, `Postgres`, `MySQL`, `AuroraDataApi`, `Drizzle`, `SQLite`, `Memory`); tables (plugins included) are migrated additively at deploy; the signing secret defaults to `Alchemy.Random`, stable across deploys.
- Documented: email+password (with Resend), GitHub, Google, Microsoft, generic OAuth. **Not documented: magic link and the OAuth-provider/MCP plugin.** Options pass through untouched so they should work, but verify, and Better Auth 1.7 replaced its legacy OIDC/MCP tables. D1 has no interactive transactions, which some plugins need.
- `examples/cloudflare-git-service` uses the `apiKey` plugin with `auth.api.verifyApiKey` in middleware: the M0 "bearer token" path.

### 7.3 `@alchemy.run/ai`

Agent "processes" written as prose that names commands (each becomes a tool), run on the Pi or OpenCode harness, Anthropic supported. New and heavy; for the optional hosted tutor, plain `@effect/ai-anthropic` with our own toolkit is simpler.

## 8. Maturity, and how it compares

| | Alchemy v2 | SST v3 | Pulumi | Terraform/OpenTofu |
| --- | --- | --- | --- | --- |
| Language / model | TypeScript + Effect; infra and runtime code in one program | TypeScript config over Pulumi | General languages, Go engine | HCL, declarative |
| Providers | Own generated SDKs; deep on Cloudflare, AWS, Neon, GitHub; dozens more but young | Mostly bridged Terraform providers | Bridged TF providers + native; huge catalog | The largest catalog; mature Cloudflare provider |
| Bindings / permissions | Derived from typed bindings at compile time | `link` | Manual | Manual |
| Local dev | workerd + local simulators for most Cloudflare services; floci for AWS | `sst dev` live Lambda; Cloudflare support thinner | None | None |
| Testing | Deploy-real or local-emulated stacks in bun/vitest | Limited | Unit mocks, integration via automation API | `terraform test` |
| State | Cloudflare/AWS/GCP/Postgres/local stores, client-side encryption, drift and adoption | Pulumi state in your account | Pulumi Cloud or self-managed | Remote backends |
| Maturity | Beta (`2.0.0-beta.87`), breaking changes most releases, ~1.7k stars, one dominant maintainer | Stable, large community | Stable, commercial backing | Industry standard |

- Alchemy's own comparison page claims SST has no local dev; that is wrong (`sst dev` exists). Treat its table as marketing.
- No independent v2 reviews turned up; mainstream 2026 IaC comparisons don't mention it. Mindshare is in the Effect and Cloudflare communities.
- What Alchemy does that none of the others do: resources and runtime in the same typed Effect program, per-binding least privilege as a type, the same test suite locally and live, and first-class Effect Layers as the swap point.
- What the others do that Alchemy doesn't: years of stability, a stable state format (v1→v2 was a clean break; another before 2.0 GA is plausible), Vercel and Supabase providers, broad community knowledge.
- Operational cautions: state holds `Redacted` secrets in recoverable form (protect and back up the state store); `alchemy unsafe nuke` is account-wide (never in scripts); the root GitHub Action is pinned to `@main` and names PR stages `staging-<n>`, which breaks the docs' `startsWith("pr-")` Neon pattern. Write our own workflow.

---

## 9. Mapping Alchemy onto the tutor

### 9.1 Decisions this implies

| Design-doc concern | With Alchemy | Notes |
| --- | --- | --- |
| Hosting | Cloudflare Workers (not Vercel) | Vercel has no v2 provider. Same conclusion as `ratstack.md` |
| MCP server | An Effect Worker serving `/mcp` with Effect's `McpServer` and our own ~10 tools | Protocol/session question in §6; tools call the same service layer as the web API |
| System of record | **Option A (lean):** a `Learner` Durable Object per learner with SQLite (`Drizzle.DurableObject` migrations), plus a small global D1 for accounts, auth, OAuth clients and token hashes. **Option B:** Neon Postgres via Hyperdrive with RLS | A matches `system-design.md` and gives per-learner serialized writes, alarm-backed review timers, EU jurisdiction and cheap deletes. B gives deploy-time migrations, SQL across learners and real branch-per-PR data. Alchemy supports both; swapping is a Layer behind a `LearnerRepo` service |
| Event-sourced core | Optional: `@alchemy.run/domain` instead of hand-written DO code | Excellent fit, but 6 weeks old; adopt deliberately (Ratstack did) or wait |
| Scheduler | Option A: `makeCallback` review timers inside the Learner DO + an hourly cron sweep as safety net. Option B: cron sweep querying Postgres. Both → `Notifications` Queue → email provider | `get_due_reviews` is a read either way; timers only matter for nudges/emails |
| Frontend | `Cloudflare.Website.EffectUI` (SSR) forwarding `/api/*` to the Api Worker by service binding (one origin, first-party cookies) | Fallback `Website.Vite` + TanStack Start, or `Website.Foldkit` |
| Auth | `@alchemy.run/better-auth` on the global DB: magic link (Resend) for the web; `apiKey` bearer tokens for MCP in M0; OAuth 2.1 + PKCE + DCR in M3 via Better Auth's OAuth-provider plugin or `@cloudflare/workers-oauth-provider` hosted as an async Worker | Nothing in Alchemy does OAuth; auth codes must not live in KV |
| Secrets | `Config.Redacted` read in construction (auto-bound), `.env` locally and GitHub secrets / Doppler in CI per stage; `Alchemy.Random` for server keys; Secrets Store for keys we rotate without redeploying | Read every `Config` in construction, never only in a handler |
| Environments | `dev_$USER` (local workerd), `pr-<n>` (full stage, own Workers, own DOs/D1 or Neon branch, seeded by an `Action`), `staging`, `prod` in a separate Cloudflare account/profile | `Cloudflare.state()` for remote state; `RemovalPolicy.protect()` on prod data |
| Privacy | Export = a query/RPC on the Learner DO; delete = `deleteAll()` on the DO + global rows (A) or cascading delete (B); EU via `jurisdiction("eu")` | Domain's crypto-shredding saga is the stronger version if adopted |
| Hosted agent | `@effect/ai-anthropic` in the Api Worker or a Learner DO method, key via `Config.Redacted`; chat history via `DurableObjectChatPersistence` | AI Gateway BYOK for Anthropic is source-only: verify before relying on it |

### 9.2 Sketch: `apps/infra/alchemy.run.ts`

Untested sketch in Alchemy `2.0.0-beta.87` style; API names come from the docs and source, but exact signatures should be checked against the pinned version.

```ts
// apps/infra/alchemy.run.ts
import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as GitHub from "@alchemy.run/github";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Output from "alchemy/Output";
import Api from "../api/src/worker.ts";
import Web from "../web/website.ts";

export default Alchemy.Stack(
  "Tutor",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
    // add Neon.providers() for Option B
    state: Cloudflare.state(),
    secrets: [Alchemy.Secrets.DotEnv(), Alchemy.Secrets.ProcessEnv()], // later entries win; CI injects GitHub secrets as env
  },
  Effect.gen(function* () {
    const api = yield* Api;
    const web = yield* Web;

    const github = yield* GitHub.GitHubEnv;          // undefined outside Actions
    if (github?.pr) {
      yield* GitHub.Comment("preview", {
        owner: github.owner, repository: github.repository, issueNumber: github.pr,
        body: Output.interpolate`Preview ready\n- Web: ${web.url}\n- MCP: ${api.url}/mcp`,
      });
    }
    return { web: web.url, mcp: api.url };
  }),
);
```

```ts
// apps/api/src/resources.ts — shared resource declarations (no cloud calls until plan/apply)
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as RemovalPolicy from "alchemy/RemovalPolicy";

// Global store: accounts, Better Auth tables, OAuth clients, token hashes, learner→jurisdiction. No learner content.
export const GlobalDb = Cloudflare.D1.Database("Global", { migrations: "./migrations/global" })
  .pipe(RemovalPolicy.retain());                    // or retain(stage === "prod") via Stack.useSync

export const Notifications = Cloudflare.Queues.Queue("Notifications");
export const NotificationsDlq = Cloudflare.Queues.Queue("NotificationsDlq");
export const Exports = Cloudflare.R2.Bucket("Exports");      // learner data exports, short lifecycle
```

```ts
// apps/api/src/learner.ts — one Durable Object per learner (Option A)
import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Drizzle from "@alchemy.run/drizzle";
import * as Effect from "effect/Effect";
import { Notifications } from "./resources.ts";

export default class Learner extends Cloudflare.DurableObject<Learner>()(
  "Learner",
  Effect.gen(function* () {                                    // once per isolate
    const state = yield* Cloudflare.DurableObjectState;
    const migrations = yield* Cloudflare.SqlMigrations("./migrations/learner");
    const notify = yield* Cloudflare.Queues.WriteQueue(Notifications);
    return Effect.gen(function* () {                           // per activation
      const db = yield* Drizzle.DurableObject({ migrations }); // applies pending migrations for this learner
      const reviewDue = yield* Alchemy.makeCallback("reviewDue",
        Effect.fn(function* (p: { skillId: string; dueAt: number }) {
          yield* notify.send({ kind: "review-due", learnerId: learnerIdOf(state), ...p })  // idempotency key in consumer
            .pipe(Effect.orDie);
        }));
      return {
        recordCheck: (input: RecordCheck) => Effect.gen(function* () {
          // slow work (LLM grading) happens BEFORE this point; then a synchronous check-and-set
          yield* state.storage.transaction(Effect.gen(function* () {
            const next = yield* applyLevelRules(db, input);    // server-enforced rules; evidence row is append-only
            yield* reviewDue.schedule(input.skillId, { at: new Date(next.dueAt), payload: { skillId: input.skillId, dueAt: next.dueAt } });
          }));
        }),
        dueReviews: () => queryDue(db),
        exportAll: () => dumpLearner(db),
        erase: () => state.storage.deleteAll(),
      };
    }).pipe(Effect.provide(Cloudflare.DurableObjectCallbacks));
  }).pipe(Effect.provide(Cloudflare.Queues.WriteQueueBinding)),
) {}
```

```ts
// apps/api/src/worker.ts — the Effect Worker: /mcp, /api/auth/*, /api/*, cron, queue consumer; hosts Learner
import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as RemovalPolicy from "alchemy/RemovalPolicy";
import Learner from "./learner.ts";
import { GlobalDb, Notifications, NotificationsDlq, Exports } from "./resources.ts";

export default Cloudflare.Worker(
  "Api",
  Alchemy.Stack.useSync(({ stage }) => ({
    main: import.meta.url,
    compatibility: { flags: ["nodejs_compat"], date: "2026-08-31" },   // ≥ 2026-07-28 for Telemetry()
    domain: stage === "prod" ? { name: "api.<tutor-domain>" } : undefined,
    codeUpdateStrategy: stage === "prod" ? undefined : { mode: "immediate" },
  })),
  Effect.gen(function* () {                                   // construction: plan time + once per isolate
    const learners = yield* Learner;                           // registers DO binding + exports
    const global = yield* Cloudflare.D1.QueryDatabase(GlobalDb);
    const exportsBucket = yield* Cloudflare.R2.ReadWriteBucket(Exports);
    const publicUrl = yield* Cloudflare.Worker.URL;            // OAuth issuer / resource URL
    const resendKey = yield* Config.Redacted("RESEND_API_KEY");          // auto-bound as secret_text
    const anthropicKey = yield* Config.Redacted("ANTHROPIC_API_KEY");
    const sessionKey = yield* Alchemy.Random("SessionKey");             // server-owned, kept in state
    const mcpLimit = yield* Cloudflare.RateLimit("MCP_LIMIT", { namespaceId: 1001, simple: { limit: 120, period: 60 } });

    // safety-net sweep behind the per-learner alarms (cron failures are swallowed: log + metric)
    yield* Cloudflare.Workers.cron("17 * * * *", () => sweepStaleReminders(global));
    // email delivery, at-least-once → idempotency key = learnerId + skillId + dueAt
    yield* Cloudflare.Queues.consumeQueueMessages<Notification>(yield* Notifications,
      { batchSize: 25, maxRetries: 5, retryDelay: "1 minute", deadLetterQueue: NotificationsDlq },
      (messages) => Stream.runForEach(messages, (m) => sendEmail(resendKey, m.body)));

    return {
      fetch: yield* buildRouter({                              // HttpRouter.toHttpEffect(...) once per isolate
        mcp: McpRoutes,          // Effect McpServer + our toolkit (list_topics … end_session), bearer → learnerId
        auth: AuthRoutes,        // Better Auth: magic link, apiKey (M0), OAuth provider + DCR + .well-known (M3)
        api: WebApiRoutes,       // Effect HttpApi or RPC for the web app
      }),
    };
  }).pipe(Effect.provide(Layer.mergeAll(
    Cloudflare.D1.QueryDatabaseBinding,
    Cloudflare.R2.ReadWriteBucketBinding,
    Cloudflare.Workers.RateLimitBinding,
    Cloudflare.Workers.CronEventSourceLive,
    Cloudflare.Queues.EventSourceLive,
    Cloudflare.Telemetry(),
  ))),
).pipe(RemovalPolicy.protect());                               // blocks accidental Learner class deletion
```

```ts
// apps/web/website.ts — Effect UI frontend, same origin as the API via service binding
import * as Cloudflare from "@alchemy.run/cloudflare";
import Api from "../api/src/worker.ts";

export default Cloudflare.Website.EffectUI("Web", {
  rootDir: "apps/web",
  env: { API: Api },            // server routes forward /api/* and /api/auth/* to the Api Worker
  // domain: { name: "app.<tutor-domain>" } on prod
});
```

Option B swap (Postgres): replace `GlobalDb` and the Learner DO's storage with the Neon block below, keep everything else. Only the repository Layer and `providers` change.

```ts
// apps/api/src/db.ts — Option B: Neon via Hyperdrive, branch per PR (from the Neon docs' pattern)
export const Database = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack;
  if (stage === "prod")
    return yield* Neon.Project("tutor-prod", { region: "aws-us-east-2", migrations: "./migrations" })
      .pipe(RemovalPolicy.protect());
  if (stage === "staging")
    return yield* Neon.Project("tutor-nonprod", { region: "aws-us-east-2", migrations: "./migrations",
      importFiles: ["./seed/synthetic-learners.sql"] });                    // never real learner data in previews
  const project = yield* Neon.Project.ref("tutor-nonprod", { stage: "staging" });
  return yield* Neon.Branch("app", { project, migrations: "./migrations",
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() });
});
export const Hyperdrive = Effect.gen(function* () {
  const db = yield* Database;
  return yield* Cloudflare.Hyperdrive.Connection("tutor-hd", {
    origin: db.origin, dev: db.pooledOrigin, caching: { disabled: true },  // no stale reads on schedules
  });
});
// in the Worker: const hd = yield* Cloudflare.Hyperdrive.Connect(Hyperdrive); const sql = yield* Drizzle.Postgres(hd.connectionString)
// RLS: create a NOLOGIN app role + policies in a migration; Neon.Role roles bypass RLS
```

```ts
// apps/infra/github.ts — run once by a human: alchemy deploy -c apps/infra/github.ts --profile admin
export default Alchemy.Stack("TutorGitHub", { providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()), state: Cloudflare.state() },
  Effect.gen(function* () {
    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;
    const token = yield* Cloudflare.ApiToken.AccountApiToken("CIToken", { accountId, policies: [{ effect: "allow",
      permissionGroups: ["Workers Scripts Write", "D1 Write", "Queues Write", "Workers R2 Storage Write",
        "Workers KV Storage Write", "Secrets Store Write", "Account Settings Write", "Workers Tail Read"],
      resources: { [`com.cloudflare.api.account.${accountId}`]: "*" } }] });
    yield* GitHub.Secret("cf-token", { owner: "<org>", repository: "<repo>", name: "CLOUDFLARE_API_TOKEN", value: token.value });
    yield* GitHub.Secret("cf-account", { owner: "<org>", repository: "<repo>", name: "CLOUDFLARE_ACCOUNT_ID", value: Redacted.make(accountId) });
    // + GitHub.Environment("production", { reviewers, deploymentBranchPolicy }) and prod-account token if prod is a separate account
  }));
```

### 9.3 Environments, CI and local dev

- **Stages**: `dev_<user>` (everything local in workerd; Option B needs a reachable Neon dev branch), `pr-<n>` (full stage, seeded by an `Action("Seed", …)` with synthetic learners), `staging`, `prod` in its own Cloudflare account and profile. Worktree-safe scripts derive the stage from the worktree directory (`live_${USER}_$(basename …)`), and `AGENTS.md`/`CLAUDE.md` tells agents never to run `alchemy` directly; this matters because the work is spread across many Claude threads.
- **CI** (GitHub Actions, our own workflow rather than the root Action): `check` (typecheck, unit tests, migration-order check), `preview` (`alchemy deploy --stage pr-<n>` then e2e against the preview URLs; same-repo PRs only), `cleanup` on PR close (refuse anything not `pr-*`, then `alchemy destroy`), `staging` on push to main, then `prod` behind a protected GitHub Environment with `alchemy plan` printed first. One concurrency group per stage, never cancel in progress. A nightly sweeper destroys orphaned `pr-*` stages. `neon-sql-ci.md` §7.4 has the full YAML.
- **Tests**: `Test.make({ providers, dev: true })` runs the MCP tool flows against local workerd on every PR; the same file runs against the `pr-<n>` stage in CI. Use `Test.getWhenReady` for propagation and bounded `Effect.repeat` for queues/alarms.
- **Drift**: a scheduled `alchemy drift --stage prod` job alerts on exit code 2 or 3.
- **Pinning**: exact versions for `alchemy`, every `@alchemy.run/*` and `effect`, upgraded together (Renovate group), with a staging deploy before prod.

### 9.4 Milestones (against the design doc's M0–M4)

- **M0**: Stack with Api Worker + global D1 + `apiKey` bearer tokens + MCP tools + local dev + `pr-<n>` previews. Learner state can start in the global D1 or straight in the Learner DO.
- **M1**: Effect UI web app with magic link; Learner DO with review timers; Notifications queue + Resend.
- **M2**: ts-fsrs; export and erase; Telemetry + Axiom; drift job; prod in its own account.
- **M3**: OAuth 2.1 + PKCE + DCR for claude.ai connectors (Better Auth provider plugin or `workers-oauth-provider`), Turnstile on `/register` consent, scopes `tutor.read`/`tutor.write` enforced in middleware.
- **M4**: hosted agent on `@effect/ai-anthropic`; optional move of the core to `@alchemy.run/domain` once it stabilises.

## 10. Where Alchemy doesn't fit (or costs more than it gives)

1. **Beta churn and bus factor.** Breaking changes most releases, a state format that already broke once, Domain and Effect UI both brand new, one dominant maintainer. Budget a day per upgrade and keep app logic in plain Effect services so Alchemy stays the wiring, not the domain.
2. **The design doc's current stack.** No Vercel or Supabase provider. If the team stays on Next.js/Vercel, Alchemy can only manage the Neon and GitHub pieces, which isn't worth the cost.
3. **MCP and OAuth.** Nothing built in; `toMcp` is not connector-ready; the Workers MCP transport depends on Effect's MCP server and the 2026-07-28 protocol question.
4. **Magic-link email.** Cloudflare `send_email` only reaches verified addresses; we need Resend/Postmark.
5. **Postgres RLS on Neon.** Neon API roles bypass RLS; least privilege must be built in SQL migrations.
6. **Previews.** `preview.of` doesn't isolate service bindings, crons or queues, so PRs need full stages; with Option A, preview data starts empty (seed it); with Option B, the 10-branch Neon quota counts open PRs and dev stages.
7. **DO-side migrations** apply lazily per learner on activation, not at deploy, so failures surface at runtime; cross-learner analytics need a projection.
8. **Hyperdrive caches reads for 60 s** by default; turn caching off for schedule and evidence paths.
9. **Cron failures are swallowed**, queues' DLQs are not alerted, and DO callbacks are at-least-once: we must add logging, metrics and idempotency keys.
10. **State holds recoverable secrets**, `nuke` is account-wide, the root Action is pinned to `@main` with a `staging-<n>` naming mismatch.
11. **Effect UI** is preview-only, not on npm, and its SSR can't use Alchemy's Effect bindings; keep the API in its own Worker so the frontend can be swapped.

## 11. Open questions to verify before committing

1. Does claude.ai's connector client speak MCP protocol 2026-07-28 (sessionless)? If not, the Workers MCP endpoint must hold sessions in a Durable Object (Ratstack's approach) or use another transport.
2. Do Better Auth 1.7's magic-link and OAuth-provider plugins work through `@alchemy.run/better-auth` on D1 (transaction needs), or do they push the global store to Postgres via Hyperdrive?
3. Is `RemovalPolicy.protect()` piped onto a Worker the right way to guard the Learner class, and does `Alchemy.Stack.useSync` accept full Worker props as in the sketch? (Both appear in the docs, not together.)
4. Does the documented AI Gateway BYOK (`AI.ProviderKey`) work with `@effect/ai-anthropic`? Until verified, use `Config.Redacted("ANTHROPIC_API_KEY")`.
5. Which doc is right about Website bindings in `alchemy dev`: `frontend/vite.mdx` (real cloud) or `local-development.mdx` (local simulators)?
6. Cost check of DO-per-learner vs Neon at the expected learner count (system-design flagged a pricing-page conflict).

## 12. Answers to other threads' open questions

- `system-design.md` Q1 (Durable Object per learner vs pooled Postgres with RLS): Alchemy supports both end to end. DO-per-learner is the more Alchemy-native path (typed DO RPC, per-object SQLite migrations, alarm-backed callbacks, WebSocket RPC, jurisdictions, and Domain if wanted) and costs lazy per-learner migrations and projections for cross-learner reads. Postgres costs RLS hand-work on Neon (roles bypass RLS), Hyperdrive cache tuning and a second vendor, and buys deploy-time migrations and real per-PR data branches. From the infra side, there is no blocker either way; the lean is Option A with the global store in D1.
- `system-design.md` Q2 (own authorization server vs hosted IdP): Alchemy has no IdP provider (no WorkOS or Auth0 package), so a hosted IdP would be configured outside the stack. `workers-oauth-provider` can be hosted as an async Worker; Better Auth's provider plugin keeps everything in the Effect Worker but is unverified here.
- `ratstack.md` (OAuth/DCR left to the Alchemy thread): confirmed missing from Alchemy; see §7.2 and §11.2.
