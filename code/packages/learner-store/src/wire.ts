import { Effect, Result, Schema } from "effect"
import type { Failure, Input, Output } from "@tutor/capability"
import type { StoreContract } from "@tutor/core"

/**
 * What crosses the Learner object's stub: plain JSON, encoded with the contract's own schemas on both sides
 * (settled: everything over the stub is Schema-encoded). Defects aren't encoded; they reject the call.
 */
export type WireResult =
  | { readonly _tag: "Success"; readonly value: unknown }
  | { readonly _tag: "Failure"; readonly error: unknown }

const codec = (s: Schema.Top) => s as unknown as Schema.Codec<unknown, unknown>

export const encodeInput = <C extends StoreContract>(contract: C, input: Input<C>): unknown =>
  Schema.encodeSync(codec(contract.input))(input)

export const decodeInput = <C extends StoreContract>(contract: C, wire: unknown): Input<C> =>
  Schema.decodeUnknownSync(codec(contract.input))(wire) as Input<C>

export const encodeResult = <C extends StoreContract>(
  contract: C,
  result: Result.Result<Output<C>, Failure<C>>
): WireResult =>
  Result.isSuccess(result)
    ? { _tag: "Success", value: Schema.encodeSync(codec(contract.output))(result.success) }
    : { _tag: "Failure", error: Schema.encodeSync(codec(contract.failure))(result.failure) }

export const decodeResult = <C extends StoreContract>(
  contract: C,
  wire: WireResult
): Effect.Effect<Output<C>, Failure<C>> =>
  wire._tag === "Success"
    ? Effect.succeed(Schema.decodeUnknownSync(codec(contract.output))(wire.value) as Output<C>)
    : Effect.fail(Schema.decodeUnknownSync(codec(contract.failure))(wire.error) as Failure<C>)
