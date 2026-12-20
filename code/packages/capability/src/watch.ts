import { Cause, Context, Effect, Exit, Metric, Option, Predicate } from "effect"
import type { AnyContract } from "./contract.ts"

/**
 * Wraps every capability call. The default adds nothing; an audit log or a recorder plugs in here. It sees which
 * contract ran and how that ended, never the input: that can hold what a learner wrote.
 */
export const CallWatch = Context.Reference<{
  readonly around: <A, E, R>(contract: AnyContract, run: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}>("@tutor/capability/watch/CallWatch", { defaultValue: () => ({ around: (_, run) => run }) })

export const capabilityCalls = Metric.counter("tutor_capability_calls_total", {
  description: "Capability calls, by capability and outcome",
  incremental: true
})

/** "success", the tag of a declared error, "interrupted", or "defect". */
const outcomeOf = <A, E>(exit: Exit.Exit<A, E>): string =>
  Exit.match(exit, {
    onSuccess: () => "success",
    onFailure: (cause) =>
      Option.match(Cause.findErrorOption(cause), {
        onNone: () => (Cause.hasInterruptsOnly(cause) ? "interrupted" : "defect"),
        onSome: (error) => (Predicate.hasProperty(error, "_tag") ? String(error._tag) : "failure")
      })
  })

/** Runs a capability inside its span, through `CallWatch`, and counts how it ended. */
export const watched = <A, E, R>(contract: AnyContract, run: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.flatMap(CallWatch, ({ around }) => around(contract, run)).pipe(
    Effect.onExit((exit) =>
      Metric.update(
        Metric.withAttributes(capabilityCalls, { capability: contract.contractName, outcome: outcomeOf(exit) }),
        1
      )
    ),
    Effect.withSpan(`capability.${contract.contractName}`, { attributes: { "tutor.scope": contract.spec.scope } })
  )
