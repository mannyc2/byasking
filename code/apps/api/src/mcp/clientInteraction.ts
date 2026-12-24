import { Clock, Duration, Effect, Option, Result, Schema } from "effect"
import { McpSchema, McpServer } from "effect/ai"
import { SecureRandom } from "effect/crypto"
import * as Base64Url from "effect/encoding/Base64Url"
import { ClientInteraction, CurrentPrincipal, ElicitOutcome, parseSurface, type Question } from "@tutor/core"
import { ElicitationUnsupported, LearnerId } from "@tutor/domain"
import { makeSigner } from "../auth/signer.ts"
import { WorkerConfig } from "../config.ts"

/** How long a learner has to answer before the question is asked again. */
const ANSWER_WITHIN = Duration.minutes(15)

/**
 * What the client hands back with the learner's answer. The server keeps nothing between the two rounds, so this says
 * who was asked what, until when, and about which thing.
 */
const RequestState = Schema.fromJsonString(
  Schema.Struct({
    key: Schema.String,
    learnerId: LearnerId,
    exp: Schema.Finite,
    state: Schema.NullOr(Schema.String)
  })
)
const encodeState = Schema.encodeSync(RequestState)
const decodeState = Schema.decodeUnknownOption(RequestState)
const decodeResult = Schema.decodeUnknownOption(McpSchema.ElicitResult)

/** `requestedSchema` for a form: the fields' JSON Schema, inline, as MCP requires. */
const formSchema = (schema: Schema.Constraint) => Schema.toJsonSchemaDocument(schema).schema

/**
 * Asks the learner through the MCP client, on the stateless protocol. Round 1 fails with InputRequired, carrying a
 * signed state; the client shows the question and calls the tool again with the answer and that state. Round 2 accepts
 * the answer only if the state is ours, unexpired, for this learner and for this very question. Anything else asks
 * afresh, so a forged or stale answer is never taken for a yes.
 */
const makeInteraction = Effect.gen(function* () {
  const random = yield* SecureRandom.SecureRandom
  const { consentSecret } = yield* WorkerConfig
  const signer = yield* makeSigner({ secret: consentSecret, purpose: "elicitation\n" })

  const forCall = Effect.gen(function* () {
    const { learnerId } = yield* CurrentPrincipal
    const request = yield* McpSchema.McpRequestContext
    const { elicitation } = parseSurface(request)

    const sign = Effect.fnUntraced(function* (question: Question) {
      const now = yield* Clock.currentTimeMillis
      const payload = Base64Url.encode(
        encodeState({
          key: question.key,
          learnerId,
          exp: now + Duration.toMillis(ANSWER_WITHIN),
          state: question.state ?? null
        })
      )
      return `${payload}.${yield* signer.sign(payload)}`
    })

    /** True only for a state this server signed for this learner, this question and the same subject, still in time. */
    const isAnswerTo = Effect.fnUntraced(function* (question: Question, requestState: string) {
      const parts = requestState.split(".")
      if (parts.length !== 2) return false
      const [payload = "", tag = ""] = parts
      const text = Base64Url.decodeString(payload)
      if (Result.isFailure(text) || !(yield* signer.verify(payload, tag))) return false
      const now = yield* Clock.currentTimeMillis
      return Option.exists(
        decodeState(text.success),
        (asked) =>
          asked.key === question.key &&
          asked.learnerId === learnerId &&
          asked.exp > now &&
          asked.state === (question.state ?? null)
      )
    })

    const ask = Effect.fn("ClientInteraction.ask")(function* <A>(
      question: Question,
      params: Readonly<Record<string, unknown>>,
      accept: (content: unknown) => Option.Option<A>
    ) {
      const response = request.inputResponses?.[question.key]
      if (
        response !== undefined &&
        request.requestState !== undefined &&
        (yield* isAnswerTo(question, request.requestState))
      ) {
        const result = decodeResult(response)
        if (Option.isSome(result)) {
          if (result.value.action === "cancel") return ElicitOutcome.Cancelled<A>()
          if (result.value.action === "decline") return ElicitOutcome.Declined<A>()
          const value = accept("content" in result.value ? result.value.content : {})
          if (Option.isSome(value)) return ElicitOutcome.Accepted<A>({ value: value.value })
        }
      }
      return yield* Effect.fail(
        new McpSchema.InputRequired({
          inputRequests: {
            [question.key]: { method: "elicitation/create", params: { message: question.message, ...params } }
          },
          requestState: yield* sign(question)
        })
      )
    })

    return ClientInteraction.of({
      askForm: ({ schema, ...question }) =>
        elicitation.form
          ? ask(question, { mode: "form", requestedSchema: formSchema(schema) }, Schema.decodeUnknownOption(schema))
          : Effect.fail(new ElicitationUnsupported({ mode: "form" })),
      askUrl: ({ url, ...question }) =>
        elicitation.url
          ? Effect.flatMap(random.uuidV4(), (elicitationId) =>
              ask(question, { mode: "url", url, elicitationId }, () => Option.some<void>(undefined))
            )
          : Effect.fail(new ElicitationUnsupported({ mode: "url" }))
    })
  })
  return { forCall }
})

/** Gives every tool call a ClientInteraction bound to its caller. */
export const InteractionMiddleware = McpServer.middleware<{ provides: ClientInteraction }>()(
  Effect.gen(function* () {
    const { forCall } = yield* makeInteraction
    return (effect) => Effect.provideServiceEffect(effect, ClientInteraction, forCall)
  })
)
