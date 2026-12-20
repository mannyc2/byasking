/**
 * A language model that plays back a script, one reply per request, and keeps what each request sent. Structured
 * calls (`generateObject`) take from `generate`; streamed turns take from `stream`.
 */
import { Effect, Layer, Ref, Stream } from "effect"
import { AiError, LanguageModel, Model, type Response } from "effect/ai"

/** One reply: its parts, a failure, or no answer at all. */
export type Reply<P> = ReadonlyArray<P> | AiError.AiError | "hang"

export interface Script {
  readonly generate?: ReadonlyArray<Reply<Response.PartEncoded>>
  readonly stream?: ReadonlyArray<Reply<Response.StreamPartEncoded>>
}

export const usage = (input: number, output: number) => ({
  inputTokens: { total: input, uncached: input, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: output }
})

export const finish = (reason: Response.FinishReason, input = 10, output = 5) =>
  ({ type: "finish", reason, usage: usage(input, output) }) as const

/** A structured reply: the object as JSON text, then how it finished. */
export const json = (value: unknown, reason: Response.FinishReason = "stop"): ReadonlyArray<Response.PartEncoded> => [
  { type: "text", text: JSON.stringify(value) },
  finish(reason)
]

/** Streamed text, in the pieces given. */
export const text = (id: string, ...deltas: ReadonlyArray<string>): ReadonlyArray<Response.StreamPartEncoded> => [
  { type: "text-start", id },
  ...deltas.map((delta) => ({ type: "text-delta" as const, id, delta })),
  { type: "text-end", id }
]

export const toolCall = (id: string, name: string, params: unknown): Response.StreamPartEncoded => ({
  type: "tool-call",
  id,
  name,
  params
})

export const aiError = (reason: AiError.AiErrorReason) => AiError.make({ module: "Scripted", method: "reply", reason })

const take = <P>(queue: Ref.Ref<ReadonlyArray<Reply<P>>>) =>
  Effect.flatMap(
    Ref.modify(queue, (replies) => [replies[0], replies.slice(1)] as const),
    (reply): Effect.Effect<ReadonlyArray<P>, AiError.AiError> =>
      reply === undefined
        ? Effect.die(new Error("The script has no more replies"))
        : reply === "hang"
          ? Effect.never
          : AiError.isAiError(reply)
            ? Effect.fail(reply)
            : Effect.succeed(reply)
  )

/** The scripted model's layer, and every request it was sent. */
export const scripted = (script: Script) =>
  Effect.gen(function* () {
    const generate = yield* Ref.make(script.generate ?? [])
    const stream = yield* Ref.make(script.stream ?? [])
    const sent = yield* Ref.make<ReadonlyArray<LanguageModel.ProviderOptions>>([])
    const log = (options: LanguageModel.ProviderOptions) => Ref.update(sent, (all) => [...all, options])
    const model = yield* LanguageModel.make({
      generateText: (options) =>
        Effect.andThen(
          log(options),
          Effect.map(take(generate), (parts) => [...parts])
        ),
      streamText: (options) =>
        Stream.unwrap(Effect.andThen(log(options), Effect.map(take(stream), Stream.fromIterable)))
    })
    const layer = Layer.mergeAll(
      Layer.succeed(LanguageModel.LanguageModel, model),
      Layer.succeed(Model.ModelName, "scripted-model"),
      Layer.succeed(Model.ProviderName, "scripted")
    )
    return { layer, sent }
  })
