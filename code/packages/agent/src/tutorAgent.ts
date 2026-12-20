/**
 * The hosted tutor's turn: the learner's message in, a stream of `AgentStreamEvent`s out. The model runs with the
 * tutoring skill, only the hosted tools, and a cap on tool rounds. A turn that finishes is kept in the learner's
 * thread; one that fails ends with `Failed` and is not kept, so the next turn starts from the last good one.
 */
import { Cause, Context, Effect, ErrorReporter, Layer, Option, Ref, Stream } from "effect"
import { AiError, Chat, Prompt } from "effect/ai"
import type { Dependencies } from "@tutor/capability"
import type { CourseId, LearnerId, SessionHandle } from "@tutor/domain"
import { BeatWriter } from "./beatWriter.ts"
import { AgentSettings } from "./clientMap.ts"
import type { AgentStreamEvent } from "./events.ts"
import { DecisionGrader } from "./grader.ts"
import { ByoKeys, ModelAccess, type ModelGrant } from "./modelAccess.ts"
import { systemPrompt, trimThread } from "./prompt.ts"
import { CurrentExchange } from "./recordAnswer.ts"
import { ChatThreadStore, type ThreadKey } from "./threadStore.ts"
import { AgentCapabilities, type agentContracts, AgentTools, agentTools } from "./tools.ts"

/** The most messages a thread keeps: older talk is dropped, whole exchanges at a time. */
export const MAX_THREAD_MESSAGES = 80

/** One message from the learner, on the course the page is on. */
export interface TurnRequest {
  readonly learnerId: LearnerId
  readonly courseId: CourseId
  readonly sessionId: Option.Option<SessionHandle>
  readonly message: string
}

/** What a turn's tools need from the request: who is asking, their store and their jobs. */
export type TurnServices = Exclude<Dependencies<(typeof agentContracts)[number]>, CurrentExchange>

const MODEL_UNAVAILABLE =
  "The tutor's model didn't answer. Nothing from this turn was kept. Fix: send your message again in a moment."
const TURN_FAILED =
  "The turn stopped on our side. Nothing from this turn was kept. Fix: send your message again, and reload the page if it keeps happening."

/** An expected failure, written for the learner: our own errors and the tools' declared ones. */
const isShowable = (error: unknown): error is { readonly _tag: string; readonly message: string } =>
  typeof error === "object" &&
  error !== null &&
  ErrorReporter.ignore in error &&
  "_tag" in error &&
  typeof error._tag === "string" &&
  "message" in error &&
  typeof error.message === "string"

const failed = (error: string, message: string): AgentStreamEvent => ({ _tag: "Failed", error, message })

/** How a stopped turn ends: in the learner's words, never with a model's or a key's details. */
const failedOf = <E>(cause: Cause.Cause<E>): Stream.Stream<AgentStreamEvent> => {
  if (Cause.hasInterruptsOnly(cause)) return Stream.fromEffect(Effect.interrupt)
  const error = Cause.findErrorOption(cause)
  if (Option.isSome(error) && isShowable(error.value)) return Stream.make(failed(error.value._tag, error.value.message))
  if (Option.isSome(error) && AiError.isAiError(error.value))
    return Stream.make(failed("ModelUnavailable", MODEL_UNAVAILABLE))
  return Stream.fromEffect(Effect.as(Effect.logError("A hosted turn failed", cause), failed("TurnFailed", TURN_FAILED)))
}

/** Everything a turn runs with: the granted model, the hosted tools and their grader, the beat writer. */
const turnLayer = (grant: ModelGrant, exchange: Context.Service.Shape<typeof CurrentExchange>) =>
  Layer.mergeAll(
    AgentTools.layer.pipe(Layer.provide(AgentCapabilities), Layer.provide(DecisionGrader.decisionLayer)),
    BeatWriter.layer,
    Layer.succeed(CurrentExchange, exchange)
  ).pipe(Layer.provideMerge(grant.model))

interface Totals {
  readonly reason: string
  readonly input: number
  readonly output: number
}

/** Runs the hosted tutor's turns. */
export class TutorAgent extends Context.Service<
  TutorAgent,
  { readonly turn: (request: TurnRequest) => Stream.Stream<AgentStreamEvent, never, TurnServices> }
>()("@tutor/agent/tutorAgent") {
  static readonly layer = Layer.effect(
    TutorAgent,
    Effect.gen(function* () {
      const access = yield* ModelAccess
      const keys = yield* ByoKeys
      const threads = yield* ChatThreadStore

      const open = (key: ThreadKey) =>
        Effect.flatMap(
          threads.load(key),
          Option.match({
            onNone: () => Chat.empty,
            onSome: (thread) =>
              Chat.fromJson(thread).pipe(
                Effect.catchTag("SchemaError", (error) =>
                  Effect.andThen(Effect.logWarning("A thread couldn't be read, so it starts again", error), Chat.empty)
                )
              )
          })
        )

      const run = Effect.fn("TutorAgent.turn")(function* (request: TurnRequest) {
        const settings = yield* AgentSettings
        const grant = yield* access.grant(request.learnerId, yield* keys.keyOf(request.learnerId), "turn")
        const key: ThreadKey = { learnerId: request.learnerId, courseId: request.courseId }
        const chat = yield* open(key)
        yield* Ref.update(chat.history, (thread) =>
          Prompt.setSystem(trimThread(thread, MAX_THREAD_MESSAGES), systemPrompt(request))
        )
        const said = yield* Ref.make("")
        const totals = yield* Ref.make<Totals>({ reason: "unknown", input: 0, output: 0 })

        const reply = chat
          .streamText({ prompt: request.message, toolkit: agentTools, maxSteps: settings.maxSteps })
          .pipe(
            Stream.mapEffect((part): Effect.Effect<ReadonlyArray<AgentStreamEvent>> => {
              switch (part.type) {
                case "text-delta":
                  return Effect.as(
                    Ref.update(said, (text) => text + part.delta),
                    [{ _tag: "TextDelta", text: part.delta }]
                  )
                case "tool-call":
                  return Effect.succeed(
                    part.providerExecuted ? [] : [{ _tag: "ToolCall", id: part.id, name: part.name }]
                  )
                case "tool-result":
                  return Effect.succeed([{ _tag: "ToolResult", id: part.id, name: part.name, ok: !part.isFailure }])
                case "finish":
                  return Effect.as(
                    Ref.update(totals, (sum) => ({
                      reason: part.reason,
                      input: sum.input + (part.usage.inputTokens.total ?? 0),
                      output: sum.output + (part.usage.outputTokens.total ?? 0)
                    })),
                    []
                  )
                default:
                  return Effect.succeed([])
              }
            }),
            Stream.flattenIterable
          )

        // Only a finished turn is kept, without the system prompt: each turn sets its own.
        const close = Effect.gen(function* () {
          yield* Ref.update(chat.history, (thread) =>
            Prompt.fromMessages(thread.content.filter((message) => message.role !== "system"))
          )
          yield* threads.save(key, yield* chat.exportJson)
          const sum = yield* Ref.get(totals)
          yield* grant.recordUsage(sum.input + sum.output)
          const tutor = yield* Ref.get(said)
          const beat =
            settings.beats && tutor.trim() !== ""
              ? yield* grant
                  .charge("beat")
                  .pipe(
                    Effect.andThen(BeatWriter.use((writer) => writer.write({ learner: request.message, tutor }))),
                    Effect.option
                  )
              : Option.none()
          const done: AgentStreamEvent = {
            _tag: "Done",
            finishReason: sum.reason,
            inputTokens: sum.input,
            outputTokens: sum.output
          }
          return Stream.fromIterable<AgentStreamEvent>([
            ...Option.toArray(Option.map(beat, (drawn): AgentStreamEvent => ({ _tag: "BeatReady", beat: drawn }))),
            done
          ])
        })

        return Stream.concat(reply, Stream.unwrap(close)).pipe(
          Stream.provide(turnLayer(grant, CurrentExchange.of({ courseId: request.courseId, answer: request.message }))),
          Stream.mapError(grant.refine)
        )
      })

      return TutorAgent.of({ turn: (request) => Stream.unwrap(run(request)).pipe(Stream.catchCause(failedOf)) })
    })
  )
}
