import { Array as Arr, Context, DateTime, Effect, Layer, Option, Ref, Schema } from "effect"
import { McpProtocol, McpSchema, McpServer, McpTest, Tool } from "effect/ai"
import { Digest } from "effect/crypto"
import { HttpClientRequest, HttpRouter, HttpServer, HttpServerRequest } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import type { Scope } from "@tutor/capability"
import {
  CourseId,
  ElicitationUnsupported,
  EventId,
  InvalidJobState,
  JobId,
  LearnerId,
  SkillId,
  TokenId,
  UnknownCourse,
  UnknownJob
} from "@tutor/domain"
import {
  Account,
  attestAge,
  type Caller,
  Callers,
  checkBeat,
  ClientInteraction,
  ConnectedAgents,
  CorpusSearch,
  CourseStore,
  CurrentPrincipal,
  CurrentReader,
  CurrentVisitor,
  describeText,
  draftCourse,
  DeviceCodes,
  ElicitOutcome,
  getPlan,
  getUsage,
  Grader,
  HttpCapabilities,
  JobRunner,
  type JobView,
  KeyVault,
  type LearnerPreferences,
  LearnerStore,
  LearnerStoreLive,
  patchPreferences,
  openBillingPortal,
  parseSurface,
  PersonalTokens,
  type Principal,
  proposeMapChanges,
  type Question,
  RecentSignIn,
  SettingsStore,
  SignedOut,
  SkillMapEditor,
  startCheckout,
  StepUpRequired,
  takeTurn,
  TranscriptStore,
  type TranscriptTurn,
  TutorApi,
  TutorApiHandlers,
  TutorRegistrations,
  WebApp
} from "../src/index.ts"
import { MemoryDiagrams } from "./memoryDiagrams.ts"
import { MemoryStage } from "./memoryStage.ts"
import { MemoryGrades, MemoryTx } from "./memoryStore.ts"

export const uuid = (n: number) => EventId.make(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`)
export const course = CourseId.make("logic")
export const [tables, proofs] = [SkillId.make("tables"), SkillId.make("proofs")]
export const newCourse = {
  eventId: uuid(1),
  courseId: "logic",
  title: "Logic",
  skills: [
    { id: "proofs", name: "Proofs", prerequisites: ["tables"] },
    { id: "tables", name: "Truth tables", prerequisites: [] }
  ]
}

export const principal = (scopes: ReadonlyArray<Scope>, over: Partial<Principal> = {}): Principal => ({
  learnerId: LearnerId.make("ln_1"),
  tokenId: TokenId.make("tok_1"),
  client: "personal",
  agent: "claude_code",
  scopes,
  jurisdiction: "g",
  ...over
})

/** Jobs that start working and stay so until cancelled. */
const MemoryJobs = Layer.effect(
  JobRunner,
  Effect.gen(function* () {
    const jobs = yield* Ref.make<ReadonlyArray<JobView>>([])
    const get = (jobId: JobId) =>
      Ref.get(jobs).pipe(
        Effect.map(Arr.findFirst((job: JobView) => job.jobId === jobId)),
        Effect.flatMap(Option.match({ onNone: () => Effect.fail(new UnknownJob({ jobId })), onSome: Effect.succeed }))
      )
    const working = (jobId: JobId) =>
      Effect.filterOrFail(
        get(jobId),
        (job) => job.status === "working",
        (job) => new InvalidJobState({ jobId, status: job.status })
      )
    return {
      getJob: ({ jobId }) => get(jobId),
      listJobs: Ref.get(jobs),
      startJob: ({ _tag, eventId }) =>
        Effect.gen(function* () {
          const now = yield* DateTime.now
          const job: JobView = {
            jobId: JobId.make(`job_${eventId}`),
            kind: _tag,
            status: "working",
            statusMessage: null,
            progress: null,
            ttlMs: null,
            result: null,
            error: null,
            createdAt: now,
            updatedAt: now
          }
          yield* Ref.update(jobs, (all) => [job, ...all])
          return job
        }),
      cancelJob: ({ jobId }) =>
        Effect.gen(function* () {
          const cancelled: JobView = { ...(yield* working(jobId)), status: "cancelled" }
          yield* Ref.update(jobs, (all) => all.map((job) => (job.jobId === jobId ? cancelled : job)))
          return cancelled
        }),
      submitJobInput: ({ jobId }) => working(jobId)
    }
  })
)

const MemoryTranscripts = Layer.effect(
  TranscriptStore,
  Effect.gen(function* () {
    const turns = yield* Ref.make<ReadonlyArray<TranscriptTurn>>([])
    const key = (turn: TranscriptTurn) => `${turn.externalSessionId}\n${turn.turnId}`
    return {
      appendTurns: (sent) =>
        Ref.modify(turns, (stored) => {
          const seen = new Set(stored.map(key))
          const added = sent.filter((turn) => !seen.has(key(turn)))
          return [added.length, [...stored, ...added]]
        }),
      listTurns: (id) => Effect.map(Ref.get(turns), (all) => all.filter((turn) => turn.externalSessionId === id))
    }
  })
)

export const startingPreferences: LearnerPreferences = {
  name: null,
  timeZone: "UTC",
  nudgesEnabled: false,
  nudgeTime: "08:30",
  appearance: { theme: "system", motion: "device", pace: null }
}

/** Settings in a Ref. */
const MemorySettings = Layer.effect(
  SettingsStore,
  Effect.map(Ref.make(startingPreferences), (stored) =>
    SettingsStore.of({
      preferences: Ref.get(stored),
      updatePreferences: (patch) => Ref.updateAndGet(stored, (s) => patchPreferences(s, patch))
    })
  )
)

/** No skill map edits here: learner-store's editor is the real one, and its own tests cover it. */
const NoSkillMapEdits = Layer.succeed(
  SkillMapEditor,
  SkillMapEditor.of({ editSkillMap: () => Effect.die("this world doesn't edit skill maps") })
)

/**
 * The services a request brings, for one caller, all in memory: their store, diagrams and grade book over one
 * transaction, their jobs, transcripts, stage and settings. Nothing here asks for their model key.
 */
export const requestServices = (caller: Principal) =>
  Layer.effect(
    CurrentReader,
    LearnerStore.useSync((courses) => ({ reader: { learnerId: caller.learnerId, courses } }))
  ).pipe(
    Layer.provideMerge(Layer.mergeAll(LearnerStoreLive, MemoryDiagrams, MemoryGrades)),
    Layer.provide(MemoryTx(caller)),
    Layer.merge(
      Layer.mergeAll(
        Layer.succeed(CurrentPrincipal, caller),
        MemoryJobs,
        MemoryTranscripts,
        MemoryStage([]),
        MemorySettings,
        NoSkillMapEdits,
        Layer.mock(KeyVault, {})
      )
    )
  )

/** An account with nothing connected to it, which signed in too long ago for its most serious changes. */
const QuietAccount = Layer.mergeAll(
  Layer.succeed(Account, {
    status: Effect.succeedSome({ status: "active", deleteAfter: null } as const),
    scheduleDeletion: Effect.succeedNone,
    undoDeletion: Effect.succeedNone
  }),
  Layer.succeed(ConnectedAgents, {
    agents: Effect.succeed({ agents: [], address: "https://tutor.test/mcp" }),
    grants: Effect.succeed([]),
    revoke: () => Effect.succeed(false)
  }),
  Layer.succeed(DeviceCodes, { find: () => Effect.succeedNone, approve: () => Effect.succeed(false) }),
  Layer.succeed(PersonalTokens, {
    list: Effect.succeed([]),
    mint: () => Effect.die("no token was to be made here"),
    revoke: () => Effect.succeed(false),
    revokeCurrent: Effect.void
  }),
  Layer.succeed(RecentSignIn, {
    require: (reason) => Effect.fail(new StepUpRequired({ reason, maxAgeSeconds: 600 }))
  }),
  Layer.succeed(CurrentVisitor, { email: Effect.succeedSome("ada@tutor.test") })
)

/** Every request's caller over HTTP: this one, by the sign-in cookie, and no bearer token. */
const callersOf = (caller: Principal) => {
  const signedIn: Layer.Layer<Caller> = Layer.mergeAll(
    requestServices(caller),
    QuietAccount,
    ClientInteraction.firstParty
  )
  return Effect.map(Layer.build(signedIn), (context) =>
    Callers.of({
      bearer: Option.none(),
      fromBearer: () => Effect.fail(new SignedOut({})),
      fromCookie: Effect.succeed(context),
      visitor: nobody
    })
  )
}
const nobody = Context.make(CurrentReader, { reader: null }).pipe(
  Context.add(CurrentVisitor, { email: Effect.succeedNone })
)

export const Site = Layer.succeed(WebApp, { url: (path) => `https://tutor.test${path}` })

/** A shared catalogue with nothing in it. packages/course connects with the real one, and tests its tools there. */
const NoCatalogue = Layer.mergeAll(
  Layer.mock(CourseStore, { getSharedCourse: ({ courseId }) => Effect.fail(new UnknownCourse({ courseId })) }),
  Layer.mock(CorpusSearch, {}),
  Digest.layerWebCrypto
)
export const AppServices = Layer.mergeAll(Grader.reported, Site, NoCatalogue)

const notServed = () => Effect.die("only apps/api serves this")
/** What a server has to bring of its own. */
const ServerOnly = Layer.mergeAll(
  attestAge.layer(notServed),
  checkBeat.layer(notServed),
  getPlan.layer(notServed),
  getUsage.layer(notServed),
  openBillingPortal.layer(notServed),
  startCheckout.layer(notServed),
  takeTurn.layer(notServed),
  draftCourse.layer(notServed),
  proposeMapChanges.layer(notServed),
  describeText.layer(notServed)
)

/** The real handlers behind the real router, as one signed-in caller. */
export const serverFor = (caller: Principal) => {
  const PerRequest = HttpRouter.middleware<{ provides: Callers }>()(
    Effect.map(callersOf(caller), (callers) => (answer) => Effect.provideService(answer, Callers, callers))
  )
  return TutorApiHandlers.pipe(
    Layer.provide(Layer.mergeAll(HttpCapabilities, ServerOnly)),
    Layer.provide(AppServices),
    Layer.provideMerge(PerRequest.layer),
    Layer.provideMerge(HttpServer.layerServices)
  )
}

/** One raw request, for what the typed client can't send. */
export const send = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) =>
  Effect.gen(function* () {
    const app = yield* HttpRouter.toHttpEffect(HttpApiBuilder.layer(TutorApi))
    const request = HttpClientRequest.make(method)(`http://localhost${path}`)
    const sent = body === undefined ? request : yield* HttpClientRequest.bodyJson(request, body)
    const response = yield* app.pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(sent))
    )
    const text = response.body._tag === "Uint8Array" ? new TextDecoder().decode(response.body.body) : "null"
    return { status: response.status, body: JSON.parse(text) }
  }).pipe(Effect.scoped)

const decodeElicited = Schema.decodeUnknownEffect(McpSchema.ElicitResult)

/** ClientInteraction over stateless MCP, with the state left unsigned: the API's own layer signs it. */
const overMcp = (request: McpSchema.McpRequestContext["Service"]): ClientInteraction["Service"] => {
  const { elicitation } = parseSurface(request)
  const ask = <A>(
    { key, state = "" }: Question,
    mode: "form" | "url",
    params: Readonly<Record<string, unknown>>,
    accepted: (content: unknown) => Effect.Effect<A>
  ) =>
    Effect.gen(function* () {
      if (!elicitation[mode]) return yield* new ElicitationUnsupported({ mode })
      const requestState = JSON.stringify([key, state])
      const answer = request.inputResponses?.[key]
      if (answer === undefined || request.requestState !== requestState) {
        return yield* Effect.fail(
          new McpSchema.InputRequired({
            inputRequests: { [key]: { method: "elicitation/create", params: { mode, ...params } } },
            requestState
          })
        )
      }
      const result = yield* Effect.orDie(decodeElicited(answer))
      if (result.action === "accept") return ElicitOutcome.Accepted({ value: yield* accepted(result.content) })
      return result.action === "decline" ? ElicitOutcome.Declined() : ElicitOutcome.Cancelled()
    })
  return {
    askForm: (question) =>
      ask(
        question,
        "form",
        { message: question.message, requestedSchema: Tool.getJsonSchemaFromSchema(question.schema) },
        (content) => Effect.orDie(Schema.decodeUnknownEffect(question.schema)(content))
      ),
    askUrl: (question) =>
      ask(
        question,
        "url",
        { message: question.message, elicitationId: question.key, url: question.url },
        () => Effect.void
      )
  }
}

export interface Connection {
  readonly caller: Principal
  readonly capabilities?: ConstructorParameters<typeof McpSchema.ClientCapabilities>[0]
  /** In place of the empty one. */
  readonly catalogue?: typeof NoCatalogue
}
type RequestServices = Layer.Success<ReturnType<typeof requestServices>> | ClientInteraction

/** An MCP client on the real registrations, as one caller with one client's capabilities. */
export const connect = ({ caller, capabilities = {}, catalogue = NoCatalogue }: Connection) =>
  Effect.gen(function* () {
    const services = yield* Layer.build(requestServices(caller))
    const PerRequest = McpServer.middleware<{ provides: RequestServices }>()((effect, { requestContext }) =>
      effect.pipe(Effect.provideService(ClientInteraction, overMcp(requestContext)), Effect.provideContext(services))
    )
    const client = yield* McpTest.makeClient(
      TutorRegistrations.pipe(Layer.provide(PerRequest.layer), Layer.provide([AppServices, catalogue])),
      {
        protocols: [McpProtocol.v2026_07_28],
        clientInfo: { name: "test-client", version: "1.2.3" },
        clientCapabilities: new McpSchema.ClientCapabilities(capabilities)
      }
    )
    const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args })
    return { client, call, services }
  })

export const everything = principal(["tutor:manage"])
export const bothModes = { elicitation: { form: {}, url: {} } }
