/**
 * One structured call: the object asked for, or why the answer isn't one. The grader, the beat writer and the studio
 * all ask this way. A provider that didn't answer is still an `AiError`, for each to put in its own words.
 */
import { Effect, Result, type Schema } from "effect"
import { type AiError, LanguageModel, type Prompt } from "effect/ai"
import type { SpendSource } from "@tutor/billing/schema"
import { metered, UsageMeter } from "./usage.ts"

/** What is wrong with an answer the model gave: it declined, ran out of room, said nothing, or said something else. */
export type Unusable = "refused" | "cut_off" | "empty" | "invalid"

export type AskFor = <A, I extends Record<string, unknown>>(call: {
  readonly objectName: string
  readonly schema: Schema.Codec<A, I>
  readonly prompt: ReadonlyArray<Prompt.MessageEncoded>
}) => Effect.Effect<Result.Result<A, Unusable>, AiError.AiError>

const unusable = (why: Unusable) => Result.fail(why)

const isInvalid = ({ reason }: AiError.AiError) =>
  reason._tag === "InvalidOutputError" || reason._tag === "StructuredOutputError"

/** Asks the language model in context, and counts each call on the turn's meter as `source`. */
export const askFor = (source: SpendSource) =>
  Effect.gen(function* () {
    const model = yield* LanguageModel.LanguageModel
    const counted = metered(yield* UsageMeter, source)
    const ask: AskFor = ({ objectName, prompt, schema }) =>
      model.generateObject({ objectName, schema, allowEmpty: true, prompt: [...prompt] }).pipe(
        counted,
        Effect.map(({ finishReason, value }) => {
          if (finishReason === "content-filter") return unusable("refused")
          if (finishReason === "length") return unusable("cut_off")
          return Result.fromOption(value, (): Unusable => "empty")
        }),
        Effect.catchIf(isInvalid, () => Effect.succeed(unusable("invalid")))
      )
    return ask
  })
