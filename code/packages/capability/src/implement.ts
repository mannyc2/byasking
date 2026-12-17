import { Context, Effect } from "effect"
import type { AnyContract, Failure, Input, Output } from "./contract.ts"

/**
 * Wraps every call. Defaults to pass-through; observability and audit plug a recorder in
 * (a Context.Reference, so nothing has to provide it).
 */
export const CallWatch = Context.Reference<{
  readonly around: <A, E, R>(contract: AnyContract, input: unknown, run: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}>("tutor/capability/CallWatch", { defaultValue: () => ({ around: (_c, _i, run) => run }) })

export interface Capability<C extends AnyContract = AnyContract, R = any> {
  readonly contract: C
  readonly handle: (input: Input<C>) => Effect.Effect<Output<C>, Failure<C>, R>
}

export const implement = <C extends AnyContract, R>(
  contract: C,
  handler: (input: Input<C>) => Effect.Effect<Output<C>, Failure<C>, R>
): Capability<C, R> => ({
  contract,
  handle: (input) =>
    Effect.gen(function*() {
      const watch = yield* CallWatch
      return yield* watch.around(contract, input, handler(input))
    }).pipe(Effect.withSpan(`capability.${contract.name}`, { attributes: { scope: contract.scope } }))
})

export type CapabilityServices<Caps extends ReadonlyArray<Capability>> = Caps[number] extends Capability<any, infer R> ? R
  : never
