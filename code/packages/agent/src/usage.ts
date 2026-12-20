/**
 * What every model call of a hosted turn is counted with: the tutor's own rounds, the grader and the beat writer. A
 * call is counted from what the provider says it used, whether or not we could use its answer.
 */
import { Context, Effect, MutableRef, Option } from "effect"
import { type Response, Telemetry } from "effect/ai"
import type { TokenCounts } from "@tutor/billing/pricing"
import type { SpendSource } from "@tutor/billing/schema"
import type { AgentUse, BudgetExhausted, NotEntitled } from "./errors.ts"

export interface UsageMeterShape {
  /** Asks to spend on one more use, before the call. */
  readonly charge: (use: AgentUse) => Effect.Effect<void, NotEntitled | BudgetExhausted>
  /** Counts a call once the provider has answered it. */
  readonly record: (source: SpendSource, tokens: TokenCounts) => Effect.Effect<void>
}

/** The meter in force. A Reference, so a grader or a beat writer used on its own runs unmetered. */
export const UsageMeter = Context.Reference<UsageMeterShape>("@tutor/agent/usage/UsageMeter", {
  defaultValue: () => ({ charge: () => Effect.void, record: () => Effect.void })
})

/** The provider's count as billing takes it. `total` includes the cached part of the prompt. */
export const tokensOf = ({ inputTokens, outputTokens }: Response.Usage): TokenCounts => ({
  input: inputTokens.total ?? 0,
  output: outputTokens.total ?? 0,
  cacheRead: inputTokens.cacheRead,
  cacheWrite: inputTokens.cacheWrite
})

/**
 * Counts a structured call. An answer that doesn't decode fails the call, and its tokens are spent all the same, so the
 * count is taken from the provider's reply before it is decoded: the model hands every reply to the span transformer.
 */
export const metered =
  (meter: UsageMeterShape, source: SpendSource) =>
  <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.gen(function* () {
      const used = MutableRef.make(Option.none<Response.Usage>())
      const outer = yield* Effect.serviceOption(Telemetry.CurrentSpanTransformer)
      const watch: Telemetry.SpanTransformer = (reply) => {
        for (const part of reply.response) if (part.type === "finish") MutableRef.set(used, Option.some(part.usage))
        if (Option.isSome(outer)) outer.value(reply)
      }
      const count = Effect.suspend(() =>
        Option.match(MutableRef.get(used), {
          onNone: () => Effect.void,
          onSome: (usage) => meter.record(source, tokensOf(usage))
        })
      )
      return yield* call.pipe(Effect.provideService(Telemetry.CurrentSpanTransformer, watch), Effect.ensuring(count))
    })
