// INTEGRATION: replace with @tutor/core / @tutor/auth / @tutor/learner-store exports after merging lanes 2 & 3
/**
 * The v3 ports and wire schemas this app needs before the packages export them. Everything in the app imports them
 * from here, so after the merge this file becomes a re-export or goes away.
 */
import { Context, Data, Effect, ErrorReporter, Layer, Option, Schema } from "effect"
import { McpServer } from "effect/ai"
import { SqlClient } from "effect/sql"
import * as D1Client from "@effect/sql-d1/D1Client"
import { TokenStore } from "@tutor/auth"
import { type InputRequired, McpRequestContext } from "effect/ai/McpSchema"
import { CheckKind, Confidence, CourseId, HintCount, LearnerId, Level, MisconceptionCode, Outcome, SkillId } from "@tutor/domain"
import type { Principal } from "@tutor/core"
import { LearnerContacts } from "./services.ts"

export * from "./v3Bridge.api.ts"
export * from "./v3Bridge.tokens.ts"

/** Where a learner's data lives: global, or kept in the EU. */
export const Jurisdiction = Schema.Literals(["g", "e"])
export type Jurisdiction = typeof Jurisdiction.Type

/**
 * The v3 principal carries a jurisdiction and no time zone: the learner's object owns that setting. Core's schema on
 * this branch still wants a time zone, so it gets UTC, the only value any account has ever had.
 */
export const makePrincipal = (
  fields: Omit<Principal, "timeZone"> & { readonly jurisdiction: Jurisdiction }
): Principal => {
  const { jurisdiction: _, ...principal } = fields
  return { ...principal, timeZone: "UTC" }
}

// What the connected client can do.

export const SurfaceCapabilities = Schema.Struct({
  protocolVersion: Schema.String,
  transport: Schema.Literals(["mcp-http", "http-api"]),
  clientName: Schema.String,
  clientVersion: Schema.String,
  elicitation: Schema.Struct({ form: Schema.Boolean, url: Schema.Boolean }),
  mcpApps: Schema.Struct({
    supported: Schema.Boolean,
    displayModes: Schema.Array(Schema.String),
    appTools: Schema.Boolean
  }),
  tasks: Schema.Boolean,
  events: Schema.Boolean,
  skills: Schema.Boolean,
  files: Schema.Boolean
})
export type SurfaceCapabilities = typeof SurfaceCapabilities.Type

export class CurrentSurface extends Context.Service<CurrentSurface, SurfaceCapabilities>()("tutor/core/CurrentSurface") {}

export const parseSurface = (request: McpRequestContext["Service"]): SurfaceCapabilities => {
  const { elicitation, extensions = {} } = request.clientCapabilities
  const supports = (name: string) => `io.modelcontextprotocol/${name}` in extensions
  return {
    protocolVersion: request.protocolVersion,
    transport: "mcp-http",
    clientName: request.clientInfo?.name ?? "unknown",
    clientVersion: request.clientInfo?.version ?? "unknown",
    elicitation: {
      // A bare `elicitation: {}` means forms, the only mode there was before 2026-07-28.
      form: elicitation !== undefined && (elicitation.form !== undefined || elicitation.url === undefined),
      url: elicitation?.url !== undefined
    },
    mcpApps: { supported: supports("ui"), displayModes: [], appTools: false },
    tasks: supports("tasks"),
    events: supports("events"),
    skills: supports("skills"),
    files: supports("files")
  }
}

export const SurfaceMiddleware = McpServer.middleware<{ provides: CurrentSurface }>()((effect) =>
  Effect.flatMap(McpRequestContext, (request) => Effect.provideService(effect, CurrentSurface, parseSurface(request)))
)

// Asking the learner something in the middle of a tool call.

export type ElicitOutcome<A> = Data.TaggedEnum<{
  Accepted: { readonly value: A }
  Declined: {}
  Cancelled: {}
}>
interface ElicitOutcomeDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: ElicitOutcome<this["A"]>
}
export const ElicitOutcome = Data.taggedEnum<ElicitOutcomeDefinition>()

export class ElicitationUnsupported extends Schema.TaggedError<ElicitationUnsupported>()("ElicitationUnsupported", {
  mode: Schema.Literals(["form", "url"])
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `This client can't show the learner a ${this.mode === "url" ? "link" : "form"}. It declared no ${this.mode} ` +
      `elicitation. Fix: ask the learner to do this on the Settings page.`
  }
}

export interface Question {
  /** Names the question. One tool call can ask one question. */
  readonly key: string
  readonly message: string
  /** What the answer applies to, such as the course to delete. An answer given for another state doesn't count. */
  readonly state?: string | undefined
}

export class ClientInteraction extends Context.Service<ClientInteraction, {
  readonly askForm: <A, E extends Record<string, unknown>>(
    question: Question & { readonly schema: Schema.Codec<A, E> }
  ) => Effect.Effect<ElicitOutcome<A>, InputRequired | ElicitationUnsupported>
  readonly askUrl: (
    question: Question & { readonly url: string }
  ) => Effect.Effect<ElicitOutcome<void>, InputRequired | ElicitationUnsupported>
}>()("tutor/core/ClientInteraction") {}

// Accounts and personal tokens.

export interface LearnerDirectoryRow {
  readonly learnerId: LearnerId
  readonly jurisdiction: Jurisdiction
}

export class AccountDirectory extends Context.Service<AccountDirectory, {
  readonly ensureLearner: (user: { readonly id: string; readonly email: string }) => Effect.Effect<LearnerDirectoryRow>
  readonly findByUserId: (userId: string) => Effect.Effect<Option.Option<LearnerDirectoryRow>>
}>()("tutor/auth/AccountDirectory") {}

/**
 * The directory over one request's D1 session. Accounts on this branch have one id for the user and the learner, and
 * every one of them is global.
 */
export const accountDirectoryOver = (db: D1Database) =>
  Layer.effect(
    AccountDirectory,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const store = yield* TokenStore
      const row = (id: string): LearnerDirectoryRow => ({ learnerId: LearnerId.make(id), jurisdiction: "g" })
      return {
        ensureLearner: Effect.fn("AccountDirectory.ensureLearner")((user) =>
          store.ensureAccount(user).pipe(Effect.orDie, Effect.as(row(user.id)))
        ),
        findByUserId: Effect.fn("AccountDirectory.findByUserId")((userId) =>
          sql<{ readonly id: string }>`SELECT id FROM accounts WHERE id = ${userId}`.pipe(
            Effect.orDie,
            Effect.map((rows) => Option.map(Option.fromNullishOr(rows[0]), ({ id }) => row(id)))
          )
        )
      }
    })
  ).pipe(Layer.provide(Layer.provideMerge(TokenStore.layer, Layer.orDie(D1Client.layer({ db })))))

/** A learner's email address, from the same table. */
export const learnerContactsOver = (db: D1Database) =>
  Layer.effect(
    LearnerContacts,
    Effect.map(SqlClient.SqlClient, (sql) => ({
      emailOf: Effect.fn("LearnerContacts.emailOf")((learnerId) =>
        sql<{ readonly email: string }>`SELECT email FROM accounts WHERE id = ${learnerId}`.pipe(
          Effect.orDie,
          Effect.map((rows) => Option.map(Option.fromNullishOr(rows[0]), ({ email }) => email))
        )
      )
    }))
  ).pipe(Layer.provide(Layer.orDie(D1Client.layer({ db }))))

/** The learner's object has the last word on a personal token: it holds the hash, the scopes and any revocation. */
export class LearnerCredentials extends Context.Service<LearnerCredentials, {
  readonly authenticate: (
    token: { readonly learnerId: LearnerId; readonly hash: string }
  ) => Effect.Effect<Option.Option<Pick<Principal, "tokenId" | "agent" | "scopes">>>
}>()("tutor/learner-store/LearnerCredentials") {
  /** Until lane 3's object has a credentials table nothing can vouch for a token, so every one is refused. */
  static readonly layerRefuseAll = Layer.succeed(this, { authenticate: () => Effect.succeedNone })
}

// Facts and reminders that leave the learner's object through its outbox.

const factFields = {
  /** HMAC of the learner id: it groups one learner's facts and names nobody. */
  cohortId: Schema.String,
  eventId: Schema.String,
  occurredAt: Schema.DateTimeUtcFromString,
  courseId: CourseId
}

export const AnalyticsFact = Schema.TaggedUnion({
  CheckRecorded: {
    ...factFields,
    skillId: SkillId,
    kind: CheckKind,
    outcome: Outcome,
    prompted: Schema.Boolean,
    hintCount: HintCount,
    confidence: Schema.NullOr(Confidence),
    targetLevel: Level,
    misconceptions: Schema.Array(MisconceptionCode)
  },
  LevelChanged: {
    ...factFields,
    skillId: SkillId,
    from: Level,
    to: Level,
    reason: Schema.Literals(["placement", "requested", "learner"])
  },
  SessionStarted: factFields,
  SessionEnded: factFields
})
export type AnalyticsFact = typeof AnalyticsFact.Type

export class AnalyticsSinkError extends Schema.TaggedError<AnalyticsSinkError>()("AnalyticsSinkError", {
  cause: Schema.Defect()
}) {}

export class AnalyticsSink extends Context.Service<AnalyticsSink, {
  readonly writeFacts: (facts: ReadonlyArray<AnalyticsFact>) => Effect.Effect<void, AnalyticsSinkError>
}>()("tutor/core/AnalyticsSink") {}

export const ReviewDue = Schema.TaggedStruct("ReviewDue", {
  /** The outbox row's key. A redelivered job has the same one. */
  dedupeKey: Schema.String,
  learnerId: LearnerId,
  dueAt: Schema.DateTimeUtcFromString,
  dueCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
})
export type ReviewDue = typeof ReviewDue.Type

export const NotificationEndpoint = Schema.Struct({
  url: Schema.String.check(Schema.isPattern(/^https:\/\//)),
  secret: Schema.RedactedFromValue(Schema.String)
})
export type NotificationEndpoint = typeof NotificationEndpoint.Type

export class NotificationFailed extends Schema.TaggedError<NotificationFailed>()("NotificationFailed", {
  channel: Schema.Literals(["webhook", "email"]),
  cause: Schema.Defect()
}) {}

export class NotificationRouter extends Context.Service<NotificationRouter, {
  readonly dispatchDue: (due: ReviewDue) => Effect.Effect<void, NotificationFailed>
  readonly registerEndpoint: (learnerId: LearnerId, endpoint: NotificationEndpoint) => Effect.Effect<void>
  readonly disableEndpoint: (learnerId: LearnerId) => Effect.Effect<void>
}>()("tutor/core/NotificationRouter") {}
