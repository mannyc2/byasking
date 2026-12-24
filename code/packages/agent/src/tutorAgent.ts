/**
 * The hosted tutor's turn: the learner's message in, a stream of `AgentStreamEvent`s out. The model runs with the
 * tutoring skill, only the hosted tools, and a cap on tool rounds. Every model call is counted as it ends, and the budget
 * is asked again before each further round. A turn that finishes is kept in the learner's thread; one that fails ends
 * with `Failed` and is not kept, so the next turn starts from the last good one.
 */
import { Context, Effect, Layer, Option, Ref, Stream } from "effect"
import { Chat, Prompt } from "effect/ai"
import type { CurrentPrincipal } from "@tutor/core"
import type { CourseId, DiagramId, LearnerId, SessionHandle } from "@tutor/domain"
import { BeatWriter } from "./beatWriter.ts"
import { AgentSettings } from "./clientMap.ts"
import type { BudgetExhausted, NotEntitled } from "./errors.ts"
import type { AgentStreamEvent } from "@tutor/core/hosted/events"
import { ByoKeys, ModelAccess } from "./modelAccess.ts"
import { systemPrompt, trimThread } from "./prompt.ts"
import { CurrentExchange } from "./recordAnswer.ts"
import { oncePerLevel, turnSpend } from "./spend.ts"
import { ChatThreadStore, type ThreadKey } from "./threadStore.ts"
import { failedOf } from "./turnFailure.ts"
import { tokensOf, UsageMeter } from "./usage.ts"
import { stageWorkbench, talkWorkbench, type TurnPart, type TurnServices, type Workbench } from "./workbench.ts"

export type { TurnServices } from "./workbench.ts"

/** The most messages a thread keeps: older talk is dropped, whole exchanges at a time. */
export const MAX_THREAD_MESSAGES = 80

/** One message from the learner, on the course the page is on. */
export interface TurnRequest {
  readonly learnerId: LearnerId
  readonly courseId: CourseId
  readonly sessionId: Option.Option<SessionHandle>
  readonly message: string
}

interface Totals {
  readonly reason: string
  readonly rounds: number
  readonly input: number
  readonly output: number
  /** The tutor put something on the stage itself, so nothing is drawn for it. */
  readonly drew: boolean
}

const DRAWS: ReadonlySet<string> = new Set(["show_beat", "update_stage", "show_diagram", "patch_diagram"])

/** The diagram a tool call showed or changed. */
const diagramIn = (part: TurnPart): Option.Option<DiagramId> =>
  part.type === "tool-result" &&
  (part.name === "show_diagram" || part.name === "patch_diagram") &&
  !part.isFailure &&
  "diagramId" in part.result
    ? Option.some(part.result.diagramId)
    : Option.none()

type Events = ReadonlyArray<AgentStreamEvent>

const agentWith = (bench: Workbench) =>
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
      const spend = yield* turnSpend(grant)
      const key: ThreadKey = { learnerId: request.learnerId, courseId: request.courseId }
      const chat = yield* open(key)
      yield* Ref.update(chat.history, (thread) =>
        Prompt.setSystem(trimThread(thread, MAX_THREAD_MESSAGES), systemPrompt(request, bench))
      )
      const said = yield* Ref.make("")
      const totals = yield* Ref.make<Totals>({ reason: "unknown", rounds: 0, input: 0, output: 0, drew: false })

      // A round's `finish` comes after all its tools have answered, so nothing is running when the budget stops a turn.
      const roundOver = Effect.fnUntraced(function* (part: Extract<TurnPart, { readonly type: "finish" }>) {
        const tokens = tokensOf(part.usage)
        yield* Effect.uninterruptible(spend.meter.record("chat", tokens))
        const { rounds } = yield* Ref.updateAndGet(totals, (sum) => ({
          ...sum,
          reason: part.reason,
          rounds: sum.rounds + 1,
          input: sum.input + tokens.input,
          output: sum.output + tokens.output
        }))
        if (part.reason === "tool-calls" && rounds < settings.maxSteps) yield* grant.charge("turn")
        return yield* spend.notice
      })

      const toolAnswered = Effect.fnUntraced(function* (part: Extract<TurnPart, { readonly type: "tool-result" }>) {
        const result: AgentStreamEvent = { _tag: "ToolResult", id: part.id, name: part.name, ok: !part.isFailure }
        if (part.isFailure || part.preliminary) return [result]
        if (DRAWS.has(part.name)) yield* Ref.update(totals, (sum) => ({ ...sum, drew: true }))
        const shown = yield* Option.match(diagramIn(part), { onNone: () => Effect.succeedNone, onSome: bench.diagram })
        if (Option.isNone(shown)) return [result]
        const { body, diagramId, revision } = shown.value
        return [result, { _tag: "DiagramReady", diagramId, revision, diagram: body } satisfies AgentStreamEvent]
      })

      const reply = bench.rounds(chat, { prompt: request.message, maxSteps: settings.maxSteps }).pipe(
        Stream.mapEffect((part): Effect.Effect<Events, NotEntitled | BudgetExhausted, CurrentPrincipal> => {
          switch (part.type) {
            case "text-delta":
              return Effect.as(
                Ref.update(said, (text) => text + part.delta),
                [{ _tag: "TextDelta", text: part.delta }]
              )
            case "tool-call":
              return Effect.succeed(part.providerExecuted ? [] : [{ _tag: "ToolCall", id: part.id, name: part.name }])
            case "tool-result":
              return toolAnswered(part)
            case "finish":
              return roundOver(part)
            default:
              return Effect.succeed([])
          }
        }),
        Stream.flattenIterable
      )

      /** A drawing for the reply, unless the tutor drew one itself or the budget has run out. */
      const drawn = Effect.gen(function* () {
        const tutor = yield* Ref.get(said)
        const { drew } = yield* Ref.get(totals)
        if (!settings.beats || drew || tutor.trim() === "") return Option.none()
        return yield* grant
          .charge("beat")
          .pipe(
            Effect.andThen(BeatWriter.use((writer) => writer.write({ learner: request.message, tutor }))),
            Effect.option
          )
      })

      // Only a finished turn is kept, without the system prompt: each turn sets its own.
      const close = Effect.gen(function* () {
        yield* Ref.update(chat.history, (thread) =>
          Prompt.fromMessages(thread.content.filter((message) => message.role !== "system"))
        )
        yield* threads.save(key, yield* chat.exportJson)
        const beat = Option.map(yield* drawn, (shown): AgentStreamEvent => ({ _tag: "BeatReady", beat: shown }))
        const { input, output, reason } = yield* Ref.get(totals)
        const done: AgentStreamEvent = {
          _tag: "Done",
          finishReason: reason,
          inputTokens: input,
          outputTokens: output
        }
        return Stream.fromIterable([...Option.toArray(beat), ...(yield* spend.notice), done])
      })

      const exchange = CurrentExchange.of({ courseId: request.courseId, answer: request.message })
      const forTurn = Layer.mergeAll(BeatWriter.layer, Layer.succeed(CurrentExchange, exchange)).pipe(
        Layer.provideMerge(Layer.merge(grant.model, Layer.succeed(UsageMeter, spend.meter)))
      )
      return Stream.concat(reply, Stream.unwrap(close)).pipe(Stream.provide(forTurn), Stream.mapError(grant.refine))
    })

    return TutorAgent.of({
      turn: (request) => Stream.unwrap(run(request)).pipe(Stream.catchCause(failedOf), oncePerLevel)
    })
  })

/** Runs the hosted tutor's turns. */
export class TutorAgent extends Context.Service<
  TutorAgent,
  { readonly turn: (request: TurnRequest) => Stream.Stream<AgentStreamEvent, never, TurnServices> }
>()("@tutor/agent/tutorAgent") {
  /** A tutor that talks and grades, with a drawing added to each reply. For where there is no stage to write to. */
  static readonly layer = Layer.effect(TutorAgent, agentWith(talkWorkbench))

  /** The whole tutor: it also shows beats and diagrams on the learner's stage, and reads the courses' saved beats and texts. */
  static readonly withStage = Layer.effect(TutorAgent, Effect.flatMap(stageWorkbench, agentWith))
}
