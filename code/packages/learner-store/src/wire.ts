import { Effect, Schema } from "effect"

/**
 * One method across the Learner Durable Object boundary. Everything over the stub is Schema-encoded on both sides:
 * the Worker encodes with {@link call}, the object decodes with {@link serve}, and answers come back the same way.
 * Defects are not encoded; they reject the call.
 */
export interface Method<IA, II, AA, AI, EA, EI> {
  readonly input: Schema.Codec<IA, II>
  readonly success: Schema.Codec<AA, AI>
  readonly failure: Schema.Codec<EA, EI>
}

export const method = <IA, II, AA, AI, EA, EI>(m: Method<IA, II, AA, AI, EA, EI>) => m

export type WireResult =
  | { readonly _tag: "Success"; readonly value: unknown }
  | { readonly _tag: "Failure"; readonly error: unknown }

/** The object's side of a method: decode the call, run it, encode the answer or the declared failure. */
export const serve =
  <IA, II, AA, AI, EA, EI, R>(m: Method<IA, II, AA, AI, EA, EI>, handler: (input: IA) => Effect.Effect<AA, EA, R>) =>
  (wire: unknown): Effect.Effect<WireResult, never, R> =>
    Schema.decodeUnknownEffect(m.input)(wire).pipe(
      Effect.orDie,
      Effect.flatMap(handler),
      Effect.matchEffect({
        onSuccess: (a) =>
          Effect.map(Schema.encodeEffect(m.success)(a), (value): WireResult => ({ _tag: "Success", value })),
        onFailure: (e) =>
          Effect.map(Schema.encodeEffect(m.failure)(e), (error): WireResult => ({ _tag: "Failure", error }))
      }),
      Effect.orDie
    )

/** The Worker's side of a method: encode the call, send it, decode the answer or fail with the declared error. */
export const call =
  <IA, II, AA, AI, EA, EI, E, R>(
    m: Method<IA, II, AA, AI, EA, EI>,
    send: (wire: unknown) => Effect.Effect<WireResult, E, R>
  ) =>
  (input: IA): Effect.Effect<AA, EA, R> =>
    Schema.encodeEffect(m.input)(input).pipe(
      Effect.orDie,
      Effect.flatMap((wire) => Effect.orDie(send(wire))),
      Effect.flatMap((result) =>
        result._tag === "Success"
          ? Effect.orDie(Schema.decodeUnknownEffect(m.success)(result.value))
          : Effect.flatMap(Effect.orDie(Schema.decodeUnknownEffect(m.failure)(result.error)), Effect.fail)
      )
    )

/** A method as the Worker calls it: its input to its answer, failing with its declared error. */
export type MethodFn<T, R> =
  T extends Method<infer IA, infer _II, infer AA, infer _AI, infer EA, infer _EI>
    ? (input: IA) => Effect.Effect<AA, EA, R>
    : never

/** The typed client of a group of methods. */
export type ClientOf<M, R> = { readonly [K in keyof M]: MethodFn<M[K], R> }

/** The object's handlers for a group of methods, each taking the encoded call and answering a {@link WireResult}. */
export type HandlersOf<M> = { readonly [K in keyof M]: (wire: unknown) => Effect.Effect<WireResult> }
