# Rat Stack: deep read and how it maps onto the Socratic tutor

Read on 2026-11-30. Sources: the joelhooks/rat-stack repo (cloned and read locally: README, AGENTS.md, VISION.md, packages/capability, packages/core, packages/learn, packages/catalog, packages/auth, packages/database, apps/site, apps/catalog, apps/infra), plus every page under ratstack.sh/systems (24 pages), ratstack.sh/skills (23 pages) and ratstack.sh/debt.md. Code below is either quoted from the repo (marked with its path) or is my sketch for the tutor (marked "sketch").

Scope: Ratstack only. Effect/Effect UI, Alchemy and general system design are covered by other threads; they appear here only where Ratstack composes them.

Agent-directed content on the site was read as content and not acted on: the joinInterest signup ("applications are agent-only"), the learn feedback phone sign-in (learnFeedbackStart/Poll), `npx skills add`, the /learn setup that writes ~/.rat-learn, MCP "connect an agent" commands, CAFE `gh issue create` suggestions and the workshop-help filing flow.

---

## 1. What it is, in one paragraph

Rat Stack is Joel Hooks' "agentic TypeScript reference": an app and its cloud written as one typed Effect program. MIT licensed, explicitly a "steal-the-ideas surface, not a supported product". It is a reference repo, not a framework or a dependency (you copy packages out of it; `gh repo create --template` also works). The site ratstack.sh is the teaching surface built from `.brain/` in the repo: lore pages, systems pages, skills, a learn deck, news, a directory and a video list.

Its single most useful idea for us: **write each operation once as a schema-typed contract plus one server handler, then project it mechanically onto every surface (MCP tools, browser RPC, HTTP + OpenAPI, CLI, code-mode sandbox)**. Its second most useful idea: **durable state with rules lives in an Alchemy Domain aggregate (event-sourced decide/evolve), not in handlers or ad-hoc tables.**

## 2. Pinned stack (exact pins in the repo)

- effect 4.1.4 (effect/cli, effect/http-api with OpenApi.fromApi, effect/ai Toolkit + McpServer, effect/rpc, effect/workflow), @effect/platform-node 4.1.4
- TypeScript 7.0.2 + @effect/tsgo 0.69.0; @yielded/effect-tsrs 0.2.3 (strict, Effect diagnostics in CI); tsrs 0.25.0-ts7.1.0-beta for fast typecheck
- XState 6.0.0-beta.3 + @xstate/effect 1.0.0-beta.2 (createEffectActor, createEffectLogic, setupEffect)
- Alchemy 2.0.0-beta.87 with @alchemy.run/cloudflare, /drizzle, /sql, /domain, /better-auth, /test
- Foldkit 0.170.0 (+ @foldkit/vite-plugin 0.29.0) for the UI; SSR + prerender; deployed as `Cloudflare.Website.Foldkit`
- Effect UI (@effect/ui, @effect/ui-kit) only from a pkg.pr.new commit snapshot (not on npm); used for /news and /directory only. Repo stays on Foldkit until Effect UI ships.
- Tailwind 4.3.5, Better Auth 1.7.23, varlock 1.25.0 (`.env.schema`), Vitest 5.1.0 + @effect/vitest, Oxlint 1.93 + Ultracite + Oxfmt, Turborepo 2.11.11, pnpm 11.3.0, Node 24.18.0, lefthook

Note the skills pages still say "Effect 4.0.0" in places while the repo pins 4.1.4; trust the repo.

## 3. Architecture

Layering, enforced by lint: `apps → core → capability → Effect/XState`.

- `packages/capability`: the only place surfaces are built. defineContract, implement, Approval, CallWatch, and projections (toCommand, toHttpApi, toToolkit, toRpcGroup/toRpc, toCodeMode, toWebMcp). Lint rule `no-hand-rolled-surface` bans Rpc.make / RpcGroup.make / HttpApi* / Tool.make / Toolkit.make anywhere else.
- `packages/core`: contracts, domain services as ports (Context.Service), pure models, XState machines. No adapters (`no-core-adapters`).
- Cartridges (packages/*): auth, database, flags, events, crash, learn, catalog, wiki, motion, turbo-cache. Each is a package plus one `Layer.provide` / Stack line.
- `apps/site`: the Cloudflare Worker ("Mischief") serving HTTP, MCP, A2A, code mode, discovery docs. `apps/web`: Foldkit reader. `apps/catalog`: a Worker hosting a Domain model. `apps/cli`: effect/cli. `apps/infra/alchemy.run.ts`: the single `Alchemy.Stack("RatStack", …)`.

Request paths:
- **Agent**: `/mcp` → `McpServer.layerHttp` → toolkit from `toToolkit(capabilities)` → `implement`ed handler → services → cartridge (DO / D1).
- **Browser**: Foldkit Message → update → named `Command.define` → `RpcClient` over `toRpcGroup(contracts)` at `/rpc` → the public Worker forwards to a private `Cloudflare.Workers.RpcWorker` (RpcBackend) → same handler.
- **Code mode**: model writes a JS function body → sandbox (Node subprocess locally, Worker Loader dynamic worker on Cloudflare) → each `tools.X()` is validated against X's schema and runs X's handler.

### The cartridge test (VISION.md)
A cartridge is labeled, pushes in with one package + one Layer line, pulls out by deleting it with the gate still green, declares its own cloud resources, and is easy to trash. "Layers are composable SaaS": the service tag is the API, a Layer is a vendor that brings its own infra, typed errors are the SLA.

### Project law (AGENTS.md), the parts that matter for us
- Schemas are the contract; JSON Schema and OpenAPI are derived, never hand-written.
- Durable state belongs to Alchemy Domain: aggregates, sagas and atomic commits own the lifecycle. A model never duplicates its aggregate in XState.
- In-process lifecycles are XState machines (a `createEffectLogic` per side effect; never return an Effect from an inline XState callback).
- The sandbox is a surface, not a bypass.
- Property and model tests over example tests; plant a bug to prove each test.
- Error text: `<what>. <why>. Fix: <step>`.
- No prose comments (lint); type assertions need a `SAFETY:` line; directives need a reason after `--`.
- Measure before setting any timeout, rate cap, batch size or concurrency limit.

## 4. Every feature, by area

### 4.1 Capability contracts (packages/capability)

`defineContract(name, { description, input, output, failure, annotations, needsApproval?, http? })`
- input/output/failure are Effect Schemas (`Schema.Struct`, `Schema.TaggedError`).
- annotations: `readOnly`, `destructive`, `idempotent`, `openWorld`, `title` (defaults applied). They become MCP tool annotations.
- `http: { method, path }`; path params are type-checked against input fields (`RouteParamsCheck`). Default is `POST /<name>`.
- `needsApproval: true` adds an `Approval` requirement and widens failure to include `ApprovalDenied` on every surface. Default composition is `Approval.denyAll`; HTTP maps denial to 403.

`implement(contract, handler)` (packages/capability/src/implement.ts) wraps the handler:
```ts
const implementationHandler = (input) => Effect.gen(function* () {
  const watch = yield* CallWatch;
  const run = contract.needsApproval
    ? Effect.gen(function* () {
        const approval = yield* Approval;
        yield* approval.approve(contract.name, input);
        return yield* handler(input);
      })
    : handler(input);
  return yield* watch.around(contract, input, run);
});
```
- `CallWatch` is a `Context.Reference` defaulting to pass-through; devtools and audit plug a recorder in.
- `aroundHandlers(capabilities, around)` wraps a whole list (e.g. a write gate that serializes and audits approval-gated writes).

Projections:
- `toCommand` → effect/cli command (aliases via `Command.withAlias`).
- `toHttpApi(id, caps, { provide: hooks, decodeRefusal })` → effect/http-api group "capabilities" + OpenAPI. Declared failures default to 422; undeclared failures become defects (500). Hooks become `HttpApiMiddleware` that provide services.
- `toToolkit(caps)` → `{ toolkit, layer }` using effect/ai `Tool.make` with annotations; empty-input contracts become dynamic tools.
- `toRpcGroup(contracts)` → browser-safe group (contracts only, no handlers). `toRpc(caps)` → server handlers layer. `wireFailureSchema` strips `cause` so internals never cross the wire.
- `toCodeMode` → two tools: `search` (ranked TypeScript signatures within a token budget, default ~2,000 tokens; declarations "inline" or "search") and `execute` (async function body with `tools` in scope). Results: `result, logs, toolCalls, truncated`; failure `ExecuteError {kind, message, tag, logs, toolCalls, truncated}`. Max 8 concurrent tool calls, maxToolCalls, maxOutputBytes.
- `toWebMcp` → registers read tools with `document.modelContext` (W3C draft; Chrome origin trial) through the RPC client.
- `mcpSkillOptions(skill)` → serves a skill directory as MCP skills (`skill://rat-stack/<name>/SKILL.md`, SEP-2640 beta: skills/list with sha256 digests, resources/read for files).

Sandbox (code mode):
- Node: subprocess with `--permission`, 10 s wall clock, 1 s per synchronous evaluation, SIGTERM then SIGKILL after 250 ms.
- Cloudflare: `WorkerLoader.load({ globalOutbound: null, limits: { cpuMs, subRequests }, … })`, an RpcTarget dispatcher guarded by `Semaphore(8)`. No imports, exports or fetch in guest code.
- Hosted rate limits: 120 req/IP/60 s; execute 6/IP and 300 total per 60 s (Cloudflare RateLimit bindings; counters are per location).

### 4.2 Hosted MCP (apps/site/src/mcp-surface.ts)
```ts
export const toolkitProjection = toToolkit(capabilities);
export const modernMcpProtocols = [McpProtocol.v2026_07_28] as const;
const mcpTransport = (protocols) => McpServer.layerHttp({
  allowedOrigins: [...], description, instructions,
  name: "sh.ratstack/rat-stack", path: "/mcp", protocols, version: "0.2.0", websiteUrl,
});
export const mcpLayer = (protocols, feedback = false) => Layer.mergeAll(
  feedback
    ? McpServer.toolkit(authenticatedToolkitProjection.toolkit).pipe(Layer.provide(authenticatedToolkitProjection.layer))
    : McpServer.toolkit(toolkitProjection.toolkit).pipe(Layer.provide(toolkitProjection.layer)),
  mcpContent,
).pipe(Layer.provide(mcpTransport(protocols)));
```
- Two protocol families: 2026-07-28 is stateless (each request carries `MCP-Protocol-Version` and `Mcp-Method` headers, no initialize). Legacy 2025-11-25 / 06-18 / 03-26 / 2024-11-05 get sessions held in a Durable Object.
- A separate authenticated toolkit is mounted for signed-in feedback, i.e. different tool sets per auth level.
- Discovery: `/.well-known/mcp.json`, `/.well-known/agent-card.json` (A2A), `/openapi.json`, `/.well-known/agent-skills/index.json`, `/llms.txt`. Docs served as MCP resources.

### 4.3 Alchemy Domain (packages/catalog, apps/catalog)
The pattern the tutor's learner state should copy.
```ts
// packages/catalog/src/Item/Item.aggregate.ts
export class Item extends Domain.Aggregate("Item", {
  id: ItemId, state: ItemState,
  initial: { kind: null, sightingKeys: [], decision: "undecided" },
  commands: [RecordSighting, Keep, Drop],
  decide: {
    Keep: (state, command) => state.kind === null ? new UnseenItem()
      : state.decision === "kept" ? [] : [new ItemKept({ why: command.why })],
    ...
  },
  evolve: { ItemKept: (state) => ({ ...state, decision: "kept" }), ... },
}) {}

// Keep.command.ts
export class ItemKept extends Domain.Event("ItemKept", { why: Schema.NonEmptyString }) {}
export class Keep extends Domain.Command("Keep", {
  target: ItemId, middleware: [OperatorToken],
  input: { why: Schema.NonEmptyString }, events: [ItemKept], rejects: [UnseenItem],
}) {}

// UnseenItem.rejection.ts
export class UnseenItem extends Domain.Rejection("UnseenItem", {}, {
  description: "Record a sighting before deciding whether to keep or drop the item.",
}) {}
```
- `Domain.View` folds events for one key (ItemHistory: emit + evolve, middleware-guarded).
- `Domain.Projection` copies events into an index store (CatalogIndex → D1 via a `CatalogStore` port), keyed `stream:seq` so redelivery is idempotent; different content at the same position fails loudly; bad input goes to a quarantine table; checkpoint advances only after a durable write.
- `Domain.Query` reads the index (`paged: true`, `waitsFor: [CatalogIndex]`, keyset cursor, default 50 / max 200).
- `Domain.Model("Catalog", { aggregates, views, projections, queries })`, `Domain.Api("CatalogOperatorApi", { model, commands, views, streams, queries })` gives HTTP/RPC surfaces for free.
- Auth: `RpcMiddleware.Service<OperatorToken, { provides: Operator }>()(…, { error: Unauthorized })`.
- Hosting (apps/catalog/src/CatalogWorker.ts):
```ts
const CatalogLive = OperatorTokenLive.pipe(
  Layer.provideMerge(Catalog.layer(CatalogHandlers)),
  Layer.provideMerge(D1CatalogStore),
  Layer.provide(DomainCloudflare.layerDurableObjects()),
);
export default class CatalogWorker extends Cloudflare.Worker<CatalogWorker>()("CatalogWorker",
  /* props: env, main, observability */,
  Effect.gen(function* () { const api = yield* OperatorApi; return { fetch: api.fetch }; })
    .pipe(Effect.provide(CatalogLive)),
) {}
```
  One aggregate instance per Durable Object; the event log is authoritative; views are rebuildable. The Stack adds it with `yield* CatalogWorker.pipe(retain(stage === "prod"))`.
- Limits the systems page states: DO SQLite key+value cap of about 8 MB (the wiki cartridge nearly hits it), D1 index lags committed events, one corrupt index row fails the whole query.

### 4.4 Auth (packages/auth)
- Better Auth via `@alchemy.run/better-auth`, storage from the database cartridge. Email + password under /auth. Off by default (`AUTH_ENABLED`).
- `CurrentPersonMiddleware` (RpcMiddleware) looks up the session per RPC call and provides `CurrentPerson`; only `Unauthenticated` crosses the wire (session lookup errors are logged and turned into defects).
- The feedback flow uses Better Auth's device-authorization plugin but disables the stock `/auth/device/token` (it would hand the agent a full session) and issues a feedback-only credential instead. That separation, "agent gets a narrow credential, never the human's session", is the right shape for us.
- `@rat-stack/auth/devtools` adds `runAsPerson` and test people, dev only (lint `no-devtools-in-production`).

### 4.5 Database (packages/database)
- One job-shaped port (`RunLog.record`, `RunLog.listRecent`); callers never see SQL or Drizzle.
- `DatabaseVendor` is a tagged enum: `D1 { database }` or `HyperdrivePostgres { connection, migrationUrl }`. Drizzle schemas and migrations per vendor.
- Tests run twice: D1 on local SQLite and Postgres on PGlite. Swapping vendors in production is not tested.
- Hyperdrive pool leased per query, released after 250 ms idle (the page calls 250 ms a guess).
- Errors: `InvalidDatabaseInput` vs `DatabaseError`. Ids are UUIDv7; time from Effect's clock. Reads bounded (1 to 100).

### 4.6 Learn (packages/learn + core/learn-*): the closest analogue to the tutor
- Source-derived concept cards (id, claim, summary, prerequisites, references, routePath, snippet, diagram ≤30×12).
- Familiarity 0 to 3 (new, introduced, familiar, fluent) plus dismissed. Events: `shown` (with depth), `used`, `got-it`, `skipped`, `dismissed`, each with `at` and `version: 1`.
- `explanationDepth` picks walkthrough / paragraph / line / none. New → walkthrough; introduced → line, paragraph again after 7 days; fluent → silent until asked or 90 days idle.
- `foldConcept` is a pure fold over events; `mergeProgress` merges two progress records with max semantics (CRDT-like, order-independent).
- Recording discipline (skills/learn): record `used` only on the operator's own code; `got-it`/`skipped` only from the operator's words; never infer understanding from silence. This is the same honesty rule as the tutor's "levels need evidence".
- Public capabilities are stateless: the client supplies progress and gets a new one back; "the public server stores nothing". The local adapter keeps `log.jsonl` (append-only, authoritative) with `cards.jsonl` and `tasks.jsonl` rebuildable from it. Port: `LearnerProgress` (next, record, read).
- Gap stated on the page: feedback writes are not replay-idempotent.

### 4.7 Flags (packages/flags)
- Typed flags with owner, schema, default and a literal `removeBy` date (lint enforced). Lifecycle declared → rollingOut → on → removed.
- Writes are CLI-only and approval-gated; a ledger writes a Pending key before the approval gate and a completion key after.
- Authoritative adapter: one Durable Object per flag and scope commits value + receipt + dirty marker in one transaction; an alarm projects to KV (KV is eventually consistent, 60 s+).

### 4.8 Durability patterns (skills/durability, systems/durability)
"Effect is not BEAM": durability lives in storage, not in fibers. Seven patterns: lease a connection per query; answer at commit and dispatch off the request (waitUntil + an idempotency-keyed sweep); one timeout per provider at the boundary; bound in-flight work; scope waiters to the request (no module-level Deferred/Cache/Semaphore in Workers, lint `shared-waiters`); climb flags with a ledger; fail open on liveness, closed on harm. Named Effect APIs: effect/workflow (Workflow, Activity, Activity.idempotencyKey, DurableClock, DurableDeferred), PersistedQueue, Schedule.exponential/jittered.

### 4.9 Other cartridges
- events: one JSON event per request → Cloudflare Pipelines → Iceberg in R2 (Basin), query keys with credentials/emails/codes stripped.
- crash (R2), devtools (`rat_*` list/read/dispatch/replay/diff via CallWatch and ActorWatch, dev only), wiki (in-memory Domain model with ValidateBatch/CommitBatch/Rollback), motion, prompts (`listPrompts`/`getPrompt`), mdfx, turbo-cache.

### 4.10 The fence (tooling)
Type-aware Oxlint with custom rules (boundaries, patterns, no-comments, Effect tests, XState+Effect), Effect diagnostics via effect-tsrs in CI, lefthook running check + test before every commit, and a VCS policy script that blocks `--no-verify` and hook bypasses. 258 suppression directives listed with reasons in debt.md.

### 4.11 Skills worth reading as playbooks
add-a-capability, add-a-store, add-a-lifecycle-machine, model-a-protocol (TLA+ via tla-ts, "Not checked is never a pass"), query-design (keyset paging, no OFFSET, count statements in tests), test-behaviour (property / model / Foldkit scene / one-seam example), uncomplect, keep-or-cut, security-audit.

## 5. How it composes with Effect and Alchemy

- Effect is the whole program: Schema for contracts, Context.Service ports, Layers as cartridges, effect/rpc + effect/http-api + effect/ai McpServer + effect/cli as the transports. Ratstack adds no runtime of its own; its value is the projection layer and the rules.
- Alchemy is the cloud half of the same program: `Alchemy.Stack` declares Zone, DNS, Workers, D1, KV, R2, Durable Objects, RateLimits and WorkerLoader as Effect resources. Cartridges declare their own resources, so adding one is one line in the Stack. `@alchemy.run/domain` supplies event-sourced aggregates hosted on Durable Objects with their own Api projections.
- The seam between them: Ratstack capabilities are request/response operations; Domain commands are state transitions. Capability handlers call into Domain (or Domain's own Api is mounted directly for operator surfaces).
- Ecosystem notes from the site's news: effect 4.1.3 added experimental Cloudflare Cluster (durable entities and workflows); Alchemy beta.87 had breaking Domain changes (handlers move onto Layers); McpTask exists for long-running MCP tools; a Domain Z3 invariant checker is in review; an `@alchemy.run/domain` Foldkit adapter exists.

## 6. Maturity and gaps

- Betas everywhere that matters: XState 6 beta, @xstate/effect beta, Alchemy 2 beta (with breaking Domain changes at beta.87). Effect UI is not on npm.
- Self-declared unproven claims: removing a binding being a type error, importing alchemy.run.ts being pure, vendor swap, next-action (HATEOAS) links.
- No support promise; huge repo (about 2,200 files); some site content is generated or mid-rewrite.
- Type erasure across projections: to-toolkit.ts, to-rpc.ts and to-http-api.ts disable Effect diagnostics file-wide because the checker "cannot distinguish that boundary from a leak".
- The tooling cost (custom lint plugins, three type checkers, hooks) is real; it pays off for a team, less so for a weekend M0.

## 7. Mapping onto the tutor

Design doc recap: learners, topics, skills, mastery, checks (append-only), level_changes, misconceptions, sessions, clients; server-enforced level rules in set_level; ladder scheduler then ts-fsrs; 10 MCP tools; SKILL.md as an MCP prompt; bearer then OAuth (PKCE + DCR); web app with an optional first-party agent.

### 7.1 What Ratstack should own (copy, don't depend)
1. **The capability layer** (copy `packages/capability`): each of the 10 tools becomes a `defineContract` + `implement`. One schema source produces the MCP server for learners' agents, typed RPC for the web app, an OpenAPI HTTP API, a CLI for admin and tests, and optionally code mode. This replaces mcp-handler and hand-written zod tool schemas.
2. **Learner state as a Domain aggregate**: one `LearnerTopic` aggregate per (learner, topic). `decide` holds every level rule, so no surface can bypass them. Events are the append-only evidence log the design doc already wants (checks + level_changes become events).
3. **Read side as views and projections**: mastery map per topic (View), due-review queue and cross-topic dashboard (Projection into D1 or Postgres, keyset-paged Query).
4. **Auth middleware**: Better Auth cartridge for humans, an RpcMiddleware that provides `CurrentLearner` and `CurrentClient` to every handler, narrow agent credentials (the learn-feedback pattern), per-client revocation.
5. **The learn fold and merge ideas** for the scheduler and retention decay (pure folds, property-tested).
6. **Skills over MCP** for SKILL.md (`mcpSkillOptions`, `/.well-known/agent-skills`) in addition to the MCP prompt.
7. **CallWatch as the audit recorder** ("which agent wrote this"), Approval for destructive tools.

### 7.2 Sketch: contracts (packages/core/src/tutor-contracts.ts)
```ts
// sketch
export const LevelSchema = Schema.Literals([0, 1, 2, 3, 4, 5]);
export const StoredText = Schema.String.check(Schema.isMaxLength(500));

export class RaiseNotEarned extends Schema.TaggedError<RaiseNotEarned>()("RaiseNotEarned", {
  skillId: SkillId, from: LevelSchema, to: LevelSchema, reason: Schema.String,
}) {}
export class UnknownSkill extends Schema.TaggedError<UnknownSkill>()("UnknownSkill", { skillId: SkillId }) {}

export const recordCheck = defineContract("record_check", {
  description: "Record one check the learner attempted. Fix: call start_session first.",
  input: Schema.Struct({
    sessionId: SessionId, skillId: SkillId,
    kind: Schema.Literals(["recall", "apply", "explain", "edge_case", "teachback", "review"]),
    correct: Schema.Boolean, prompted: Schema.Boolean,
    question: StoredText, answerSummary: StoredText,
  }),
  output: Schema.Struct({ checkId: CheckId, level: LevelSchema, nextReviewAt: Schema.NullOr(Schema.DateTimeUtc) }),
  failure: Schema.Union([UnknownSkill, SessionClosed]),
  annotations: { readOnly: false, idempotent: false, destructive: false, title: "Record a check" },
});

export const setLevel = defineContract("set_level", {
  description: "Raise or lower a skill's level. The server checks the evidence rules.",
  input: Schema.Struct({ skillId: SkillId, to: LevelSchema, reason: StoredText }),
  output: Schema.Struct({ level: LevelSchema }),
  failure: Schema.Union([UnknownSkill, RaiseNotEarned]),
  annotations: { idempotent: true, title: "Set a skill level" },
});

export const getDueReviews = defineContract("get_due_reviews", {
  description: "List skills due for review, oldest first.",
  input: Schema.Struct({ topicId: Schema.optional(TopicId), limit: Schema.Int.check(Schema.isBetween(1, 50)) }),
  output: Schema.Struct({ items: Schema.Array(DueReview), next: Schema.NullOr(Cursor) }),
  annotations: { readOnly: true, idempotent: true },
  http: { method: "GET", path: "/reviews/due" },
});

export const archiveTopic = defineContract("archive_topic", {
  description: "Archive a topic and hide it from agents.",
  input: Schema.Struct({ topicId: TopicId }), output: Schema.Void,
  annotations: { destructive: true },
  needsApproval: true,   // web app approves; agents get Approval.denyAll
});

export const tutorContracts = [listTopics, getTopic, createTopic, editSkillMap, startSession,
  recordCheck, setLevel, noteMisconception, getDueReviews, endSession] as const;
```
Note `RaiseNotEarned` carries a reason the agent can read and act on, following Ratstack's `<what>. <why>. Fix: <step>` rule ("Level 4 needs a check on a different day. Last correct check was today. Fix: schedule a review for tomorrow.").

### 7.3 Sketch: the aggregate holds the level rules
```ts
// sketch: packages/tutor/src/LearnerTopic/LearnerTopic.aggregate.ts
export class LearnerTopic extends Domain.Aggregate("LearnerTopic", {
  id: LearnerTopicId,                       // `${learnerId}:${topicId}`
  state: LearnerTopicState,                 // skills: Record<SkillId, { level, checks: CheckSummary[], failedReviews }>
  initial: { skills: {}, diagnosticDone: false, archived: false },
  commands: [RecordCheck, SetLevel, EditSkillMap, NoteMisconception, CompleteDiagnostic],
  decide: {
    RecordCheck: (s, c) => !(c.skillId in s.skills) ? new UnknownSkill({ skillId: c.skillId })
      : [new CheckRecorded(c), ...autoLower(s, c)],          // 2 failed reviews → LevelLowered
    SetLevel: (s, c) => {
      const skill = s.skills[c.skillId];
      if (!skill) return new UnknownSkill({ skillId: c.skillId });
      const verdict = canRaise(skill, c.to, s.diagnosticDone, c.at);   // pure, property-tested
      return verdict._tag === "Refused" ? new RaiseNotEarned(verdict) : [new LevelChanged({ ...c, from: skill.level })];
    },
    ...
  },
  evolve: {
    CheckRecorded: (s, e) => addCheck(s, e),
    LevelChanged: (s, e) => setSkillLevel(s, e.skillId, e.to),
    LevelLowered: (s, e) => setSkillLevel(s, e.skillId, e.to),
    ...
  },
}) {}

// sketch: the rules from the design doc as one pure function
export const canRaise = (skill, to, diagnosticDone, now) => {
  if (to <= skill.level) return Allowed;
  if (!diagnosticDone && to <= 3) return Allowed;              // diagnostic may place up to 3
  if (to - skill.level > 1) return refuse("one level per raise");
  const correct = skill.checks.filter((c) => c.correct);
  if (correct.length < 2 || !correct.some((c) => !c.prompted)) return refuse("needs 2 correct checks, one unprompted");
  if (to === 4 && !correct.some((c) => !sameDay(c.at, now))) return refuse("level 4 needs a check on a different day");
  if (to === 5 && !(has(correct, "edge_case") && has(correct, "teachback"))) return refuse("level 5 needs edge_case and teachback");
  return Allowed;
};
```
Why an aggregate rather than a `set_level` handler over Postgres rows: the rules run inside the single writer for that (learner, topic), so two agents racing on the same skill cannot both raise it; replaying the event log reproduces every level change with its evidence; and new surfaces (the web app, a future first-party agent) cannot skip the rules because they all go through the same command.

### 7.4 Sketch: read side
- `MasteryMap` View keyed by LearnerTopic: levels per skill, last check, open misconceptions. Feeds get_topic and the ASCII map.
- `ReviewQueue` Projection into D1 (or Postgres via Hyperdrive): one row per (learner, skill) with `due_at`, keyed `stream:seq` for idempotent redelivery. `DueReviews` Query with keyset paging on `(due_at, skill_id)`.
- Scheduler as a pure fold over CheckRecorded events: ladder 1/3/7/14/30/60 days first, ts-fsrs later behind the same function signature, both covered by `it.prop` (e.g. "a correct review never moves due_at earlier", "a failed review never increases the interval").

### 7.5 Sketch: surfaces and auth
```ts
// sketch: apps/api/src/mcp.ts
const tools = toToolkit(tutorCapabilities);          // implement(...) for each contract
export const mcpLayer = Layer.mergeAll(
  McpServer.toolkit(tools.toolkit).pipe(Layer.provide(tools.layer)),
  tutorSkillContent,                                 // SKILL.md as MCP prompt + skill:// resources
).pipe(Layer.provide(McpServer.layerHttp({
  path: "/mcp", name: "tutor", version: "0.1.0",
  protocols: [McpProtocol.v2026_07_28, /* legacy versions via DO sessions if needed */],
  instructions: "Read the socratic-tutor skill before teaching.",
})), Layer.provide(LearnerAuthLayer));

// sketch: auth middleware for both RPC and MCP
export class LearnerToken extends RpcMiddleware.Service<LearnerToken, {
  provides: CurrentLearner | CurrentClient;
}>()("Tutor/LearnerToken", { error: Unauthenticated }) {}
// Live layer: verify bearer (hashed in DB) or OAuth access token, check client not revoked,
// check scope (tutor.read vs tutor.write against contract.annotations.readOnly), provide both services.

// sketch: web app RPC
export const TutorRpc = toRpcGroup(tutorContracts);  // browser-safe
// Foldkit/Effect UI client: RpcClient.layerProtocolHttp({ url: "/rpc" }) + RpcSerialization.layerJson
```
- Scope check can be derived: readOnly contracts need `tutor.read`, everything else `tutor.write`. That keeps the scope map from drifting from the tool list.
- CallWatch recorder writes (client id, tool, input hash, outcome) for the per-client audit view and for "revoke this client and show what it wrote".
- OAuth with PKCE + DCR (needed for claude.ai connectors) is not in Ratstack; Better Auth has an OIDC/MCP plugin, but that is the Alchemy/system-design threads' call.

### 7.6 What to take, what to skip (keep-or-cut applied)
Take: packages/capability (contract, implement, approval, call-watch, to-toolkit, to-rpc-group/to-rpc, to-http-api, to-command, skill-bundle), the Domain aggregate/view/projection/query pattern, the auth middleware shape, the database vendor port + dual-backend tests, the durability rules, property/model testing, the error-text rule.
Defer: code mode (useful later for "summarize my progress across topics" in one call, not needed for M0), WebMCP, flags, events/analytics, crash, devtools.
Skip: site content machinery (.brain, mdfx, lore, wiki), interest/intake, catalog, tube, motion, turbo-cache, the full fence (adopt the boundary lint rules later, not the whole toolchain).

### 7.7 Suggested milestone fit
- M0: contracts + implement + toToolkit + McpServer.layerHttp on a single Worker with D1, aggregate for LearnerTopic, bearer token, CLI projection for local testing. Skip XState unless a real in-process lifecycle shows up (a session timeout might be one).
- M1: toRpcGroup + web app (Foldkit now, Effect UI when it ships), MasteryMap view, ReviewQueue projection.
- M2: OAuth + DCR, per-client revocation, CallWatch audit.
- M3+: ts-fsrs, code mode, first-party agent using the same toolkit.

## 8. Where it doesn't fit, or costs more than it gives

- **It replaces the stack in the design doc.** Ratstack is Cloudflare-first (Workers, D1 or Hyperdrive, Durable Objects, Alchemy). Next.js on Vercel with mcp-handler and Drizzle on Postgres does not use any of this. Choosing Ratstack's patterns effectively chooses the doc's alternative (Workers + D1), plus Durable Objects.
- **Beta churn**: Alchemy Domain had breaking changes at beta.87; XState 6 and @xstate/effect are betas. Expect upgrades to cost a day each.
- **Effect UI isn't on npm**; the web app would start on Foldkit (also 0.x) or on plain React with an RPC client.
- **It's a reference, not a library.** We copy packages/capability and own it. Its type erasure in projections is suppressed, not solved.
- **DO size limit**: one aggregate per (learner, topic) stays far below the ~8 MB DO SQLite cap if checks store summaries (500-char cap) and old checks compact into a snapshot. One aggregate per learner across all topics would not.
- **Cross-learner and cross-topic queries** (dashboards, "what's due today across everything") must go through projections, which lag the event log. Fine for reviews, not for anything that must read its own write; use the View for that.
- **Tooling weight**: custom Oxlint plugins, three type checkers and commit hooks are excellent for a team and slow for a weekend M0. Adopt the boundary rules once there are two or more people.
- **Unproven parts**: vendor swap D1↔Postgres, next-action links, and "removing a binding is a type error" are self-declared as not yet proven.
- **OAuth/DCR for claude.ai** isn't covered; Ratstack's auth is Better Auth sessions plus narrow device-flow credentials.

## 9. Sources
- https://github.com/joelhooks/rat-stack (README.md, AGENTS.md, VISION.md, packages/capability/src/*.ts, packages/core/src/learn-*.ts, packages/learn/src/*.ts, packages/catalog/src/**, packages/auth/src/current-person-middleware.ts, packages/database/src/vendor.ts, apps/site/src/mcp-surface.ts, apps/site/src/rpc-worker.ts, apps/site/src/sandbox-worker-loader.ts, apps/catalog/src/CatalogWorker.ts, apps/infra/alchemy.run.ts)
- https://ratstack.sh/ and https://ratstack.sh/systems (all 24 system pages), https://ratstack.sh/skills (all 23 skill pages), https://ratstack.sh/debt.md
- Design doc: (no public copy) (read only)
