import { Array as Arr, DateTime, Effect, Layer, Option, Ref, Schema } from "effect"
import { McpProtocol, McpSchema, McpServer, McpTest, Tool } from "effect/ai"
import { Digest } from "effect/crypto"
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
  UnknownJob
} from "@tutor/domain"
import {
  ClientInteraction,
  CorpusSearch,
  CourseStore,
  CurrentPrincipal,
  DiagramStore,
  ElicitOutcome,
  GradeBook,
  Grader,
  JobRunner,
  type JobView,
  KeyVault,
  type LearnerPreferences,
  LearnerStoreLive,
  mergeAppearance,
  parseSurface,
  type Principal,
  type Question,
  SettingsStore,
  SkillMapEditor,
  StageStore,
  TranscriptStore,
  type TranscriptTurn,
  TutorRegistrations,
  WebApp
} from "../src/index.ts"
import { MemoryTx } from "./memoryStore.ts"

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
      get,
      list: Ref.get(jobs),
      start: ({ _tag, eventId }) =>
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
      cancel: (jobId) =>
        Effect.gen(function* () {
          const cancelled: JobView = { ...(yield* working(jobId)), status: "cancelled" }
          yield* Ref.update(jobs, (all) => all.map((job) => (job.jobId === jobId ? cancelled : job)))
          return cancelled
        }),
      submitInput: working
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
      get: Ref.get(stored),
      update: (patch) =>
        Ref.updateAndGet(stored, (s) => ({
          timeZone: patch.timeZone ?? s.timeZone,
          nudgesEnabled: patch.nudgesEnabled ?? s.nudgesEnabled,
          nudgeTime: patch.nudgeTime ?? s.nudgeTime,
          appearance: mergeAppearance(s.appearance, patch.appearance)
        }))
    })
  )
)

/** No skill map edits here: learner-store's editor is the real one, and its own tests cover it. */
const NoSkillMapEdits = Layer.succeed(
  SkillMapEditor,
  SkillMapEditor.of({ edit: () => Effect.die("this world doesn't edit skill maps") })
)

/**
 * The services a request brings, for one caller, all in memory: their store, diagrams and grade book over one
 * transaction, their jobs, transcripts, stage, settings and keys.
 */
export const requestServices = (caller: Principal) =>
  Layer.mergeAll(LearnerStoreLive, DiagramStore.inMemory, GradeBook.layer).pipe(
    Layer.provide(MemoryTx(caller)),
    Layer.merge(
      Layer.mergeAll(
        Layer.succeed(CurrentPrincipal, caller),
        MemoryJobs,
        MemoryTranscripts,
        StageStore.inMemory([]),
        MemorySettings,
        NoSkillMapEdits,
        KeyVault.inMemory
      )
    )
  )

export const Site = Layer.succeed(WebApp, { url: (path) => `https://tutor.test${path}` })

/** One shared catalogue, with its search and digests. */
export const CatalogueMemory = CourseStore.inMemory.pipe(
  Layer.provideMerge(CorpusSearch.inMemory),
  Layer.provideMerge(Digest.layerWebCrypto)
)
export const AppServices = Layer.mergeAll(Grader.reported, Site, CatalogueMemory)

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
}
type RequestServices = Layer.Success<ReturnType<typeof requestServices>> | ClientInteraction

/** An MCP client on the real registrations, as one caller with one client's capabilities. */
export const connect = ({ caller, capabilities = {} }: Connection) =>
  Effect.gen(function* () {
    const services = yield* Layer.build(requestServices(caller))
    const PerRequest = McpServer.middleware<{ provides: RequestServices }>()((effect, { requestContext }) =>
      effect.pipe(Effect.provideService(ClientInteraction, overMcp(requestContext)), Effect.provideContext(services))
    )
    const client = yield* McpTest.makeClient(
      TutorRegistrations.pipe(Layer.provide(PerRequest.layer), Layer.provide(AppServices)),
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
