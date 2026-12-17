# Tutor API design

Dec 1, 2026

## Scope

This is the API and implementation plan for the tutor server on Effect 4. It covers every tutor operation as a typed contract, a verdict on every module Effect exports, and the patterns we adopt.

- **Version read:** effect 4.2.0 (published 2 December 2026) from the published npm tarball, plus the companion packages we would install: @effect/platform-cloudflare, @effect/sql-d1, @effect/ai-anthropic, @effect/vitest, @effect/opentelemetry, @effect/atom-react and @effect/platform-node. Earlier revisions read 4.1.7. The tarball carries no git commit, so the pin is the version plus its npm integrity hash. Pins have since moved to the 4.2.1 patch (published 6 December 2026), where every name this doc uses still exists.
- **Inventory:** 11,236 exports in 595 modules (216 Use, 112 Later, 267 No). The export map below gives every module one line; the full per-export list, with each name's kind and first doc line, is in the attached index (effect-4.2.0-exports.md and .jsonl).
- **Stability:** core modules are stable. Everything under a subpath (ai, rpc, http, http-api, sql, cluster, workflow, persistence, crypto, jose, observability, schema, reactivity and the rest) is marked unstable, meaning its API can change in a minor release. Experimental, beyond that: AgUi, McpClient, CircuitBreaker, graphql, protobuf, Codegen, Glob, TextDiff, Xml, Zip and @effect/platform-cloudflare.
- **Patterns source:** Harry Solovay's talk "Advanced Effect Design Patterns" (Effect Miami 3), read from its full transcript. Each adopted pattern below names its chapter.
- **Design it serves:** Cloudflare Workers, one Durable Object per learner with event-sourced SQLite, D1 for accounts, Alchemy for deploy, and Effect UI on the front end. One contract per capability projects to an MCP tool, a web API endpoint and a CLI command.

### What changed in 4.2.0

This revision moves the design from effect 4.1.7 to 4.2.0. Nothing was removed or deprecated; these are the changes that touch the design.

- **effect/ui is in core.** 110 new modules (components, queries, Commands, routing, HTML host, server rendering, an unstyled kit and test hosts). The web app can import effect/ui and drop the vendored preview tarballs (open question 8). @effect/ui-devtools is on npm at 4.2.0.
- **Typed tool errors.** A failed MCP tool result now carries ToolErrorInfo in its \_meta under website.effect/toolError: a failure with the error's tag, invalid input, or internal. Contract tests and the CLI can branch on it instead of reading text. InputRequired is now a Schema class.
- **Dynamic tool sources.** McpServer.toolSource and registerToolSource serve a computed tool list. Scopes stay on visibility; toolSource is the fallback if a list ever has to be computed per learner.
- **Path params are checked.** HttpApiEndpoint rejects at compile time a path :param that params doesn't declare. Every contract projects to POST /name with no path params, so nothing breaks, but any GET route with a :param must declare it.
- **Cookies are an array.** Schema.Cookies and the Cookies value now hold an array of cookies, not a record keyed by name, so read them with Cookies.get.
- **SqlClient.batch.** Every SqlClient now has batch. On D1 it is the same atomic D1 batch as D1Client.batch, so the table design's batch() writes can use the generic client. Decide-and-append still runs in the Learner object's transactionSync.
- **New helpers worth using.** HttpClient.retryAfterAtMost caps Retry-After waits on the Resend and Anthropic clients; Otlp layers take a tracerSampler ratio; HttpApiMiddleware.layerClientSecurity and HttpApiClient.fromGroup suit the CLI's client; Effect.fn takes captureStackTrace; Context has ServiceNotFoundError.
- **Unchanged.** @effect/platform-cloudflare 4.2.0 has the same source and types as 4.1.7, so open question 1 stands. The research sketches type-check the same at both versions.

## API surface

Every capability is one contract. A contract names its payload, success and error schemas, the scope it needs and its tool annotations; projections turn it into an MCP tool, an HttpApi endpoint, a CLI command and an Effect UI Command. Handlers are written once against the contract and see only services, never a transport.

### Shared schemas

```ts
// packages/domain/src/ids.ts
export const LearnerId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("LearnerId"))
export const TopicId = Schema.String.check(Schema.isStartingWith("tp_")).pipe(Schema.brand("TopicId"))
export const SkillId = Schema.String.check(Schema.isStartingWith("sk_")).pipe(Schema.brand("SkillId"))
export const EventId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("EventId"))
export const SessionHandle = Schema.String.pipe(Schema.brand("SessionHandle"))
export const Level = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 })).pipe(Schema.brand("Level"))
export const Cursor = Schema.String.pipe(Schema.brand("Cursor")) // Base64Url of the last seq

// Learner text is capped and normalized at decode time, so a long note fails as TextRejected, not deep in a handler.
export const ShortText = (max: number) => Schema.Trimmed.check(Schema.isMinLength(1), Schema.isMaxLength(max))

export const CheckOutcome = Schema.Literals(["correct", "partial", "wrong"])
export const CheckKind = Schema.Literals(["recall", "apply", "edge_case", "teachback"])
export const Confidence = Schema.Literals(["low", "medium", "high"])

export class SkillView extends Schema.Class<SkillView>("tutor/SkillView")({
  id: SkillId, name: Schema.String, level: Level,
  dueAt: Schema.optional(Schema.DateTimeUtc), prerequisites: Schema.Array(SkillId)
}) {}
export class TopicView extends Schema.Class<TopicView>("tutor/TopicView")({
  id: TopicId, title: Schema.String, version: Schema.Int,
  skills: Schema.Array(SkillView), nextSkill: Schema.optional(SkillId)
}) {}
```

### Errors

Every domain error is a Schema.TaggedError with its HTTP status as an annotation, a message in the form "\<what>. \<why>. Fix: \<step>." and ErrorReporter.ignore set, because these are expected outcomes, not incidents. Over MCP they come back as a readable tool result (failureMode "return"); over the web API as typed failures rendered as RFC 9457 problem details.

| Error | Fields | Web API | MCP |
| --- | --- | --- | --- |
| UnknownSkill | skillId, topicId | 404 | "Skill sk\_… isn't in this topic. Fix: call get\_topic for current ids." |
| UnknownTopic | topicId | 404 | Tool result naming list\_topics |
| LevelChangeNotEarned | missing: string\[\] | 422, shown as a checklist | Tool result listing what's missing |
| StaleLevel | current: Level | 409 | Tool result with the current level |
| VersionConflict | current: TopicView | 412 | Tool result with the current record |
| IdempotencyConflict | eventId | 409 | Tool result: same id, different payload |
| TextRejected | field (JSON Pointer), reason | 422 on the field | Tool result naming the field and cap |
| RateLimited | retryInSeconds | 429 with Retry-After | "Retry in N s." |
| QuotaExceeded | quota, limit | 403 | Tool result naming the quota |
| Unauthorized | none | 401 with WWW-Authenticate | HTTP 401 before McpServer runs |
| InsufficientScope | required scope | 403 insufficient\_scope | HTTP 403 before McpServer runs (step-up) |
| StorageUnavailable | none | 503 | Retried with Schedule.exponential, then a JSON-RPC internal error |

The write errors share one wrapper so signatures stay short: `class WriteRefused extends Schema.TaggedError<WriteRefused>()("WriteRefused", { reason: Schema.Union([UnknownSkill, StaleLevel, VersionConflict, IdempotencyConflict, TextRejected, QuotaExceeded]) })`. Handlers recover per reason with Effect.catchReason, and the projections unwrap it with Effect.unwrapReason so each reason keeps its own status.

### Read operations (tutor:read, Readonly, Idempotent)

| Operation | Payload | Success | Errors |
| --- | --- | --- | --- |
| whoami | none | learner (id, display name, time zone), client name, scopes, agent kind | none |
| list\_topics | cursor?, limit (1 to 100, default 20) | topics: id, title, skill count, due count, next skill; nextCursor? | RateLimited |
| get\_topic | topicId | TopicView with levels, due dates, next skill and version | UnknownTopic, RateLimited |
| get\_due\_reviews | topicId?, limit (default 20) | dueNow then dueToday, each a skill with topic, level and due time | UnknownTopic, RateLimited |
| get\_skill\_history | topicId, skillId, cursor?, limit | paged events (check, level change, misconception, void) with one-line summaries, plus BKT and Elo for display only | UnknownSkill, RateLimited |

### Write operations (tutor:write)

| Operation | Annotations | Payload | Success | Errors |
| --- | --- | --- | --- | --- |
| create\_topic | not idempotent | title (120 chars), skills: name, prerequisites, placement level; requestId? | TopicView | TextRejected, QuotaExceeded, RateLimited |
| start\_session | Idempotent within the lease | topicId | handle, due reviews, focus skill, open misconceptions, lease holder if another agent holds it | UnknownTopic, RateLimited |
| record\_check | Idempotent on eventId | eventId, handle, skillId, kind, outcome, prompted, confidence, targetLevel, occurredAt, timeZone, note? (280) | newDueAt, raiseEligible, missing: string\[\] | UnknownSkill, IdempotencyConflict, TextRejected, RateLimited |
| request\_level\_change | Idempotent on requestId | skillId, direction (up or down), expectedLevel, requestId? | level, previous | LevelChangeNotEarned, StaleLevel, UnknownSkill, RateLimited |
| note\_misconception | Idempotent on eventId | eventId, skillId, code (40), text (280) | misconception id, open count for the skill | UnknownSkill, TextRejected, RateLimited |
| end\_session | Idempotent | handle, summary (1,500) | session stats, next due review | TextRejected, RateLimited |

### Manage operations (tutor:manage, step-up)

| Operation | Annotations | Payload | Success | Errors |
| --- | --- | --- | --- | --- |
| edit\_skill\_map | Destructive | topicId, expectedVersion, patch (RFC 6902 operations) | TopicView | VersionConflict, UnknownTopic, TextRejected, InsufficientScope |
| void\_check | Destructive, Idempotent | eventId, reason (280) | the re-projected SkillView | UnknownSkill, InsufficientScope |
| export\_my\_data | Readonly, OpenWorld | format (ndjson or csv) | a 24-hour link to the R2 object | RateLimited, InsufficientScope |

Read-only tokens see only read tools. Write tokens also see manage tools, so calling one triggers step-up instead of "tool not found"; McpServer.visibility enforces that per request.

### Web-only commands

These exist only on the web API and the live socket, so they have no MCP projection.

| Command | Payload | Success | Errors |
| --- | --- | --- | --- |
| CreateToken | name, scopes, expiresInDays (default 90) | token shown once, token id | QuotaExceeded, InsufficientScope |
| RevokeToken | tokenId | none | UnknownToken |
| RevokeGrant | clientId | none | UnknownGrant |
| StartExport | format | export id, then progress over the socket | RateLimited |
| DeleteAccount | confirmation phrase | deletion scheduled, undo deadline | InsufficientScope |
| UndoDelete | none | account restored | UndoWindowClosed |
| SendTurn | topicId, text (4,000) | a stream of agent parts (text deltas, tool calls, done) | RateLimited, AgentUnavailable |
| WatchLearner | none | a stream of changes for open views | Unauthorized |

SendTurn and WatchLearner are RPCs in one LiveRpcs group served from the learner's Durable Object over a WebSocket; the rest are HttpApi endpoints.

### One contract, end to end

```ts
// packages/core/src/contracts/recordCheck.ts
export const RecordCheck = defineContract("record_check", {
  description: "Record one check of a learner's skill. Safe to retry with the same eventId.",
  scope: "tutor:write",
  payload: Schema.Struct({
    eventId: EventId, handle: SessionHandle, skillId: SkillId,
    kind: CheckKind, outcome: CheckOutcome, prompted: Schema.Boolean,
    confidence: Confidence, targetLevel: Level,
    occurredAt: Schema.DateTimeUtc, timeZone: Schema.TimeZoneNamed,
    note: Schema.optional(ShortText(280))
  }),
  success: Schema.Struct({
    newDueAt: Schema.DateTimeUtc, raiseEligible: Schema.Boolean, missing: Schema.Array(Schema.String)
  }),
  error: WriteRefused,
  annotations: { idempotent: true, destructive: false, openWorld: false }
})

// Projections, all generated from the one value:
export const RecordCheckTool = toTool(RecordCheck)          // Tool.make + Tool.Idempotent etc.
export const RecordCheckEndpoint = toEndpoint(RecordCheck)  // HttpApiEndpoint.post("record_check", "/checks", …)
export const RecordCheckCommand = toCommand(RecordCheck)    // Effect UI Command for the web app
```

## Effect export map

Every module in effect 4.2.0 and the companion packages, with a verdict. **Use** means it is part of the design now. **Later** means a real option we may adopt, tied to an open question or a feature that isn't in the first release. **No** means we don't use it, with the reason. "Exports we name" lists the exports the design calls by name; the rest of each module's exports, every one of the 11,236, are in the attached export index with their kind and first doc line. Rows that share a reason are merged, so every module still appears.

### effect (core)

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| Arbitrary | Use | schema, sampleEffect, Replay | Property tests: generate valid events and payloads from our schemas to fuzz the projector and canRaise. |
| Array | Use | map, filter, groupBy, sort, dedupe | Plain data shaping in pure rules and projections. |
| BigDecimal | No |  | We have no decimal or money math. |
| BigInt | No |  | No bigint values in the domain. |
| Boolean | Use | match | Small helpers inside pure rules. |
| Brand | Use | nominal, check | Nominal ids (LearnerId, TopicId, SkillId, EventId), declared through Schema.brand. |
| ByteSize | Use | kilobytes, megabytes | Export and upload caps as typed values rather than magic numbers. |
| Bytes | No |  | Byte helpers come from crypto and encoding modules. |
| Cache | Use | make, get, invalidate | Per-isolate TTL cache for JWKS, client metadata and token introspection. |
| Cause | Use | squash, pretty, hasInterruptsOnly | Defect logging and the 503 fallback at the edge. |
| Channel, ChannelSchema | No |  | Low-level stream plumbing; Stream covers every case we have. |
| Chunk | Later |  | Only where a Stream API hands one back. |
| Clock | Use | currentTimeMillis | Every "now" read goes through Clock so TestClock drives due-review and streak tests. |
| Codegen | No |  | Experimental code generation we don't need. |
| Combiner | No |  | Combiner algebra adds nothing over plain functions here. |
| Config | Use | String, Redacted, Literal, all, withDefault, schema | Typed env (SCHEDULER, Resend key, OAuth secrets); Alchemy binds values at deploy. |
| ConfigProvider | Use | fromUnknown, layer | Config read from the Worker env object; tests swap the provider. |
| Console | No |  | Logging goes through Effect.log and Logger. |
| Context | Use | Service, Reference, pick, omit, merge | Every service tag; Reference for defaults (Limits, CurrentRequestId); pick and omit when carrying context. |
| Cron | Use | parseUnsafe, next | Validate cron expressions for sweeps at boot. |
| Data | Use | TaggedEnum, TaggedError | Internal ADTs that never cross the wire (projector actions); wire errors use Schema.TaggedError. |
| DateTime | Use | now, add, distance, formatIso, makeZoned | Due dates, streak windows and the learner's time zone. |
| Deferred | Use | make, succeed, await | Readiness handshakes (socket open, RPC port ready, video ch. 13). |
| Differ | No |  | No structural diffing needed. |
| Duration | Use | seconds, minutes, toMillis | All timeouts, TTLs and rate windows. |
| Effect | Use | fn, gen, catchTag, catchReason, unwrapReason, serviceOption, context, provideContext, withSpan, withExecutionPlan, cachedWithTTL, forkScoped | The core runtime; see Adopted patterns. |
| Effectable | No |  | Custom yieldables aren't needed. |
| Equal | Use | equals | Idempotent replay comparison (same event\_id, same payload) and tests. |
| Equivalence | Later |  | Only if we dedupe by custom equality. |
| ErrorReporter | Use | ignore, severity, layer, report | Expected errors carry ignore; defects go to the reporter (OTLP). |
| ExecutionPlan | Use | make, merge | Model fallback for the hosted tutor agent: primary model, then a cheaper one, with retries per step. |
| Exit | Use | match, isSuccess | The idempotency store keeps the Exit of the first run; test assertions. |
| Fiber | Use | join, interrupt | Socket and background fibers. |
| FiberHandle | Later |  | One replaceable background job per DO, if we need one. |
| FiberMap | Use | make, run, remove | One fiber per open WebSocket in the learner DO, keyed by connection id. |
| FiberSet | Use | make, run | Fire-and-forget audit and notify fibers tied to the request scope. |
| FileSystem | No |  | No filesystem on Workers. |
| Filter | No |  | Predicate and Array cover us. |
| Formatter | No |  | Not needed. |
| Function | Use | pipe, flow, dual, identity | Everywhere. |
| Glob | No |  | Experimental, filesystem-only. |
| Graph | Later | directed, topo, isAcyclic | Candidate for skill-map prerequisite checks (cycle detection, topological order) in edit\_skill\_map. |
| HKT | No |  | Type-level plumbing. |
| Hash | No |  | Used implicitly by Equal. |
| HashMap | Later |  | Plain Record is enough for current state. |
| HashRing | No |  | Sharding is done by Durable Object ids. |
| HashSet | Later |  | Plain Set is enough today. |
| IgnoreFile | No | gitignore | Reads .gitignore style files for tooling; nothing in the Worker walks files. New in 4.2.0. |
| Inspectable | No |  | Not needed. |
| Iterable | No |  | Array covers us. |
| JsonPatch | Use | apply, get | edit\_skill\_map takes an RFC 6902 patch with a VersionConflict precondition. |
| JsonPointer | Use | formatUriFragment | Field paths in TextRejected{field} and problem-detail pointers. |
| JsonSchema | Use | toDocumentDraft07, fromSchemaDraft2020\_12 | Check that every contract emits the JSON Schema MCP clients expect; snapshot tests. |
| Latch | No |  | Deferred and Semaphore suffice. |
| Layer | Use | effect, succeed, unwrap, effectDiscard, provide, provideMerge, mock, fresh, span | Composition root per Worker and per learner DO. |
| LayerMap | Use | Service, make | ClientMap (per-client MCP layers) and per-model LanguageModel layers. |
| LayerRef | No |  | LayerMap covers swappable layers. |
| LogLevel | Use | isEnabled | Per-environment minimum level. |
| Logger | Use | consoleJson, layer | JSON logs into Workers Logs. |
| ManagedRuntime | Use | make | One runtime per isolate and per DO instance, reused across requests. |
| Match | Use | type, tag, exhaustive | Exhaustive event projection and contract dispatch. |
| Metric | Use | counter, histogram, timer, withAttributes | tool\_calls, check latency, level changes, rate-limit hits; exported over OTLP. |
| MutableHashMap, MutableHashSet, MutableList, MutableRef | No |  | Mutable state lives in SQLite or a Ref. |
| Newtype | No |  | Schema.brand instead. |
| NonEmptyIterable | No |  | Not needed. |
| Number | Use | clamp, between | Mastery and confidence clamping in rules. |
| Optic | No |  | Spreads are enough for our nested updates. |
| Option | Use | fromNullishOr, match, getOrElse | Optional fields and lookups. |
| Order | Use | mapInput, Date | Sort due reviews by due date, then skill. |
| Ordering | No |  | Order covers us. |
| PartitionedSemaphore | No |  | The DO already serializes per learner. |
| Path | No |  | No filesystem. |
| PathFilter | No | make | Path include and exclude rules for tooling. New in 4.2.0. |
| Pipeable | No |  | Used implicitly. |
| PlatformError | No |  | No platform IO we handle directly. |
| Pool | No |  | No pooled connections on Workers. |
| Predicate | Use | isString, hasProperty, isTagged | Guards when decoding unknown config (video ch. 2). |
| PrimaryKey | Use | symbol | event\_id as the key of persisted requests. |
| PubSub | Use | unbounded, publish, subscribe | In-DO fan-out of state changes to live sockets. |
| Pull | No |  | Internal stream plumbing. |
| Queue | Use | bounded, offer, take | Per-socket send buffer with backpressure. |
| Random | Use | shuffle, nextIntBetween, withSeed | Question order; seeded in tests. |
| Rational | No |  | Not needed. |
| RcMap | Use | make, get | Shared per-key resources with refcount (per-model clients). |
| RcRef | Later |  | A single shared resource, if one appears. |
| Record | Use | map, keys | Shaping. |
| Redactable | Use | symbolRedactable | Principal and tokens render redacted in logs and spans. |
| Redacted | Use | make, value | All secrets and bearer tokens. |
| Reducer | No |  | Not needed. |
| Ref | Use | make, update | In-memory DO state such as the open session snapshot. |
| References | Use | MinimumLogLevel, TracerEnabled | Environment knobs. |
| RegExp | No |  | Not needed. |
| Request | Use | TaggedClass | Batched account lookups. |
| RequestResolver | Use | fromEffectTagged, batchN | Batch D1 account reads within one request. |
| Resource | No |  | Cache covers refresh. |
| Result | Use | succeed, fail, match | Pure rules (canRaise, rating) return Result, not Effect. |
| Runtime | No |  | ManagedRuntime covers us. |
| Schedule | Use | exponential, jittered, recurs, spaced, upTo | Retries for Resend, R2, D1 and model calls. |
| Scheduler | No |  | The default scheduler is fine. |
| Schema | Use | Struct, Class, TaggedError, TaggedClass, brand, decodeTo, withDecodingDefault, toTaggedUnion, isMaxLength, isUUID | Every contract, event and stored row. |
| SchemaAST | Later |  | Only for dynamic meta-schemas (video ch. 12). |
| SchemaGetter | Use | transform | Custom decode steps (trim and normalize learner text). |
| SchemaIssue | Use | makeFormatterDefault, Pointer | Turn decode failures into TextRejected{field, reason}. |
| SchemaParser | Use | decodeUnknownEffect | Decode at boundaries HttpApi and MCP don't own (queue messages, DO rows). |
| SchemaRepresentation | Later |  | Dynamic schemas if the agent proposes rubrics (video ch. 12). |
| SchemaTransformation | Use | transform | decodeTo transformations. |
| Scope | Use | make, close, addFinalizer | Request and socket lifetimes. |
| ScopedCache | Later |  | Scoped resources per key, if needed. |
| ScopedRef | No |  | Not needed. |
| SemVer, SemVerRange | Later |  | Client version gates, if we add them. |
| Semaphore | Use | make, withPermits | Single-flight agent turns per learner. |
| Sink | No |  | Stream.runForEach is enough. |
| StandardSchema | Use | StandardSchemaV1 | Hand our schemas to Better Auth and UI form libraries that take Standard Schema. |
| Stdio | No |  | No stdio on Workers. |
| Stream | Use | fromPubSub, map, filter, throttle, runForEach | Live changes, SSE and agent token streams. |
| String | Use | trim, isNonEmpty | Text normalization. |
| Struct | Use | assign, pick, omit | Shared configuration (video ch. 9). |
| SubscriptionRef | Use | make, changes | Learner snapshot plus its change stream for the UI. |
| Supervisor | Later | Supervisor, layer | Fiber supervision hooks, with Effect.withSupervisor; only if the Learner object needs fiber diagnostics. New in 4.2.0. |
| Symbol | No |  | Not needed. |
| SynchronizedRef | No |  | The DO is single-threaded; Ref is enough. |
| Take | No |  | Internal stream plumbing. |
| Terminal | No |  | No terminal. |
| TextDiff | No |  | Experimental. |
| Tracer | Use | externalSpan, MinimumTraceLevel | Base for spans; we create them through Effect.fn. |
| Trie, Tuple | No |  | Not needed. |
| TxChunk, TxDeferred, TxHashMap, TxHashSet, TxPriorityQueue, TxPubSub, TxQueue, TxReentrantLock, TxRef, TxSemaphore, TxSubscriptionRef | No |  | STM: the DO is single-threaded and transactionSync gives atomicity, so STM adds nothing. |
| Types | Use | Simplify | Type helpers. |
| UndefinedOr | No |  | Option covers us. |
| Unify, Utils | No |  | Used implicitly. |
| Version | No |  | Not needed. |

### effect/ai

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| ai/AgUi, ai/AgUiSchema, ai/AgUiServer | No |  | Experimental AG-UI protocol; our UI talks RPC. |
| ai/AiError | Use | AiErrorReason | Model failures in the hosted agent; mapped to RateLimited or 503. |
| ai/AnthropicStructuredOutput | Use |  | Structured output for the agent's grading calls on Anthropic. |
| ai/Chat | Use | fromPrompt, fromJson, makePersisted, layerPersisted | Agent conversation per session, persisted in DO SQLite; branch for "what if" without polluting history (video ch. 4). |
| ai/Decision | Later | classify, rate, probability | Cheap typed labels (misconception codes, answer rating) instead of an LLM call (video ch. 11). |
| ai/DecisionModel | Later | decide, decideSettled | Same as Decision; pending a provider choice. |
| ai/EmbeddingModel | Later |  | Topic search across a learner's notes, if wanted. |
| ai/IdGenerator | Use | layer | Deterministic tool-call ids in tests. |
| ai/LanguageModel | Use | generateText, generateObject, streamText | The hosted agent's model calls. |
| ai/McpClient, ai/McpClientError | No |  | Experimental, and we are the server. |
| ai/McpProtocol | Use | ProtocolAdapter | Pins the 2026-07-28 lane and the legacy lane. |
| ai/McpSchema | Use | McpErrorBase | Base for middleware errors sent as JSON-RPC errors. Since 4.2.0 a failed tool result carries ToolErrorInfo (TOOL\_ERROR\_META\_KEY), so tests and the CLI can tell a domain failure from bad input. |
| ai/McpServer | Use | layerHttpRequestScoped, toolkit, middleware, visibility, resource, prompt, skill, elicit | The MCP surface; scopes hide tools through visibility. toolSource (4.2.0) is the fallback if a tool list ever has to be computed per learner. |
| ai/McpTest | Use | makeClient | In-memory MCP client for contract tests. |
| ai/Model | Use | make | Names the agent's models for ExecutionPlan steps. |
| ai/OpenAiStructuredOutput | No |  | We don't use OpenAI. |
| ai/Prompt | Use | textPart | Agent system prompt plus learner context. |
| ai/Response | Use | ToolCallParts, TextPart | Read tool calls and text from agent turns. |
| ai/ResponseIdTracker | No |  | Provider-side response chaining isn't used. |
| ai/Skill | Use | make, toFiles | Ship the socratic-tutor skill alongside the MCP server. |
| ai/Telemetry | Use | addGenAIAnnotations | GenAI span attributes on agent calls. |
| ai/Tokenizer | Later |  | Trim long histories before a call. |
| ai/Tool | Use | make, Readonly, Destructive, Idempotent, OpenWorld, Title, FailureMode, NeedsApproval | Every MCP tool, projected from a contract. |
| ai/Toolkit | Use | make, merge | Read, write and manage toolkits. |
| ai/TranscriptionModel | No | transcribe | Speech to text; the tutor is text only. New in 4.2.0. |
| ai/WorkloadIdentity | No |  | Keys come from config. |

### effect/chat

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| chat/Chat, chat/ChatAdapter, chat/ChatError, chat/ChatEvent, chat/ChatHandler, chat/ChatInteraction, chat/ChatMarkdown, chat/ChatMessage, chat/ChatTest, chat/ChatThread, chat/ChatUi | No |  | A Slack and Discord bot framework; not our surface. |

### effect/cli

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| cli/Argument, cli/CliConfig, cli/CliError, cli/CliOutput, cli/CommandSpec, cli/Completions, cli/Flag, cli/GlobalFlag, cli/HelpDoc, cli/Param, cli/Primitive, cli/Prompt, cli/TerminalCapabilities | Later |  | Admin CLI through the toCommand projection; not in the first release. |
| cli/Command | Later | make | Same; contracts already project to commands. |

### effect/cluster

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| cluster/ClusterCron | Later | make | Cron sweeps on DOs through platform-cloudflare (open question 1). |
| cluster/ClusterError, cluster/ClusterMetrics | Later |  | Come with the cluster option. |
| cluster/ClusterSchema | Later | Persisted, WithTransaction, Uninterruptible | Persisted marks write RPCs, with the cluster option. |
| cluster/ClusterWorkflowEngine | No |  | Cloudflare has its own engine. |
| cluster/DeliverAt | Later |  | Scheduled delivery of review nudges, with the cluster option. |
| cluster/Entity, cluster/EntityAddress, cluster/EntityId | Later | make, makeTestClient, keepAlive | Learner as an Entity on a DO (open question 1). |
| cluster/EntityProxy, cluster/EntityProxyServer, cluster/EntityResource, cluster/EntityType | Later | toHttpApiGroup | Routes and resources for the Learner entity. |
| cluster/Envelope, cluster/MachineId, cluster/Message, cluster/MessageRetention, cluster/Reply, cluster/SingletonAddress | No |  | Internal. |
| cluster/HttpRunner, cluster/SocketRunner, cluster/Runner, cluster/RunnerAddress, cluster/RunnerHealth, cluster/RunnerServer, cluster/RunnerStorage, cluster/Runners, cluster/ShardId, cluster/Sharding, cluster/ShardingConfig, cluster/ShardingRegistrationEvent, cluster/SingleRunner | No |  | Node runners and sharding; on Cloudflare each entity is its own DO. |
| cluster/K8sHttpClient, cluster/K8sTypes | No |  | No Kubernetes. |
| cluster/MessageStorage, cluster/SqlMessageStorage, cluster/SqlRunnerStorage | No |  | The DO adapter provides storage. |
| cluster/Singleton | Later |  | A global sweeper, with the cluster option. |
| cluster/Snowflake | Later | make | Sortable ids; we use UUIDv7 for now. |
| cluster/TestRunner | Later | layer | In-process entity tests, with the cluster option. |

### effect/crypto

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| crypto/Aead | Use | Aead, aes256Gcm, layerWebCrypto | KeyVault: encrypt refresh tokens and export bundles at rest. |
| crypto/Cipher | No |  | Aead covers us. |
| crypto/CryptoError | Use |  | Mapped to 503. |
| crypto/Digest | Use | sha256 | Hash API tokens and idempotency payloads. |
| crypto/Kdf | Use | hkdf | Derive per-learner export keys from one root. |
| crypto/KeyAgreement | No |  | Not needed. |
| crypto/KeyFormat | Use | decodeSecret | Load keys from secrets. |
| crypto/KeyWrap | Later |  | Key rotation. |
| crypto/Mac | Use | hmacSha256, timingSafeEqual | Verify Resend webhooks and sign unsubscribe links. |
| crypto/Password | No |  | Better Auth owns passwords. |
| crypto/SecureRandom | Use | randomBytesUnsafe, uuidV7Unsafe | Token and nonce generation. |
| crypto/Signature | No |  | jose covers JWT signatures. |
| crypto/WebCrypto | Use | layer | Workers WebCrypto backend for the above. |

### effect/devtools

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| devtools/DevTools, devtools/DevToolsClient | Later |  | Local debugging only. |
| devtools/DevToolsSchema, devtools/DevToolsServer | No |  | Internal. |

### effect/encoding

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| encoding/Base64 | Use | encode | Opaque values in exports. |
| encoding/Base64Url | Use | encode, decode | Pagination cursors and token ids. |
| encoding/Csv | Use | encode | export\_my\_data CSV view of history. |
| encoding/EncodingError | Use |  | Bad cursors map to 422. |
| encoding/Hex | Use | encode | Digest display. |
| encoding/Ini, encoding/Json5, encoding/JsonArray, encoding/Jsonc, encoding/Toml | No |  | Not needed. |
| encoding/Ndjson | Use | encode | export\_my\_data event log as NDJSON. |
| encoding/SchemaBinary | No |  | No binary wire formats. |
| encoding/Sse | Use | encode | Agent token stream over SSE. |
| encoding/Tar | No |  | A single file is enough. |
| encoding/Xml | No |  | Experimental, not needed. |
| encoding/Yaml | Later |  | Skill frontmatter, if we hand-write skills. |
| encoding/Zip | Later |  | Bundle an export, if one NDJSON file isn't enough. |

### effect/eventlog

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| eventlog/Event, eventlog/EventGroup, eventlog/EventJournal, eventlog/EventLog, eventlog/EventLogEncryption, eventlog/EventLogMessage, eventlog/EventLogRemote, eventlog/EventLogServer, eventlog/EventLogServerEncrypted, eventlog/EventLogServerUnencrypted, eventlog/EventLogSessionAuth, eventlog/EventRow, eventlog/SqlEventJournal, eventlog/SqlEventLogServerEncrypted, eventlog/SqlEventLogServerUnencrypted | No |  | A local-first sync log; our event log is server-side SQLite with our own schema and one writer. |

### effect/graphql

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| graphql/GraphQL, graphql/GraphQLClient, graphql/GraphQLClientError, graphql/GraphQLGroup, graphql/GraphQLMiddleware, graphql/GraphQLProtocol, graphql/GraphQLResolver | No |  | Experimental; we expose MCP, HTTP and RPC. |

### effect/http

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| http/Cookies | Use | get, set | Better Auth session cookie for the web app. Since 4.2.0 a Cookies value holds an array, so read it with get, not by key. |
| http/Etag | Use | Etag, Strong | ETag on topic reads; If-Match on edits. |
| http/FetchHttpClient | Use | layer | HTTP client for Resend and the model provider on Workers. |
| http/FindMyWay | No |  | HttpRouter covers routing. |
| http/Headers | Use | get | WWW-Authenticate, MCP-Protocol-Version, Mcp-Name, If-Match. |
| http/HttpBody | Use | json | Response bodies outside HttpApi. |
| http/HttpClient | Use | execute, filterStatusOk, retry | Outbound calls with retry schedules. |
| http/HttpClientError | Use |  | Retried, then mapped to 503. |
| http/HttpClientRequest | Use | post, bodyJson, bearerToken | Outbound requests. |
| http/HttpClientResponse | Use | schemaBodyJson | Decode provider responses. |
| http/HttpEffect | Use | toWebHandler | Bridge to the Worker fetch handler. |
| http/HttpIncomingMessage, http/HttpMethod, http/HttpStatus, http/Mime | No |  | Used implicitly. |
| http/HttpMiddleware | Use | cors, logger, xForwardedHeaders | Edge middleware. rateLimit (4.2.0) needs a shared RateLimiter store, so the Cloudflare binding and the Learner object's exact limit stay. |
| http/HttpPlatform, http/HttpServer | No |  | The Worker owns the server. |
| http/HttpRouter | Use | add, prefixPath, toWebHandler | One router for /mcp, /api, /rpc and the OAuth routes. |
| http/HttpServerError | Use |  | Defect fallback. |
| http/HttpServerRequest | Use | HttpServerRequest | Read the request in auth middleware. |
| http/HttpServerRespondable | Use | symbol, toResponse | Domain errors render themselves (video ch. 6). |
| http/HttpServerResponse | Use | json, text, setHeader | Hand-built responses such as the 401 with WWW-Authenticate. |
| http/HttpStaticServer | No |  | Static assets ship through Workers assets. |
| http/HttpTraceContext | Use | fromHeaders | Join an incoming traceparent to our spans. |
| http/Multipart, http/MultipartParser | No |  | No uploads in the first release. |
| http/ProblemDetails | Use | Schema, toResponse | RFC 9457 bodies on the web API (video ch. 6). |
| http/Template | No |  | No server-rendered HTML. |
| http/Url | Use | fromString | Validate redirect URIs in OAuth flows. |
| http/UrlParams | Use | fromInput | Query strings for pagination. |

### effect/http-api

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| http-api/HttpApi | Use | make | The web API, projected from contracts. |
| http-api/HttpApiBuilder | Use | layer, group, handler, securityDecode | Web API handlers. |
| http-api/HttpApiClient | Use | make | Typed client for the web app and tests. fromGroup (4.2.0) builds a client for one group, such as the CLI's manage commands. |
| http-api/HttpApiEndpoint | Use | get, post, patch, delete | One endpoint per contract. |
| http-api/HttpApiError | Use | NotFound, Conflict, Problem | Built-in errors where ours don't apply. |
| http-api/HttpApiGroup | Use | make | read, write and manage groups. |
| http-api/HttpApiMiddleware | Use | Service, layerProblemDetails, layerSchemaErrorTransform, layerClientSecurity | Auth that provides CurrentPrincipal, scope checks, problem-detail rendering. layerClientSecurity (4.2.0) attaches the CLI's bearer token. |
| http-api/HttpApiScalar | Use | layer | API reference page in development. |
| http-api/HttpApiSchema | Use | status, asProblem, StreamSse, withHeaders | Status codes and SSE endpoints. |
| http-api/HttpApiSecurity | Use | bearer | Bearer auth on the web API. |
| http-api/HttpApiSwagger | No |  | Scalar instead. |
| http-api/HttpApiTest | Use | groups | In-memory web API tests. |
| http-api/OpenApi | Use | fromApi, annotations | OpenAPI document for clients. |

### effect/jose

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| jose/JoseError | Use |  | Token failures map to 401. |
| jose/Jwe | No |  | We don't encrypt tokens with JWE. |
| jose/Jwk | Use | importPublic | Verification keys. |
| jose/Jwks | Use | makeRemote, layerRemote | Verify OAuth access tokens against the key set. |
| jose/Jws | No |  | Jwt covers it. |
| jose/Jwt | Use | verify, sign | Access-token verification and short-lived step-up tokens. |

### effect/net

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| net/AddressResolver, net/Dns, net/Host, net/IpInterface, net/IpNetwork, net/NetAddress | No |  | Not available on Workers. |

### effect/observability

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| observability/Otlp | Use | layer | One layer for traces, logs and metrics to the collector. |
| observability/OtlpExporter, observability/OtlpLogger, observability/OtlpMetrics, observability/OtlpTracer | Use |  | Used through Otlp. |
| observability/OtlpProxy | Later |  | Forward browser telemetry from the web app. |
| observability/OtlpResource | Use | make | service.name, version and region. |
| observability/OtlpSerialization | Use | layerJson | JSON encoding on Workers. |
| observability/PrometheusMetrics | No |  | OTLP instead. |

### effect/persistence

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| persistence/CircuitBreaker | Later |  | Experimental; a candidate around the model and email providers. |
| persistence/KeyValueStore | Use | layerMemory, make | Idempotency entries backed by DO storage. |
| persistence/Persistable | Use | Class | Keyed writes (event\_id) whose first Exit is stored and replayed. |
| persistence/PersistedCache | Later |  | Cache agent summaries across isolates. |
| persistence/PersistedQueue | Later |  | Cloudflare queues or DurableQueue come first. |
| persistence/Persistence | Use | layerKvs, layerSql | Backing store for Persistable. |
| persistence/RateLimiter | Use | make, layer, RateLimitExceeded | Edge token buckets per token and tool, mapped to RateLimited{retryInSeconds}. |
| persistence/Redis | No |  | No Redis. |
| persistence/UserDirectories | No |  | No filesystem. |

### effect/process and effect/protobuf

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| process/ChildProcess, process/ChildProcessSpawner, process/CommandLine | No |  | No processes on Workers. |
| protobuf/ProtobufDescriptor, protobuf/ProtobufDescriptorProto, protobuf/ProtobufMessage, protobuf/ProtobufReader, protobuf/ProtobufWriter | No |  | Experimental, and we have no protobuf. |

### effect/reactivity

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| reactivity/AsyncResult | Use | match | UI state for every query. |
| reactivity/Atom | Use | make, family, fn | UI state, through effect/ui. |
| reactivity/AtomHttpApi | Use | Service | Atoms over the typed web API client. |
| reactivity/AtomRef | Later |  | Fine-grained local state. |
| reactivity/AtomRegistry | Use | make | UI registry. |
| reactivity/AtomRpc | Use | Service | Atoms over the live RPC client. |
| reactivity/Hydration | Later |  | Only with server rendering. |
| reactivity/Reactivity | Use | mutation, query, invalidate | Mutations invalidate topic and review queries by key. |

### effect/rpc

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| rpc/OpenRpc | No |  | OpenAPI covers docs. |
| rpc/Rpc | Use | make, fork, uninterruptible | Live RPCs (SendTurn, WatchLearner); writes are uninterruptible once started. |
| rpc/RpcClient | Use | make, layerProtocolSocket | The web app's live client. |
| rpc/RpcClientError | Use |  | Reconnect logic. |
| rpc/RpcGroup | Use | make | The LiveRpcs group. |
| rpc/RpcMessage, rpc/Utils | No |  | Internal. |
| rpc/RpcMiddleware | Use | Service, layerClient | Auth on the socket; the client attaches the token. |
| rpc/RpcSchema | Use | Stream | Streaming RPC success (agent tokens, changes). |
| rpc/RpcSerialization | Use | layerNdjson, layerJson | Wire format. |
| rpc/RpcServer | Use | toHttpEffectWebsocket, layerProtocolWorkerRunner | WebSocket RPC in the learner DO; the worker protocol if we use the iframe pattern. |
| rpc/RpcTest | Use | makeClient | In-memory RPC tests. |
| rpc/RpcWorker | Later |  | Iframe or Web Worker RPC (video ch. 13). |

### effect/schema

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| schema/Model | Use | Class, Field, GeneratedByApp, Sensitive, DateTimeInsert, UuidV7Insert, JsonFromString | One class per stored table gives select, insert, update and json variants (video ch. 8). |
| schema/SchemaAOTCompiler, schema/SchemaCompiler, schema/SchemaJITCompiler | Later |  | Precompile hot decoders if profiling says so. |
| schema/VariantSchema | Use | make, Struct, Field | Contract variants: the tool, endpoint and event shapes from one declaration. |

### effect/socket

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| socket/DatagramSocket | No |  | No UDP. |
| socket/Socket | Use | fromWebSocket | The DO's WebSocket as an Effect Socket for RpcServer. |
| socket/SocketServer | No |  | The DO accepts sockets itself. |

### effect/sql

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| sql/Migrator | Use | make | Per-learner SQLite and D1 migrations. |
| sql/MigratorFileSystem | No |  | Migrations are bundled, not read from disk. |
| sql/SqlClient | Use | SqlClient, BeginTransaction | D1 and DO SQLite access. The new sql.batch (4.2.0) runs as one atomic D1 batch on D1. |
| sql/SqlConnection | No |  | Used implicitly. |
| sql/SqlError | Use |  | Mapped to 503. |
| sql/SqlModel | Use | makeRepository, makeResolvers | Repositories over Model classes in AccountStore. |
| sql/SqlResolver | Use | findById | Batched D1 reads. |
| sql/SqlSchema | Use | findAll, findOneOption, void | Schema-checked queries in LearnerStore. |
| sql/SqlStream | No |  | Exports read DO SQLite in pages. |
| sql/Statement | Use | and, csv, recordInsertHelper | Query building. |

### effect/testing

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| testing/TestClock | Use | adjust, setTime | Due reviews, streaks and rate refills. |
| testing/TestConsole | No |  | We don't log to Console. |
| testing/TestSchema | Use | Decoding, Encoding, Asserts | Round-trip tests for every contract schema. |
| testing/TestTerminal | No | layer | Terminal test host; the CLI is a thin projection tested through the contract. New in 4.2.0. |

### effect/workers

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| workers/SharedMemory | No |  | Not available on the Workers runtime. |
| workers/Transferable, workers/Worker, workers/WorkerError, workers/WorkerRunner | Later |  | Come with the iframe RPC pattern. |

### effect/workflow

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| workflow/Activity | Later | make, retry, idempotencyKey | Account deletion steps as activities (open question 1). |
| workflow/DurableClock | Later | sleep | The 7-day undo window for DeleteAccount. |
| workflow/DurableDeferred | Later | make, await, token | Wait for UndoDelete. |
| workflow/DurableQueue | Later | make, process | Notification sends. |
| workflow/Workflow | Later | make, withCompensation | The deletion workflow. |
| workflow/WorkflowEngine | Later |  | Provided by CloudflareWorkflowEngine. |
| workflow/WorkflowProxy, workflow/WorkflowProxyServer | Later |  | Routes for workflows. |

### effect/ui (new in 4.2.0)

effect/ui is the Effect UI framework, now shipped inside effect, so the web app can import it from effect/ui at the same version as everything else instead of vendoring @effect/ui preview builds (open question 8). Every module is marked unstable. The names the system design's frontend uses all exist at 4.2.0: Command.Service, Query.Service, InfiniteService and StreamService, Component.define, provide and lazy, Router.subscription, Validation.make, UiSchema.TaggedEnum, HtmlServer.renderToHtml and the test hosts.

**Components, data and routing**

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| ui/Command | Use | Service, make, match | Every web write: one Command.Service per contract, returning the component's message. |
| ui/Component | Use | define, provide, lazy | Every page and component; provide wires query and Command layers, lazy keeps the chat out of the first load. |
| ui/Feature | Later | Service | Feature services for optional app parts; only if we split pages into feature bundles. |
| ui/Head | Use | title, titleTemplate | Page titles per route. |
| ui/MessageLog | Later | memory, socket | Message log behind the devtools inspector; dev only. |
| ui/Mount | Later | make, makeStream | Imperative mounts for things outside the model; the SVG charts don't need one. |
| ui/Query | Use | Service, InfiniteService, StreamService, Tag | Topic and history reads, the paged history, and LearnerLive folding the socket stream. |
| ui/QueryPersistence | Later | layerKvs | Persisting query cache across reloads; only if first paint from cache matters. |
| ui/Renderer | No | layer | Renderer internals; BrowserHost and TestHost wrap it. |
| ui/Route | Use | make, union | Typed routes for Today, Topic, Skill, History, Settings and Chat. |
| ui/Router | Use | make, subscription, push | Routing, and the route subscription each page uses to follow the URL. |
| ui/RouterStack | Later | layer | Stacked navigation; a phone layout might want it. |
| ui/Subscription | Use | make | Component subscriptions, such as the live socket status. |
| ui/UiAtom | Later | share, family | Shared state between components; queries already carry what we share. |
| ui/UiSchema | Use | TaggedEnum | Messages and events for every component. |
| ui/UiStruct | Use | evolve | Model updates in update handlers. |
| ui/Validation | Use | make | Settings forms, with server errors mapped onto fields. |
| ui/View | Later | text, children | Low level view builders; Html covers what we write. |
| ui/Virtualizer | Later | init, update | Virtualization engine under kit VirtualList. |

**HTML host, server rendering and Markdown**

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| ui/html/BrowserHost | Use | layer, mount | Mounting the app in the browser. |
| ui/html/BrowserRouter | Use | layer | URL history for the Router. |
| ui/html/Canvas | No | paint | Canvas drawing; the charts are SVG. |
| ui/html/Html | Use | component, tags | Every view, including the SVG retention curve and review strip. |
| ui/html/HtmlCommand | Use | focus, scrollIntoView | Focus after errors and scrolling to a skill. |
| ui/html/HtmlFiles | Later | download | Could save the data export in the browser; the export is a signed R2 link for now. |
| ui/html/HtmlHead | Later | meta, link | Meta tags; the marketing page may want them. |
| ui/html/HtmlHydrate | Later | hydrate | Hydration, only once a page is server rendered. |
| ui/html/HtmlImages | No |  | Image loading; we show no images. |
| ui/html/HtmlKeyboard | Later | shortcuts | Keyboard shortcuts for review sessions. |
| ui/html/HtmlScheduler | No | layer | Scheduler internals for the browser host. |
| ui/html/HtmlServer | Use | renderToHtml, document | Server rendering of the marketing page; learner pages stay client rendered. |
| ui/html/HtmlServerHttp | Later | layerHttp | Serving rendered pages from an HttpRouter, if SSR moves into the Worker. |
| ui/html/HtmlServerVite | Later | plugin | Vite plugin for SSR builds; depends on how Alchemy builds the site. |
| ui/html/HtmlSubscription | Use | onVisibility, onConnectivity | Pausing the live socket when hidden and showing offline state. |
| ui/html/Markdown | No | view | Markdown rendering; agent text renders as plain text, never Markdown. |
| ui/html/MarkdownParser | No | parseMarkdown | Same reason as Markdown. |
| ui/html/MarkdownVite | No | markdown | Same reason as Markdown. |

**Kit (unstyled, accessible components)**

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| ui/kit/AlertDialog | Use | AlertDialog | Confirming void, token revoke and account delete. |
| ui/kit/Button | Use | Button | Every button. |
| ui/kit/Checkbox | Later | Checkbox | Settings toggles, if Switch doesn't fit. |
| ui/kit/Dialog | Use | Dialog | The skill page's void dialog and the token shown once. |
| ui/kit/Drawer | Later | Drawer | A phone layout for the chat. |
| ui/kit/Field | Use | Field | Labels and errors on Settings fields. |
| ui/kit/Fieldset | Later | Fieldset | Grouping settings. |
| ui/kit/Form | Use | Form | Settings forms. |
| ui/kit/Input | Use | Input | Text fields, including the BYO key. |
| ui/kit/Menu | Later | Menu | An account menu. |
| ui/kit/Meter | Use | Meter | The level bar on Topic and Skill. |
| ui/kit/NavigationLinks | Later | NavigationLinks | Top navigation. |
| ui/kit/Popover | Later | Popover | Provenance details on hover. |
| ui/kit/Progress | Use | Progress | Progress on the Today page. |
| ui/kit/RadioGroup | Later | RadioGroup | Nudge frequency, if Select doesn't fit. |
| ui/kit/Select | Use | Select | Settings choices such as nudges. |
| ui/kit/Switch | Later | Switch | Nudges on and off. |
| ui/kit/Tabs | Use | Tabs | Sections on the Topic page. |
| ui/kit/Toast | Use | ToastProvider | Toasts for saved settings and failed writes. |
| ui/kit/Toaster | Use | Toaster | Raising toasts from Commands. |
| ui/kit/Tooltip | Later | Tooltip | Short help on levels. |
| ui/kit/VirtualList | Use | VirtualList | History and the chat transcript. |
| ui/kit: Accordion, Autocomplete, Avatar, Calendar, CheckboxGroup, Collapsible, Combobox, ContextMenu, DateField, DatePicker, DirectionProvider, FileDrop, Menubar, NavigationMenu, NumberField, OTPField, PreviewCard, RangeCalendar, ScrollArea, Separator, Slider, SortableList, TimeField, Toggle, ToggleGroup, Toolbar, VirtualGrid | No |  | No planned page needs them. Sign in is by magic link, the calendar and charts are SVG, and skill maps are edited through the agent. |
| ui/kit: Dismissal, ListNavigation, Positioning, Swipe, Typeahead, VirtualKeyboard | No |  | Helpers inside other kit components. |

**Testing**

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| ui/testing/Case | Later | make | Shared cases across story, scene and play. |
| ui/testing/Locator | Later | get, text | Host independent queries; HtmlLocator covers our tests. |
| ui/testing/Play | Later | make | Host independent play tests; HtmlPlay covers ours. |
| ui/testing/Scene | Later | make | Host independent scenes; HtmlScene covers ours. |
| ui/testing/Steps | No |  | Step types used by Play. |
| ui/testing/Story | Use | make, check | Stories that drive one component's update and assert the model. |
| ui/testing/TestHost | Use | layer, settle | The model level test host under stories. |
| ui/testing/TestQuery | Use | layer, fetches | Stubbing and asserting query fetches in tests. |
| ui/html/testing/BrowserCase | Later | mount | Cases in a real browser; scenes and play tests come first. |
| ui/html/testing/HtmlLocator | Use | getByRole, click, type | Role based queries in scene and play tests. |
| ui/html/testing/HtmlPlay | Use | make | Full page play tests against TutorClient.layerSample. |
| ui/html/testing/HtmlScene | Use | make, start | Rendering a component and querying the DOM. |
| ui/html/testing/Ssr | Later | ssr | SSR tests, once the marketing page renders on the server. |
| ui/html/testing/TestAnimationFrames | No | layer | We don't animate. |
| ui/html/testing/TestFiles | Later | layer | Only if HtmlFiles is adopted. |
| ui/html/testing/TestGlobalEvents | Later | fire | Testing window events such as going offline. |
| ui/html/testing/TestHtmlHost | Use | layer | The DOM host for scenes. |
| ui/html/testing/TestImages | No | layer | We show no images. |
| ui/html/testing/TestMediaQueries | Later | set | Testing the phone layout. |

### Companion packages

| Module | Verdict | Exports we name | How we use it, or why not |
| --- | --- | --- | --- |
| ai-anthropic: AnthropicClient, AnthropicConfig | Use | layerConfig | Model provider for the hosted agent, one client per key through LayerMap. |
| ai-anthropic: AnthropicLanguageModel | Use | model | LanguageModel layer for the hosted agent. |
| ai-anthropic: AnthropicError, AnthropicTelemetry | Use |  | Errors map through AiError; GenAI span attributes. |
| ai-anthropic: AnthropicTool, AnthropicWorkloadIdentity, Generated | No |  | Provider-defined tools aren't needed, keys come from config, and Generated is raw API types. |
| atom-react: Hooks, ReactHydration, RegistryContext, ScopedAtom | No |  | We use Effect UI, not React. |
| opentelemetry: NodeSdk, OtelLogger, OtelMetrics, OtelTracer, Resource | No |  | effect/observability Otlp instead, and no Node. |
| opentelemetry: WebSdk | Later |  | Browser tracing in the web app. |
| platform-cloudflare: AlchemyCloudflareCluster | Later | make | Cluster on DOs, wired through Alchemy (open question 1). |
| platform-cloudflare: CloudflareCluster, CloudflareDurableObjectPrograms, CloudflareDurableObjects, CloudflarePersistedQueue | Later | layer, DurableObjectSqlClient | The runtime under that option. |
| platform-cloudflare: CloudflareWorkflowEngine | Later |  | effect/workflow on Cloudflare, with the cluster option. |
| platform-cloudflare: CloudflareTracer | Use | layer | Spans recorded in the Workers trace; pairs with Otlp. |
| platform-node: NodeClusterHttp, NodeClusterSocket, NodeDns, NodeFileSystem, NodeHttpClient, NodeHttpIncomingMessage, NodeHttpPlatform, NodeHttpServer, NodeHttpServerRequest, NodeMultipart, NodeMultipartParser, NodePath, NodeRedis, NodeRuntime, NodeServices, NodeSocket, NodeStdio, NodeTerminal, NodeWS, NodeWorker, NodeWorkerRunner | No |  | We don't run on Node. |
| sql-d1: D1Client | Use | layer | D1 for accounts. |
| vitest: utils | Use | assertEquals, assertExitFailure | Assertions for Effect values; tests run through it.effect and layer from the package root. |
| ui-devtools (new in 4.2.0) | Later |  | Inspector, overlay and MCP server for effect/ui's message log, in development only. Its exports aren't in the index. |

## Adopted patterns

The sketches are written in Effect 4.2.0 style against names checked in the 4.2.0 sources, but they haven't been compiled yet. Chapter numbers refer to the talk.

### 1. Contracts as service factories (ch. 1)

A function returns a Context.Service class whose statics carry everything the projections need. Each contract is then one call, the handler is the service, and adding a surface means adding a static, not touching every contract.

```ts
export const defineContract = <
  const Name extends string, P extends Schema.Top, S extends Schema.Top, E extends Schema.Top
>(name: Name, spec: ContractSpec<P, S, E>) => {
  class Contract extends Context.Service<
    Contract,
    (payload: P["Type"]) => Effect.Effect<S["Type"], E["Type"], CurrentPrincipal>
  >()(`tutor/contract/${name}`) {
    static readonly spec = spec
    static readonly tool = Tool.make(name, {
      description: spec.description, parameters: spec.payload,
      success: spec.success, failure: spec.error, failureMode: "return",
      dependencies: [CurrentPrincipal]
    }).annotate(Tool.Readonly, spec.annotations.readonly ?? false)
      .annotate(Tool.Destructive, spec.annotations.destructive ?? false)
      .annotate(Tool.Idempotent, spec.annotations.idempotent ?? false)
    static readonly endpoint = HttpApiEndpoint.post(name, `/${name}`, {
      payload: spec.payload, success: spec.success, error: spec.error
    })
    static readonly layer = <R>(impl: Effect.Effect<Contract["Service"], never, R>) => Layer.effect(Contract, impl)
  }
  return Contract
}

export const ReadTools = Toolkit.make(Whoami.tool, ListTopics.tool, GetTopic.tool, GetDueReviews.tool, GetSkillHistory.tool)
```

### 2. Errors that render themselves (ch. 6)

Domain errors carry their status, skip the error reporter, and implement HttpServerRespondable, so any surface that reaches HTTP renders them the same way. HttpApi endpoints use the status annotation and asProblem; MCP encodes the same class as a tool result.

```ts
export class StaleLevel extends Schema.TaggedError<StaleLevel>()(
  "StaleLevel", { skillId: SkillId, current: Level }, { httpApiStatus: 409 }
) {
  readonly [ErrorReporter.ignore] = true
  get text() {
    return `Skill ${this.skillId} is at level ${this.current}. It changed since you read it. Fix: retry with expectedLevel ${this.current}.`
  }
  [HttpServerRespondable.symbol]() {
    return Effect.succeed(ProblemDetails.toResponse({
      type: "https://tutor.example/problems/stale-level", status: 409,
      title: "Stale level", detail: this.text, current: this.current
    }))
  }
}

// Handlers recover per reason; projections unwrap so each reason keeps its status.
const raise = requestLevelChange(input).pipe(
  Effect.catchReason("WriteRefused", "StaleLevel", (r) => retryOnce(input, r.current))
)
const forHttp = raise.pipe(Effect.unwrapReason("WriteRefused"))
```

### 3. Services, layer-based configuration and optional capabilities (ch. 2, 3)

Every dependency is a Context.Service with a static layer. Choices made by configuration are layers chosen at build time with Layer.unwrap, so the code that uses ReviewScheduler never branches on config. Capabilities that may be absent are read with Effect.serviceOption, so the same handler runs in the Worker, in tests and in the CLI.

```ts
export class ReviewScheduler extends Context.Service<ReviewScheduler, {
  next(state: SkillState, rating: Rating, now: DateTime.Utc): ScheduledReview
}>()("tutor/ReviewScheduler") {
  static readonly layer = Layer.unwrap(Effect.gen(function*() {
    const kind = yield* Config.Literals(["ladder", "fsrs6"], "SCHEDULER").pipe(Config.withDefault("fsrs6"))
    return kind === "fsrs6" ? Fsrs6.layer : Ladder.layer
  }))
}

export const Limits = Context.Reference<{ noteChars: number; summaryChars: number; checksPerMinute: number }>(
  "tutor/Limits", { defaultValue: () => ({ noteChars: 280, summaryChars: 1500, checksPerMinute: 120 }) }
)

const afterCheck = Effect.fn("afterCheck")(function*(result: CheckResult) {
  const notifier = yield* Effect.serviceOption(Notifier)
  if (Option.isSome(notifier) && result.dueSoon) yield* notifier.value.queueNudge(result)
})
```

### 4. Shared configuration (ch. 9)

One base config for everything the Worker, the learner DO and the CLI share, extended per surface with Struct.assign and provided with Layer.succeed. Alchemy binds the values at deploy, so Config is read in layer construction, never inside a handler.

```ts
const BaseConfig = Config.all({ appUrl: Config.URL("APP_URL"), env: Config.Literals(["dev", "prod"], "ENV") })
export class WorkerEnv extends Context.Service<WorkerEnv, Config.Success<typeof WorkerConfig>>()("tutor/WorkerEnv") {
  static readonly layer = Layer.effect(WorkerEnv, WorkerConfig)
}
const WorkerConfig = Config.all({ base: BaseConfig, resendKey: Config.Redacted("RESEND_API_KEY") })
  .pipe(Config.map(({ base, ...rest }) => Struct.assign(base, rest)))
```

### 5. LayerMap for per-key resources

The hosted agent runs on the learner's own Anthropic key. ClientMap builds one AnthropicClient layer per key, shares it across that learner's turns and drops it after idle time.

```ts
export class ClientMap extends LayerMap.Service<ClientMap>()("tutor/ClientMap", {
  lookup: (learnerId: LearnerId) => Layer.unwrap(Effect.gen(function*() {
    const key = yield* KeyVault.use((v) => v.anthropicKey(learnerId))
    return AnthropicClient.layer({ apiKey: key }).pipe(Layer.provide(FetchHttpClient.layer))
  })),
  idleTimeToLive: "10 minutes"
}) {}

const turn = runTurn(input).pipe(Effect.provide(ClientMap.get(input.learnerId)))
```

### 6. Middleware on every surface

Auth that has to answer with a real HTTP 401 runs in the router before McpServer. Inside, McpServer.middleware provides CurrentPrincipal and McpServer.visibility hides tools by scope. The web API uses an HttpApiMiddleware service with bearer and cookie security; the socket uses RpcMiddleware.

```ts
const McpAuth = McpServer.middleware<{ provides: CurrentPrincipal }>()(
  Effect.gen(function*() {
    const tokens = yield* TokenStore
    return (effect, { headers }) => Effect.flatMap(tokens.principalFromHeader(headers["authorization"]), (p) =>
      Effect.provideService(effect, CurrentPrincipal, p))
  })
)
const WriteVisible = McpServer.visibility(() => Effect.map(CurrentPrincipal, (p) => p.scopes.has("tutor:write")))

export const McpRegistrations = Layer.mergeAll(
  McpServer.toolkit(ReadTools),
  McpServer.toolkit(WriteTools).pipe(Layer.provide(WriteVisible.combine(McpAuth).layer)),
  McpServer.toolkit(ManageTools).pipe(Layer.provide(WriteVisible.combine(McpAuth).layer))
).pipe(Layer.provide(McpAuth.layer))

export class WebAuth extends HttpApiMiddleware.Service<WebAuth, { provides: CurrentPrincipal }>()("tutor/WebAuth", {
  security: { bearer: HttpApiSecurity.bearer }, error: Unauthorized
}) {}
```

### 7. Registering layers (ch. 14)

Typed things (toolkits, the HttpApi) come from static lists. One untyped thing comes from a registering layer: the edge router's map from tool name to scope. Each mounted contract layer adds its entry, so a contract that isn't mounted can't be reached and the router never drifts from what is served.

```ts
export const ScopeRegistry = Context.Reference<Map<string, Scope>>("tutor/ScopeRegistry", { defaultValue: () => new Map() })
export const registerScope = (c: AnyContract) =>
  Layer.effectDiscard(Effect.map(ScopeRegistry, (m) => void m.set(c.spec.name, c.spec.scope)))
```

### 8. Carrying context into deferred work (ch. 5)

Notifications, audit writes and the DO alarm run after the request that caused them. We capture the context once, keep only what the deferred work needs, and never carry the request's Scope or CurrentPrincipal into it.

```ts
const deferNotify = Effect.fn("deferNotify")(function*(job: NudgeJob) {
  const ctx = Context.pick(Notifier, Audit)(yield* Effect.context<Notifier | Audit>())
  const run = Notifier.use((n) => n.send(job)).pipe(Effect.provideContext(ctx))
  yield* outbox.enqueue(run) // drained by the alarm, outside transactionSync
})
```

### 9. Schema transforms and variant models (ch. 8)

One Model.Class per stored table gives the select, insert, update and json shapes from one declaration, so rows, inserts and API responses can't drift. Learner text is trimmed and capped in the schema, and decode failures become TextRejected with a JSON Pointer to the field.

```ts
export class CheckRow extends Model.Class<CheckRow>("CheckRow")({
  seq: Model.GeneratedByApp(Schema.Int),
  eventId: EventId, skillId: SkillId, outcome: CheckOutcome, prompted: Schema.Boolean,
  note: Model.FieldOption(ShortText(280)),
  occurredAt: Schema.DateTimeUtc,
  recordedAt: Model.DateTimeInsert,
  clientName: Model.Sensitive(Schema.String)
}) {}
// CheckRow.insert, CheckRow.json and CheckRow.jsonCreate are derived.
```

### 10. Streams

The learner DO holds a SubscriptionRef of the projected snapshot and a PubSub of changes. WatchLearner turns them into a Stream over RPC; SendTurn streams the agent's parts. Both are RPCs with stream success, so the client gets backpressure and cancellation for free.

```ts
export const WatchLearner = Rpc.make("WatchLearner", { success: LearnerChange, stream: true })
export const SendTurn = Rpc.make("SendTurn", { payload: { topicId: TopicId, text: ShortText(4000) }, success: AgentPart, error: AgentError, stream: true })

const watch = Effect.gen(function*() {
  const hub = yield* ChangeHub
  return Stream.fromPubSub(hub.changes).pipe(Stream.throttle({ cost: () => 1, units: 20, duration: "1 second" }))
})
```

### 11. Scheduling and retries

One retry policy per kind of dependency, declared once. Rate limiting at the edge uses RateLimiter; the exact per-learner limit stays inside transactionSync. The DO alarm drives review nudges.

```ts
export const storageRetry = Schedule.exponential("50 millis").pipe(Schedule.jittered, Schedule.upTo("2 seconds"))
export const emailRetry = Schedule.exponential("1 second").pipe(Schedule.jittered, Schedule.recurs(5))

const readTopic = (id: TopicId) => store.topic(id).pipe(Effect.retry({ schedule: storageRetry, while: isTransient }))
```

### 12. The hosted agent: chat branching, fallback plans and model comparison (ch. 4, 10)

Chat is a service, so a "what if" (try a harder question, preview a hint) runs on a copy built from the outer history and never touches the persisted conversation. ExecutionPlan gives model fallback. Comparing models runs one agent effect against several LanguageModel layers in parallel; we use that as an offline eval harness, not in production.

```ts
const previewHint = Effect.fn("previewHint")(function*(skill: SkillView) {
  const outer = yield* Chat.Chat
  const branch = yield* Chat.fromPrompt(yield* Ref.get(outer.history))
  return yield* branch.generateText({ prompt: hintPrompt(skill) })
})

const AgentPlan = ExecutionPlan.make(
  { provide: AnthropicLanguageModel.model("primary"), attempts: 2 },
  { provide: AnthropicLanguageModel.model("fallback") }
)
const reply = runTurn(input).pipe(Effect.withExecutionPlan(AgentPlan))
```

### 13. Observability

Every service method is an Effect.fn with a span name. CloudflareTracer records spans in the Workers trace and Otlp ships traces, logs and metrics to the collector. Agent calls add GenAI attributes. Expected errors carry ErrorReporter.ignore, so only defects page anyone.

```ts
export const Telemetry = Layer.mergeAll(
  Otlp.layer({ baseUrl: "https://otel.example", resource: { serviceName: "tutor-worker" } }),
  CloudflareTracer.layer
).pipe(Layer.provide(OtlpSerialization.layerJson), Layer.provide(FetchHttpClient.layer))

const checks = Metric.counter("tutor_checks_total")
const recordCheck = Effect.fn("LearnerStore.recordCheck")(function*(input: RecordCheckInput) {
  yield* Effect.annotateCurrentSpan({ skillId: input.skillId, outcome: input.outcome })
  // …
  yield* Metric.update(checks.pipe(Metric.withAttributes({ outcome: input.outcome })), 1)
})
```

### 14. Testing

Each surface has an in-memory client: McpTest.makeClient for tools, HttpApiTest for the web API, RpcTest.makeClient for the socket. Pure rules get property tests from Arbitrary.schema. Time-dependent rules run under TestClock. Services are swapped with Layer.mock.

```ts
it.effect("a second correct check on another day makes level 4 eligible", () => Effect.gen(function*() {
  const client = yield* McpTest.makeClient(McpRegistrations, { protocols: [McpProtocol.v2026_07_28] })
  yield* client.callTool({ name: "record_check", arguments: check({ outcome: "correct", targetLevel: 4 }) })
  yield* TestClock.adjust("1 day")
  const result = yield* client.callTool({ name: "record_check", arguments: check({ outcome: "correct", targetLevel: 4 }) })
  expect(result.structuredContent).toMatchObject({ raiseEligible: true, missing: [] })
}).pipe(Effect.scoped, Effect.provide(TestLearner)))
```

### Talk chapters we don't adopt

- **Atomic file writes (ch. 7):** Workers have no filesystem. Our atomic step is the one transactionSync that decides and appends.
- **Dynamic meta-schemas (ch. 12):** no current need; it becomes relevant if the agent proposes rubrics as data (open question 4).
- **Iframe RPC servers (ch. 13):** no embedded sandboxes in the first release; the pattern fits a future code-exercise runner.
- **Decision models (ch. 11) and agent traits (ch. 15):** decision models are a real option for cheap grading (open question 3); Traits is the speaker's product and not something we depend on.

## Open questions

1. **Run the learner on effect/cluster through @effect/platform-cloudflare?** 4.2.0, unchanged from 4.1.7, runs cluster Entities, Workflows, DurableQueues, Singletons and ClusterCron on Durable Objects, wired through Alchemy with AlchemyCloudflareCluster.make. That could replace the hand-written Learner DO with a Learner entity (its RPCs become the LearnerStore client), the deletion Cloudflare Workflow with an effect Workflow (DurableClock for the 7-day undo, DurableDeferred for UndoDelete), the Notifications queue with a DurableQueue, and the hourly re-arm cron with ClusterCron. Each entity gets its own SQLite through CloudflareCluster.DurableObjectSqlClient, and jurisdiction "eu" is supported. Against it: the package is experimental, its README says a live deployment smoke test hasn't been run, entity handlers run one at a time by default (a long agent turn would hold the learner unless SendTurn uses Rpc.fork), and decide-and-append must stay one SQLite transaction inside the entity. My pick is a spike in the first milestone behind the LearnerStore service, keeping the hand-written DO as the fallback, since nothing above LearnerStore changes either way.
2. **How do we live with unstable subpaths?** Every module we use outside core (ai, http, http-api, rpc, sql, persistence, crypto, jose, observability, schema) can change in a minor release. The plan is every @effect/\* at exactly 4.2.1, upgrades in one change at a time, and contract snapshot tests (JSON Schema per tool, OpenAPI document) that fail on any surface drift.
3. **Use DecisionModel for cheap grading?** Decision.classify and Decision.rate give typed labels with probabilities far cheaper than an LLM call, which fits misconception codes and a first-pass answer rating. It would stay advisory: the pure rules still decide levels. It needs a provider choice and an accuracy check against agent-graded history.
4. **Rubrics as data?** If the agent should propose grading rubrics per skill, dynamic meta-schemas (SchemaRepresentation) let it return a shape we hydrate and validate. Not needed for the first release.
5. **Check kinds.** The rules only depend on edge\_case and teachback; recall and apply in CheckKind are my proposal for the other kinds an agent records. Confirm or replace the list before the schema ships.
6. **Web API style.** The sketches project every contract to POST /name, which keeps one handler per contract and suits the generated client. Reads could instead be GET with ETag for caching; the projection supports either, and the choice should be made once for all reads.
7. **ScopeRegistry ordering.** The registering-layer pattern relies on contract layers being built before the router reads the map. That needs a test at the composition root, or we fall back to deriving the map from the static contract list.
8. **effect/ui instead of vendored Effect UI.** The system design vendors @effect/ui preview tarballs pinned at 9a74c82. effect/ui now ships inside effect at the same version as every other package, with @effect/ui-devtools on npm, so the vendoring, the sha pin and the preview-build retention risk go away. Imports change from @effect/ui to effect/ui and the kit moves to effect/ui/kit. I couldn't compare 9a74c82 with 4.2.0 line by line, because preview builds aren't reachable from here, but every name the design uses exists. I also found no Effect UI adapter in the published Alchemy 2.0.0-beta.87 packages (alchemy, @alchemy.run/cloudflare, @alchemy.run/frontend-frameworks), so the rule to pick one sha for both may no longer apply.
