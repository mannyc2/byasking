/**
 * The model behind the studio's questions: whose key pays, the count of what each call spent, and every failure as the
 * page can show it. What is asked, and what is made of the answer, is each caller's own.
 */
import { Cause, Duration, Effect, Option } from "effect"
import { AiError, LanguageModel, type Prompt } from "effect/ai"
import { ModelUnavailable } from "@tutor/core/hosted/refusals"
import type { LearnerId } from "@tutor/domain"
import type { Schema } from "effect"
import type { BudgetExhausted, ByoKeyRejected, NotEntitled } from "./errors.ts"
import { ByoKeys, ModelAccess } from "./modelAccess.ts"
import { turnSpend } from "./spend.ts"
import { metered } from "./usage.ts"

/** How long all of an answer may take, a second try included. */
export const AUTHOR_TIMEOUT = Duration.seconds(60)

export type AuthorRefusal = NotEntitled | BudgetExhausted | ByoKeyRejected | ModelUnavailable

/** What one structured call came to: the object, or in words why there is none. */
export type Structured<A> =
  | { readonly _tag: "Answered"; readonly value: A }
  | { readonly _tag: "Unusable"; readonly why: string }

/** One structured call, on terms already granted. */
export interface AuthorCalls {
  readonly ask: <A, I extends Record<string, unknown>>(call: {
    readonly objectName: string
    readonly schema: Schema.Codec<A, I>
    readonly prompt: ReadonlyArray<Prompt.MessageEncoded>
  }) => Effect.Effect<Structured<A>, AiError.AiError, LanguageModel.LanguageModel>
  /** Asks to pay for one more call, before it is made. */
  readonly again: Effect.Effect<void, NotEntitled | BudgetExhausted>
}

const unusable = (why: string): Structured<never> => ({ _tag: "Unusable", why })

/** An answer the model gave that isn't the object asked for. Any other failure is the provider's. */
const isUnusable = (error: AiError.AiError) =>
  error.reason._tag === "InvalidOutputError" || error.reason._tag === "StructuredOutputError"

/** Runs work on the model this learner may use, or says why it can't. The spending counts as talk with the tutor. */
export const makeAuthorModel = Effect.gen(function* () {
  const access = yield* ModelAccess
  const keys = yield* ByoKeys

  return Effect.fn("AuthorModel.run")(function* <A, E>(
    learnerId: LearnerId,
    work: (calls: AuthorCalls) => Effect.Effect<A, E | AiError.AiError, LanguageModel.LanguageModel>
  ) {
    const grant = yield* access.grant(learnerId, yield* keys.keyOf(learnerId), "turn")
    const { meter } = yield* turnSpend(grant)
    const ask: AuthorCalls["ask"] = ({ objectName, prompt, schema }) =>
      LanguageModel.generateObject({ objectName, schema, allowEmpty: true, prompt: [...prompt] }).pipe(
        metered(meter, "chat"),
        Effect.map((response) =>
          response.finishReason === "length"
            ? unusable("it was cut off before the end; answer more briefly")
            : Option.match(response.value, {
                onNone: () => unusable("it was empty"),
                onSome: (value) => ({ _tag: "Answered" as const, value })
              })
        ),
        Effect.catchIf(
          (error) => AiError.isAiError(error) && isUnusable(error),
          () => Effect.succeed(unusable("it wasn't in the form asked for"))
        )
      )
    return yield* work({ ask, again: grant.charge("turn") }).pipe(
      // oxlint-disable-next-line effecttsgo/strict-effect-provide -- the model is the grant's, so it can't come from a layer
      Effect.provide(grant.model),
      Effect.timeout(AUTHOR_TIMEOUT),
      Effect.mapError(grant.refine),
      Effect.catchIf(AiError.isAiError, (error) =>
        Effect.andThen(Effect.logWarning("The studio's model call failed", error.reason._tag), new ModelUnavailable())
      ),
      Effect.catchIf(Cause.isTimeoutError, () => new ModelUnavailable())
    )
  })
})
