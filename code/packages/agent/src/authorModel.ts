/**
 * The model behind the studio's questions and a new course's plan: whose key pays, the count of what each call spent, and every failure as the
 * page can show it. What is asked, and what is made of the answer, is each caller's own.
 */
import { Cause, Duration, Effect } from "effect"
import { AiError } from "effect/ai"
import { ModelUnavailable } from "@tutor/core/hosted/refusals"
import type { LearnerId } from "@tutor/domain"
import type { SpendSource } from "@tutor/billing/schema"
import type { AgentUse, BudgetExhausted, ByoKeyRejected, NotEntitled } from "./errors.ts"
import { ByoKeys, ModelAccess } from "./modelAccess.ts"
import { turnSpend } from "./spend.ts"
import { type AskFor, askFor } from "./structured.ts"
import { UsageMeter } from "./usage.ts"

/** How long all of an answer may take, a second try included. */
export const AUTHOR_TIMEOUT = Duration.seconds(60)

export type AuthorRefusal = NotEntitled | BudgetExhausted | ByoKeyRejected | ModelUnavailable

/** What a question is paid for as, and what its cost is counted under. */
export interface AuthorTerms {
  readonly use: AgentUse
  readonly source: SpendSource
}

/** Structured calls, on terms already granted. */
export interface AuthorCalls {
  readonly ask: AskFor
  /** Asks to pay for one more call, before it is made. */
  readonly again: Effect.Effect<void, NotEntitled | BudgetExhausted>
}

/** Runs work on the model this learner may use, or says why it can't. */
export const makeAuthorModel = Effect.gen(function* () {
  const access = yield* ModelAccess
  const keys = yield* ByoKeys

  return Effect.fn("AuthorModel.run")(function* <A, E>(
    learnerId: LearnerId,
    { source, use }: AuthorTerms,
    work: (calls: AuthorCalls) => Effect.Effect<A, E | AiError.AiError>
  ) {
    const grant = yield* access.grant(learnerId, yield* keys.keyOf(learnerId), use)
    const { meter } = yield* turnSpend(grant)
    return yield* askFor(source).pipe(
      Effect.flatMap((ask) => work({ ask, again: grant.charge(use) })),
      Effect.provideService(UsageMeter, meter),
      // @effect-diagnostics-next-line strictEffectProvide:off -- the model is the grant's, so it can't come from a layer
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
