# Socratic Tutor v3: canonical architecture

Status: accepted, 2026-12-19; brought up to date with Wave 3, ED3 and the Wave 4 scaffold on 2026-12-20. This is the canonical record of the v3 architecture. It writes down every decision in the shared lane contract (`SPEC.md`), the Cloudflare corrections and closed gaps that shaped it, and the lint and tooling stack that enforces it. Where `system-design.md`, `tutor-table-design.md` or `tutor-api-design.md` disagree with this page, this page wins.

v3 is greenfield. There are no users to migrate, so nothing below keeps a v1 or v2 path alive.

## Decisions at a glance

1. **One Learner Durable Object per learner** holds all learning data: events, projections, sessions, credentials, jobs, transcripts and an outbox. Agent requests touch only that object.
2. **Global D1 is a directory, not a database of learners.** It holds `learners`, `learner_alarms`, `tombstones` and Better Auth's tables. It holds no tokens, time zones or learning data.
3. **Personal tokens are keyed HMAC tokens.** The edge rejects a forged token with no I/O and without waking an object, and the learner object's `credentials` table is the authoritative check, so revocation is instant.
4. **MCP is stateless on protocol `2026-07-28` only.** Elicitation uses a signed `requestState` round trip, not a held session.
5. **Every surface comes from one contract.** `defineContract` produces the MCP tool, the HTTP endpoint and the service layer, and only `packages/capability` calls the surface builders.
6. **Domain logic is pure.** Deciders return `Result`, projections are exhaustive folds, and errors describe themselves.
7. **Side effects leave through the outbox.** Review reminders and pseudonymous analytics facts go from the object's `outbox` to Queues, then to the `Mailer` and an `AnalyticsSink`.
8. **Migrations are lazy and per object.** `Cloudflare.SqlMigrations` and Drizzle apply them atomically when an object activates, and Vitest runs the same SQL on `:memory:`.
9. **Effect 4.2.1 throughout:** `Context.Service`, `Context.Reference`, `Layer`, `Layer.unwrap`, `LayerMap`, `Effect.fn`, `Schema.TaggedError`, `Schema.TaggedUnion`, `Match.tagsExhaustive`, `Result`, `Option`, `DateTime`, `Clock`, `ErrorReporter`, `Metric`, `HttpRouter`, `HttpApi`, `HttpClient`, `effect/crypto` (`Mac`, `Digest`, `SecureRandom`, `Aead`) and `effect/ai` (`McpServer`, `McpProtocol`, `McpSchema`, `Tool`, `Toolkit`). Effect's own lint stack (`@effect/tsgo` and Oxlint) enforces the code rules, and `scripts/lint.ts` the repo's architectural boundaries.

## Code rules and how they're enforced

These hold in every lane. The right-hand column is what fails the build. Rules marked *review* have no automatic check yet.

| Rule | Enforced by |
| --- | --- |
| No legacy paths: no v1→v2 event shims, `2025-11-25` MCP sessions, v2's held `read_answer` poll, `waiting.ts`, v2's `beats`/`beats_shown` tables and `show_beat`, `note_misconception`, `sessionApi.ts`. Wave 3's `show_beat` and `read_answer` are new contracts over the stage store: `read_answer` answers at once and never holds a request | Review; the lanes delete them |
| Effect 4.2.1 APIs only, checked against `code/node_modules/.pnpm/effect@4.2.1/node_modules/effect/dist/` | `effecttsgo/outdated-api`, typecheck |
| `effect/Data` is allowed for internal ADTs (`Data.TaggedEnum`, `Data.TaggedEnum.WithGenerics`) and value-equality keys (`Data.Class`, e.g. `SkillKey`). Wire, boundary and event types use `Schema.*` | `scripts/lint.ts` never bans `effect/Data` (a test pins this); wire types: review |
| No `as any` | `typescript/no-explicit-any` |
| No `as unknown as`, unless an external library forces it and a `SAFETY:` comment says why | Review |
| No `async`/`await` or `new Promise` in Effect modules; wrap a Promise SDK once, at its adapter | `effecttsgo/async-function`, `effecttsgo/new-promise`, `typescript/no-floating-promises` |
| No `new Date()`/`Date.now()` (use `DateTime.now`/`Clock`), `Math.random()` (`Random`/`SecureRandom`), `fetch()` (`HttpClient`), `crypto.randomUUID()`, `node:crypto` (`effect/crypto`), `console.*` (`Effect.log*`), `process.env` (`Config`), timers (`Effect.sleep`/`Schedule`) | `effecttsgo/global-{date,random,fetch,console,timers}`, `crypto-random-uuid`, `process-env`, each with its `-in-effect` variant, and `node-builtin-import` |
| No mutable module-level `let` in `src/` | Review (`eslint/prefer-const` catches only the ones never reassigned) |
| Files stay small: about 250 lines or fewer in `src/` | `eslint/max-lines` (250, not counting blank lines or comments) on `packages/*/src` and `apps/*/src` |
| The package import DAG | `scripts/lint.ts`: `no-cross-layer-imports`, `no-core-adapters`, `no-browser-server-imports`, `logic-has-no-host` |
| Only `packages/capability` calls `Tool.make`, `Toolkit.make`, `HttpApi.make`, `HttpApiGroup.make`, `HttpApiEndpoint.*`, `HttpApiBuilder.*`, `Rpc.make`, `RpcGroup.make` | `scripts/lint.ts`: `no-hand-rolled-surface` |
| Visible text never joins two values with a separator | `scripts/lint.ts`: `separator` |
| Lanes edit only the files they own, and commit when green | Review |

An explained exception to a `scripts/lint.ts` rule is a `// lint-allow <rule>: <reason>` comment on the line or the line above. An exception to an Oxlint rule is `// oxlint-disable-next-line <rule> -- <reason>`.

## Packages and the import DAG

A package imports only the packages listed against it. `scripts/lint.ts` (`LAYERS`) enforces this table.

| Package | May import | Role |
| --- | --- | --- |
| `@tutor/domain` | none | Pure: IDs, text codecs, check primitives, errors, events, deciders, policy, projection, analytics facts |
| `@tutor/design-system` | none | Tokens, and each primitive's options with its web, iOS and terminal views |
| `@tutor/diagram` | domain, design-system | The tutor's diagrams on `@effect-diagram/*` 3.0.0: the look, engine, board and web views |
| `@tutor/media` | domain, design-system, diagram | Code morph and narration on one clock (Wave 4) |
| `@tutor/ui` | domain, design-system, diagram, media | The components: one logic file, and a web, an iOS and a terminal view of it |
| `@tutor/scheduler` | domain | FSRS-6 through ts-fsrs 5.4.2, and the older ladder |
| `@tutor/capability` | domain | `defineContract`, `toToolkit`, `toHttpApi`, `CallWatch` |
| `@tutor/core` | domain, capability, scheduler, diagram | Principal, surface adaptation, ports, capabilities, `mcp.ts`, browser-safe `api.ts` |
| `@tutor/learner-store` | domain, capability, core, scheduler, diagram | The Learner Durable Object, its Drizzle schema and repositories |
| `@tutor/auth` | domain, capability, core | Keyed HMAC tokens, the D1 directory, Better Auth |
| `@tutor/course` | domain, capability, core, diagram | Shared courses, the catalogue, the corpus engine and its search, citation checks, seeds |
| `@tutor/billing` | domain, capability, core | Plans, budgets and payments for the Hosted plan (Wave 4) |
| `@tutor/agent` | domain, capability, core, scheduler, diagram, billing, media | The hosted tutor agent, the beat writer, the Decision grader and the FSRS-6 mastery engine |
| `@tutor/api` | domain, capability, core, scheduler, learner-store, auth, course, billing, agent, diagram, media, ui | The Worker: one Effect `HttpRouter`, MCP, HTTP API, queue consumers |
| `@tutor/web` | domain, capability, core, design-system, diagram, media, ui | The Effect UI web app, with the public landing page |
| `@tutor/gallery` | domain, design-system, diagram, media, ui | Every component in every state |
| `@tutor/tui` | domain, capability, core, design-system, diagram, media, ui | The terminal app, `byasking`, on OpenTUI and `@effect/ui-opentui` (Wave 4) |
| `@tutor/ios` | domain, capability, core, design-system, diagram, media, ui | The iOS app on `@effect/ui-native` (Wave 4) |
| `@tutor/e2e` | domain, capability, scheduler, core, learner-store, auth, course, billing, agent, diagram, media, api | End-to-end tests across the Worker and its stores (Wave 4) |
| `@tutor/infra` | api, web | The Alchemy stack |

The pure core (domain, scheduler, capability, core) imports no adapters: no `node:`, `cloudflare:`, Alchemy, `@cloudflare/*`, `@effect/platform-*`, `@effect/sql-*`, `effect/sql`, `effect/http`, Better Auth or Drizzle. `effect/ai`, `effect/http-api` and `effect/crypto` are allowed, since contracts and MCP surfaces are built from them. The browser and native builds (web, gallery, ios, ui, diagram, media) import no server-only module, including `@tutor/billing`, `@tutor/learner-store`, `@tutor/auth`, `@tutor/api`, `@tutor/infra`, Drizzle and `@effect/platform-node`. A component's `*.logic.ts` imports no host (`effect/ui/html`, `effect/ui/kit`, `@effect/ui-*`, the design system's web, native and terminal views, `@tutor/diagram/web`, `@tutor/media/web`, the diagram board's UI), so every host can render it.

## `@tutor/domain`

- **Branded IDs (`ids.ts`):** `LearnerId`, `TokenId`, `CourseId`, `CourseVersion`, `SkillId`, `EventId`, `SessionHandle`, `DiagramId`, `JobId`, `TurnId`, `Actor`. `SkillKey` is a `Data.Class<{ readonly courseId: CourseId; readonly skillId: SkillId }>`, so two keys for the same skill are `Equal` and hash alike.
- **Text codecs (`text.ts`):** `PlainText(max)` is a `Schema.decodeTo`/`SchemaTransformation` that applies NFKC, strips invisible characters, rejects HTML, markdown images and URLs, and checks the length in code points against `max`. `Name = PlainText(120)` and `ShortPlan = PlainText(120)`. `MisconceptionCode` matches `/^[a-z][a-z0-9_]{0,39}$/`.
- **Check primitives (`check.ts`):** `Level` (branded 0 to 5), `CheckKind` (`diagnostic | practice | review | edge_case | teachback | final`), `Outcome` (`correct | partial | wrong`), `Confidence` (`low | medium | high`), `Rating` (`again | hard | good | easy`), `HintCount` (0 to 10), and `Grader`, a `Schema.TaggedUnion` of `Agent`, `Decision` and `Import`.
- **Errors (`errors.ts`):** each extends `Refusal` (`refusal.ts`), a `Schema.TaggedError` that sets `[ErrorReporter.ignore]` and takes three things: the tag, the fields, and a function from the fields to the message. The message has the form `<what>. <why>. Fix: <step>`, so it tells an agent what to do. The errors are `UnknownSkill { skillId }`, `UnknownCourse { courseId }`, `LevelChangeNotEarned { skillId, missing }`, `StaleLevel { skillId, current }`, `VersionConflict { courseId, currentVersion }`, `IdempotencyConflict { key }`, `TextRejected { field, reason }`, `RateLimited { retryInSeconds }`, `QuotaExceeded { quota, limit }`, `SessionClosed { session }`, `CoursePinned { courseId, pinned }`, `InvalidSkillMap { problems }`, `UnknownJob { jobId }`, `InvalidJobState { jobId, status }`, `ElicitationUnsupported { mode: "form" | "url" }` and `WriteRefused { reason: Schema.Union([...]) }`.
- **Events (`events.ts`):** `TutorEvent`, a `Schema.TaggedUnion` with `EVENT_SCHEMA_VERSION = 1`:
  - `Enrolled { courseId, title, version, skills }`
  - `SessionStarted { session, courseId }`
  - `SessionEnded { session, courseId, focusNext: NullOr(SkillId), nextStep: NullOr(ShortPlan) }`
  - `CheckRecorded { checkId, session, courseId, skillId, kind, outcome, prompted, hintCount, confidence: NullOr(Confidence), targetLevel, timeZone: NullOr(String), misconceptions: Array(MisconceptionCode), resolvedMisconceptions: Array(MisconceptionCode), answerRef: NullOr(EventId), grader: Grader }`
  - `CheckVoided { checkId, courseId, skillId }`
  - `LevelChanged { courseId, skillId, from, to, reason: "placement" | "requested" | "learner" }`
  - `DiagramShown { diagramId, revision, session, courseId, skillId }`
  - `DiagramPatched { diagramId, revision, session, courseId }`
  - `BoardActionRecorded { diagramId, revision, session, courseId, skillId, picked }`

  There is no `PayloadRef`, `MisconceptionNoted`, `BeatShown` or `AnswerGiven`. Misconceptions travel on `CheckRecorded`, and question and answer text is never stored on an event.
- **Deciders (`deciders/`):** `decideEnroll`, `decideStartSession`, `decideEndSession`, `decideCheck`, `decideLevelChange` and `decideVoidCheck`. Each is pure and stateless and returns `Result.Result<ReadonlyArray<TutorEvent>, DomainError>`. Deciders never throw and never do I/O.
- **Policy and projection (`policy.ts`, `projection.ts`):** `MasteryPolicy` is a `Context.Reference` with default L0 to L5 rules, alongside `canRaise`, `rating` and `localDay`. `project()` is a `Match.tagsExhaustive` fold. `CheckRecorded` adds its `misconceptions` and removes its `resolvedMisconceptions`, and `SessionEnded` records `lastNextStep` and `lastFocusNext` per course.
- **Analytics (`analytics.ts`):** `AnalyticsFact`, a `Schema.TaggedUnion` carrying a pseudonymous `cohortId`, `eventId`, `occurredAt` and structured codes only, never personal data or free text.

## `@tutor/capability`

- **`defineContract(name, spec)`** returns a `Context.Service` factory class with `static readonly contractName: Name`, `static readonly spec`, `static readonly tool`, `static readonly endpoint` (when `spec.http` is set) and `static readonly layer`. `spec.mcp` carries `exposed`, `meta`, `usesElicitation`, `toModelOutput` and `visibleWhen`.
- **`tool`** is a `Tool.make` with the contract's own `failure` schema, with no `ToolError` wrapper. It is widened with `McpSchema.InputRequired` when `spec.mcp?.usesElicitation` is set, and carries `Tool.Meta` and `toModelOutput`. `McpServer` then emits `error.message`, `_meta["website.effect/toolError"]` and `input_required` natively.
- **`toToolkit`** builds `{ toolkit, layer, tools }` with no `any` casts.
- **`toHttpApi`** builds `HttpApi.make("TutorApi")`, grouped `read | write | manage | jobs | transcripts`. Each error tag maps to a status with `HttpApiSchema.status`, and `HttpApiMiddleware.layerSchemaErrorTransform` turns decode errors into `TextRejected` (422).
- **`CallWatch`** is a `Context.Reference` that wraps every capability call in `Effect.withSpan`, counts it in `Metric.counter("tutor_capability_calls_total")` and gives audit hooks a place to attach.

## `@tutor/core`

- **Principal (`principal.ts`):** `learnerId`, `tokenId`, `client`, `agent`, `scopes` and `jurisdiction: "g" | "e"`. The learner's time zone isn't here: it lives in the learner object's settings, so no MCP call reads D1 for it.
- **Surface (`surface.ts`):**
  - `SurfaceCapabilities` records what the connected client can do: `protocolVersion`, `transport`, `clientName`, `clientVersion`, `elicitation: { form, url }`, `mcpApps: { supported, displayModes, appTools }`, `tasks`, `events`, `skills` and `files`.
  - `CurrentSurface` is a `Context.Service`, filled by `parseSurface(requestContext)`.
  - `SurfaceMiddleware` (`McpServer.middleware<{ provides: CurrentSurface }>()`) logs `mcp.surface.probe` on `tools/list` and annotates the current span.
  - `GateVisibility` (`McpServer.visibility`) shows a capability only when the OAuth scopes cover it (`covers(p.scopes, c.scope)`) and `c.mcp?.visibleWhen(surface)` holds.
  - `McpGate = GateVisibility.combine(SurfaceMiddleware)`.
- **Ports (`ports/`),** narrow `Context.Service`s that adapters implement:
  - `ClientInteraction`: `askForm` and `askUrl`, returning `Effect<ElicitOutcome<A>, McpSchema.InputRequired | ElicitationUnsupported>`. `ElicitOutcome<A>` is a generic `Data.TaggedEnum`: `Accepted { value } | Declined | Cancelled`.
  - `JobRunner`: `startJob`, `getJob`, `listJobs`, `cancelJob` and `submitJobInput` over `JobView`.
  - `TranscriptStore`: `appendTurns` and `listTurns`.
  - `ReviewDue`: the job a reminder is sent from. It says how many reviews wait and never which.
  - `AnalyticsSink`: `writeFacts(facts: ReadonlyArray<AnalyticsFact>)`.
  - `Grader`: `grade(check)`, with `Grader.reported` as the default layer.
  - `LearnerStore` and `LearnerTx`: the typed store and its atomic boundary.
  - The ports over one learner's object (`LearnerStore`, `StageStore`, `DiagramStore`, `JobRunner`, `SettingsStore`, `GradeBook`, `SkillMapEditor`) take their types from the tables in `learner/calls.ts`: each call's input, answer and failures, once. The object's wire, its client and its handlers are read from the same tables. `CallerCalls` cross with who is calling; `OwnCalls` come out the same whoever asks.
- **Capabilities (`capabilities/`),** one small file per capability or coherent group:
  - Read: `whoami`, `list_courses`, `get_course`, `get_due_reviews`, `get_skill_history`, `get_job`.
  - Write: `create_course`, `start_session`, `record_check`, `request_level_change`, `end_session`, `cancel_job`. `record_check` carries `misconceptions` and `resolvedMisconceptions` and has a terse `toModelOutput`, with no `question` or `answerSummary`. `end_session` takes an optional `focusNext` and an optional `nextStep` of at most 120 characters.
  - Manage: `delete_course` (confirms through `askForm`), `void_check`, `export_my_data`, `configure_byo_key` (always through `askUrl`, never a form, so a key never passes through the client).
  - HTTP only: `ingest_turns` (`POST /api/transcripts/turns`).
  - Not offered: `import_session` and `submit_import` (`POST /api/imports`), until something reads imports.
  - Added in Wave 3 and ED3, bringing the MCP tools to 37 (Wave 8): the catalogue, courses and corpora (`search_corpus` among them), the session stage (`show_beat`, `update_stage`, `list_beats`, and `read_answer` for an answer given on the page, which the page itself sends with the HTTP-only `submit_answer`), diagrams (source, patch, engine, views and a guide), grades, levels, the skill map, settings and a learner's own key.
- **`mcp.ts`:** `TutorRegistrations` (the toolkits gated by `McpGate`, plus `McpServer.skill`) and `SERVER_INFO`. MCP `2026-07-28` only.
- **`api.ts`:** the browser-safe `TutorApi`, projected from `toHttpApi`.

## MCP: one stateless lane

- The Worker mounts `McpServer.layerHttpRequestScoped({ protocols: [McpProtocol.v2026_07_28], ... })` directly on its `HttpRouter`. There is no `2025-11-25` session lane, no session Durable Object and no `read_answer` polling.
- **Elicitation without a session.** `ClientInteraction.mcpStateless` first checks `CurrentSurface.elicitation.form`/`.url` and fails with `ElicitationUnsupported` if the client didn't declare the mode, because `2026-07-28` rejects an undeclared elicitation with a 400. In round 1 it signs `{ key, learnerId, exp, state }` with `Mac.hmacSha256` into `requestState` and fails with `McpSchema.InputRequired`. In round 2 it checks the signature with `Mac.timingSafeEqual`, the expiry and the `learnerId` binding, then decodes `McpSchema.ElicitResult` into an `ElicitOutcome`.
- **Edge checks** in `McpAuthMiddleware`: the tool name comes from `McpServer.decodeNameHeader` (which also handles base64-wrapped names), never a raw `mcp-name` header. Scopes are checked before routing, and Cloudflare's RateLimit binding limits at the edge. Exact limits are a GCRA over `rate_buckets` inside the learner object.

## Auth and personal tokens

**Format:** `stp_<v>_<j>_<learnerId>_<random24>_<hmac16>`

| Part | Meaning |
| --- | --- |
| `<v>` | Key version: `1`, `2`, ... |
| `<j>` | Jurisdiction: `g` (global) or `e` (EU) |
| `<learnerId>` | The learner ID, which is the Durable Object's name |
| `<random24>` | 24 random bytes from `SecureRandom`, base64url (32 characters) |
| `<hmac16>` | HMAC-SHA256 over `stp\|v<v>\|<j>\|<learnerId>\|<random24>`, truncated to 16 bytes, base64url (22 characters) |

Parse by fixed widths, never by splitting on `_`. The base64url alphabet itself contains `_`, so `<random24>` and `<hmac16>` can too. Read `<v>` and `<j>` from the front, the last 22 characters as `<hmac16>`, the 32 before them as `<random24>`, and the rest as `<learnerId>`.

- **Edge check (`TokenEdgeVerifier`):** recompute the HMAC with the key for `<v>` from `TokenKeyRing` (`Map<version, Mac.Key>` plus the active version) and compare in constant time with `Mac.timingSafeEqual`. A forged or tampered token is rejected with no I/O and no Durable Object wake. Rotating keys means adding `v2`: tokens minted under `v1` keep verifying until `v1` leaves the ring.
- **Authoritative check (the learner object):** the `credentials` table holds `Digest.sha256(token)`, so revocation takes effect at once, with no D1 call.
- **OAuth:** `OAuthResourceServer` validates OAuth tokens, also without a D1 call per request.
- **Caching rule:** token validity, OAuth grants, revocation and tombstones are never kept in a Worker isolate's `effect/Cache`. An isolate cache would keep serving a revoked token. Only public, immutable metadata (JWKS, CIMD documents) may use `Cache`.
- **CSRF and Turnstile:** `CsrfService` is a pure Effect service over `Mac` and `WorkerConfig`, built once rather than per call. `TurnstileVerifier` uses `HttpClient`, not `fetch`.

## Data

### Global D1: the directory

- **Tables:** `learners` (`learner_id`, `user_id`, `jurisdiction`, `status`, `created_at`, `delete_after`), `learner_alarms` (`learner_id`, `jurisdiction`, `next_at`, `reason`, `updated_at`), `tombstones` (`learner_id`, `jurisdiction`, `deleted_at`, `purge_after`), plus Better Auth's Drizzle tables. There is no `personal_tokens` table, no `time_zone` column and no learning data.
- **Schema and migrations:** `packages/auth/src/db/schema.ts`, with migrations that `drizzle-kit generate` writes into `packages/auth/drizzle/`.
- **Access:** Drizzle over `drizzle-orm/effect-d1`, with `D1Client.batch` for multi-statement atomic writes (D1 has no interactive transactions). The `AccountDirectory` service returns `Option`, never `| null`. It throttles alarm-index updates to changes of more than 15 minutes.
- **Read replication:** `readReplication: { mode: "auto" }`. Read-your-writes on `/api/*` comes from the Sessions API: the Worker reads an `x-d1-bookmark` request header (default `"first-unconstrained"`), opens `withSession(bookmark)` and returns the new bookmark in the `x-d1-bookmark` response header. The web client keeps the latest bookmark and sends it only on `/api/*`.

### Learner Durable Object: SQLite

- **Tables:** `learner` (one row: `learner_id`, `time_zone`, `projection_version`, `nudges_enabled`, counters), `credentials`, `events`, `enrolments`, `skill_state`, `sessions`, `idempotency`, `rate_buckets`, `diagrams`, `stage_beats`, `stage_answers`, `stage_own_nodes`, `stage_steers`, `jobs`, `transcript_turns`, `outbox`, `learner_secrets` and `grade_corrections`.
- **Schema and migrations:** `packages/learner-store/src/db/schema.ts`, with migrations generated into `packages/learner-store/drizzle/`.
- **Lazy, per-object migrations:** the migration SQL is bundled into the object through `Cloudflare.SqlMigrations` and applied with `Drizzle.DurableObject` when the object activates, atomically and before it serves any method. An object that is never touched is never migrated, and no fleet-wide migration step exists. Vitest applies the same generated SQL on `:memory:` through `drizzle-orm/effect-sqlite-node` and its migrator.
- **Repositories (`src/repos/`):** learner settings (time zone, nudges), credentials, the event journal, sessions, idempotency (`Digest.sha256` and `Equal`), the GCRA rate gate, jobs, transcripts (idempotent on `(externalSessionId, turnId)`) and the outbox.
- **The object itself (`Learner.do.ts`)** holds no `McpServer` and no `HttpRouter` lane. It broadcasts `LiveChange` (`ProjectionChanged | DiagramChanged | JobChanged`) through `PubSub`/`SubscriptionRef` to hibernatable `/api/live` WebSockets. After each write it arms the alarm for the next `min(due_at)`, and `alarm()` drains the outbox.

### Asynchronous work

- The `outbox` has two channels, `"notification"` and `"analytics"`, each row with a unique `dedupe_key`. Rows are written in the same transaction as the events that cause them and drained after commit, so a fact is never sent for a write that didn't happen.
- **Notifications:** the `NotificationsQueue` (with a dead-letter queue) carries `ReviewDue` jobs to `NotificationsConsumer`. That consumer mails each reminder once, with a signed link that turns reminders off, and remembers which it sent.
- **Analytics:** the `AnalyticsQueue` (with a dead-letter queue) carries `AnalyticsFact` batches to `AnalyticsConsumer`, which writes them through `AnalyticsSink`. The default sink writes NDJSON batches to an R2 bucket (`AnalyticsBucket`). Because the sink is a port, a Postgres sink can replace it later without touching producers. Facts are pseudonymous: `cohortId = HMAC(ANALYTICS_KEY, learnerId)`, with no personal data and no free text.

## The Worker (`apps/api`)

- One Effect `Layer` graph and one `HttpRouter`: `ErrorReporter.layer`, `WebCrypto.layer`, `FetchHttpClient.layer`, `Logger.consoleJson` (or `Logger.pretty` in dev). There are no Promise islands, no `run()`/`bridge()` wrappers, no mutable module-level state and no raw `fetch()`.
- **Configuration:** `WorkerConfig`, built with `Config.all` and `Struct.assign`: `TUTOR_DOMAIN`, `stage`, and the secrets as `Redacted` (`consentSecret`, `tokenEdgeKey`, `turnstileSecret`), plus `turnstileSiteKey`. The Learner object reads `ANALYTICS_KEY` itself, from the same Worker's environment.
- **Errors:** domain errors set `ErrorReporter.ignore`, so `ErrorReporter.layer` reports only defects: as JSON to Workers Logs and to the Analytics Engine `Failures` dataset.
- **HTTP API:** `HttpApiBuilder.layer(TutorApi)`, plus `HttpApiScalar.layer({ path: "/api/docs" })` in dev only.
- **Resources:** `GlobalDb` (with read replication), `AnalyticsQueue`, `NotificationsQueue`, their dead-letter queues, and `AnalyticsBucket`, all declared in Alchemy (`apps/infra/alchemy.run.ts`).

## The web app (`apps/web`)

- Routing uses `effect/ui/Router` and `Route` with `BrowserRouter.layer`, not branching on `window.location.pathname`. `routes.ts` has every page: Today (`/`), Courses, Course, Skill, Session (`/sessions/:courseId`, with the old `/session/:courseId` still read), History, Reader, Settings with its tabs, Studio (`/studio` and `/studio/:courseId`), Landing (`/welcome`), and SignIn, which leaves the app for the API Worker's page.
- Every page but Today is its own lazy chunk (`Component.lazy`), so the first load carries only the shell and Today.
- The shell (`AppShell`) holds the nav, the account menu and the signed-out and offline banners. `/welcome` is drawn without it: a visitor has no pages yet, and the landing page has its own header and footer.
- **The landing page** (`pages/Landing.ts`, `landing/**`) runs entirely in the browser. Its lesson is the Meno's doubled square: the figure is an effect-diagram `Scene` drawn by `TutorDiagramView`, the answer goes through the real `StatedGuess`, `ItemMenu`, `WhyPanel` and `LevelMeter`, and the record shows the rating `rating()` gives and the first FSRS-6 interval `@tutor/scheduler` would set. Nothing is sent or saved. Below it, a tab for each way in (Claude Code, claude.ai, the terminal, the iPhone, the browser) and an architecture diagram drawn with `DiagramScene`.
- The typed client and the shared queries are in `@tutor/client`, made from `TutorApi`. `services/bookmarkedHttp.ts` gives them an `HttpClient` that carries the `x-d1-bookmark` header, as described under read replication.
- The web Worker (`forward.ts`) sends `/api/*`, `/mcp`, the OAuth and `.well-known` paths, `/authorize`, `/sign-in` and `/auth/*` to the API Worker, and everything else, `/device` included, to the built app.
- In dev only (`import.meta.env.DEV`), `@effect/ui-devtools` and `effect/ui/MessageLog` are wired in. `apps/api/src/dev.ts` wires `effect/devtools` (`DevTools.layer`) and `Logger.pretty` for local work.

## Four Cloudflare corrections

Checking the earlier design against Cloudflare's product pages changed four assumptions.

1. **D1 writes top out around a few hundred a second.** A D1 database is single-threaded, so write rate is the limit that matters. D1 therefore stays off every agent request: it sees a sign-up, a few web sign-ins, alarm-index updates (only when the next alarm moves by more than 15 minutes) and a deletion per learner. If it nears the ceiling, the tutor tables shard by a hash of `learner_id`. Agent requests don't change, since they never touch D1.
2. **Read replicas are a beta, in six regions.** `readReplication: { mode: "auto" }` is on, but nothing depends on a replica for correctness. Read-your-writes comes from the Sessions API bookmark, and without replicas the primary carries the reads, which at this volume it can.
3. **Durable Object SQLite storage is billed, since January 2026.** Storage in a learner object isn't free, and a row written costs about 1,000 times a row read, in the object and in D1 alike. Per-learner tables stay lean and prefer scans to extra indexes, and cold data such as transcript text is kept apart from the rows the projection reads, so it can move to R2 later.
4. **D1 over a second vendor.** The global directory stays on D1 rather than adding Postgres, keeping the platform to one vendor. Postgres stays possible only behind a port, as an `AnalyticsSink`.

## Five gaps closed

1. **Keyed HMAC personal tokens.** The v2 token carried an unkeyed CRC32, which anyone can compute, so the edge couldn't tell a forged token from a real one without a lookup. The keyed HMAC rejects forgeries at the edge with no I/O and no object wake. The learner object's credentials table stays the authority, so revocation is instant.
2. **Analytics leave through the outbox.** The path is learner object `outbox` → `AnalyticsQueue` → pseudonymous `AnalyticsSink`. Facts commit with the events that cause them, are sent once (`dedupe_key`), and carry only `cohortId = HMAC(ANALYTICS_KEY, learnerId)` and structured codes.
3. **Lazy per-object migrations.** `Cloudflare.SqlMigrations` and Drizzle migrate each object atomically on activation, from the same generated SQL that Vitest runs on `:memory:`. There's no hand-maintained migration list and no fleet-wide migration run.
4. **No auth state in an isolate cache.** Token validity, grants, revocation and tombstones are never cached in a Worker isolate's `effect/Cache`, so a revocation or deletion takes effect on the next request. Only public, immutable metadata is cached.
5. **`x-d1-bookmark` header, not a cookie.** The read-your-writes bookmark travels in a request and response header, and the web client sends it only on `/api/*`. A cookie would ride on every request to the origin, MCP and static assets included.

## Tooling: lint stack, devtools and checks

### What won: `@effect/tsgo` with Oxlint

The stack is `@effect/tsgo` 0.78.3 (Effect's language service built on TypeScript-Go), Oxlint 1.98.0 with `oxlint-tsgolint` 7.1.2000 for type-aware rules, and oxfmt 0.83.0. These are exactly the Oxlint and tsgolint versions that `@effect/tsgo` 0.78.3 supports. `@effect/language-service` 0.87.5 stays installed as the TypeScript 5.9 editor plugin and for its `overview` and `layerinfo` commands.

Why, from trying both on this repo on 2026-12-19:

- **It works cleanly on this repo.** `effect-tsgo tsc` runs its bundled TypeScript 7.1.2 build, and it typechecks all ten projects and `scripts/` with no TypeScript errors once `noUncheckedSideEffectImports` is pinned to `false`. TypeScript 6 changed that default, and `apps/web` imports CSS without `vite/client` types. The repo itself stays on `typescript` 5.9.3, which per-package `tsc`, the `scripts/lint.ts` compiler API and Alchemy use, so the two never conflict.
- **One fast pass for every rule.** Oxlint runs the Effect rules (`effecttsgo/*`) in the same type-aware pass as the TypeScript rules, over the whole repo in about 1.2 seconds. The `strict` preset turns every Effect diagnostic that is on by default (101 rules) into an error, and `@effect/tsgo` has 158 rules, against 79 in `@effect/language-service` 0.87.5.
- **Its patch is safe in a shared pnpm store; the fallback's isn't.** pnpm hard-links package files from one store into every checkout. Here the four lane worktrees, `main` and the store share inodes, for example `typescript/lib/_tsc.js` has six links. `effect-language-service patch` rewrites `_tsc.js` in place, which would patch TypeScript in every checkout and corrupt the store. `effect-tsgo patch --no-typescript --oxlint` renames each original to `*.original` and writes a new file. That was checked on this install: the store's inodes keep their content, and a second run is a no-op. TypeScript itself is never patched.
- **One source of truth for Effect rules.** tsgolint reads the `@effect/language-service` entry in `tsconfig.base.json`, as does every other engine. With the allowlists removed, 255 unstable and experimental API findings appear, so the entry is really read. `oxlint.config.ts` derives its `effecttsgo/*` severities and per-file overrides from that same entry, so the editor, `check:effect` and `lint` can't disagree.

Friction found, and how it's contained:

- `@effect/tsgo` targets TypeScript 7 or later. `effect-tsgo diagnostics` needs an installed TypeScript 7 and fails to find one here, so `check:effect` uses `effect-tsgo tsc --noEmit -p <project>` instead, which needs no installed TypeScript.
- `@effect/language-service` 0.87.5, the TypeScript 5.9 editor plugin, trails `@effect/tsgo`. It doesn't support the plugin's per-file `overrides` or know `globalJsonInEffect`, so editors on TypeScript 5.9 flag the tooling scripts' use of `node:fs` and `console`, and don't flag `JSON.parse` inside Effect code. The checks that gate the build are unaffected. An editor running the `effect-tsgo` language server, or the Oxc extension on the patched Oxlint, shows the same results as CI.
- `@effect/tsgo`, `oxlint` and `oxlint-tsgolint` must be upgraded together: each `@effect/tsgo` release supports specific Oxlint and tsgolint versions, and `effect-tsgo patch` checks the installed ones before patching.

### Configuration

| File | Holds |
| --- | --- |
| `code/tsconfig.base.json` | Compiler options, and the `@effect/language-service` plugin entry: the SPEC Effect rules as errors (`diagnosticSeverity`), the Effect modules opted into on purpose (`allowedUnstableApis`: `effect/ai`, `crypto`, `devtools`, `http`, `http-api`, `reactivity`, `socket`, `sql`, `Arbitrary`, `ByteSize`, `ErrorReporter`, `Effect#withErrorReporting`, `testing/TestConsole`, `Graph`, `LayerMap`, `@effect/vitest`, `@effect/ai-anthropic`, `@effect/sql-d1`, `@effect/sql-sqlite-node`, and `effect-diagram` with its `@effect-diagram/agent`, `board`, `testing` and `text`; `allowedExperimentalApis`: `effect/ui`, `@effect/ui-devtools`, `@effect/ui-native`, `effect-diagram`, `@effect-diagram/board`), and one override that lets plain Node tooling (`scripts/**`, `**/*.config.ts`, `apps/infra/alchemy.run.ts`) use `console`, `Date`, Node built-ins and `process.env`. Any other unstable or experimental API is still an error, so adopting one is a decision made in this file. |
| `code/oxlint.config.ts` | `strict` from `@effect/tsgo/oxlint-presets`, the rules and overrides derived from the tsconfig entry, `correctness` as errors, and `no-explicit-any`, `no-non-null-assertion`, `no-floating-promises`, `no-unnecessary-type-assertion`, `ban-ts-comment`, `no-var`, `prefer-const`, plus `max-lines` (250) on `src/`. It ignores `vendor/`; `.gitignore` already keeps `dist/` out. |
| `code/.oxfmtrc.json` | Width 120, no semicolons, no trailing commas, which matches the existing code and Effect's own style. It leaves `package.json` key order alone, and skips `vendor/`, the lockfile, generated migrations and the generated `skills/`. |
| `code/scripts/tsconfig.json` | Typechecks `scripts/lint.ts`, its tests and, through them, `oxlint.config.ts`, under the same strict options as the packages. |
| `code/turbo.json` | `tsconfig.base.json` is a global dependency, so editing it invalidates cached `typecheck` and `test` results. |

### Scripts (`code/package.json`)

| Script | Runs |
| --- | --- |
| `prepare` | `effect-tsgo patch --no-typescript --oxlint`: Oxlint's binding and tsgolint carry the Effect rules, and `oxlint.config.ts` gets the `effecttsgo` types. It runs on `pnpm install`. |
| `typecheck` | `turbo run typecheck` (TypeScript 5.9.3 per package), then `tsc -p scripts`. |
| `test` | `turbo run test`, then `vitest run scripts`. |
| `lint` | `lint:arch`, then `lint:oxlint`. |
| `lint:arch` | `scripts/lint.ts`: the repo's boundaries. |
| `lint:oxlint` | `effect-tsgo oxlint --type-aware`. It works whether or not `prepare` ran. |
| `check:effect` | `effect-tsgo tsc --noEmit -p` on every package, every app and `scripts/`: a TypeScript 7 typecheck plus the Effect diagnostics, as the `effect-tsgo` language server shows them. |
| `effect:overview` | `effect-language-service overview --max-symbol-depth 0 --project <tsconfig>`: a project's services, layers and errors. |
| `effect:layers` | `effect-language-service layerinfo --file <file> --name <export>`: what a layer provides and needs, and the composition order. |
| `format` / `format:check` | oxfmt: write, or check. |

### Conventions the strict preset implies

- **Service keys are deterministic** (`deterministicKeys`): `<package>/<module path without src/>/<ClassName>`, with the last segment dropped when the class name equals the file name. For example: `@tutor/core/principal/CurrentPrincipal`, `@tutor/core/LearnerStore`. Error tags aren't affected; they stay the wire `_tag`.
- **Schema classes carry a brand** (`schemaClassMissingBrand`): `Schema.TaggedError<Self, { readonly brand: unique symbol }>()(...)`.
- **`Effect.provide` belongs at entry points** (`strictEffectProvide`, `multipleEffectProvide`): compose layers, and in tests prefer `it.layer` from `@effect/vitest`.

## Integration notes

- Wave 4's seven lanes each own their files outright; after they merge, list their exhibits in `apps/gallery/src/exhibits/loaders.ts` and regenerate the manifest with `pnpm --filter @tutor/gallery manifest`.
- After the four lanes merge, run `pnpm install` (this runs `prepare`), then `pnpm format` once to adopt oxfmt across the repo. Until then `format:check` reports the lanes' files and `code/README.md`.
- `pnpm lint` and `pnpm check:effect` report findings in code the other lanes are rewriting. On 2026-12-19, before their changes, that was 479 Oxlint findings and 200 Effect diagnostics, none in `scripts/` or the tooling config. Each lane's code should bring its share to zero.
- `scripts/write-generated.ts` imports `GLOBAL_MIGRATIONS` from `packages/auth/src/schema.ts`, which Lane 3 deletes in favour of `drizzle-kit` migrations. After the merge it should write only `skills/socratic-tutor/SKILL.md`.
- The `no-hand-rolled-surface` rule follows the SPEC: `HttpApiBuilder` is called only in `packages/capability`. Where the Worker mounts `TutorApi`, either capability exports the mounting layer, or the call carries `// lint-allow no-hand-rolled-surface: <reason>`.
- `code/README.md`'s "Run the checks" section predates these scripts and should list them.
