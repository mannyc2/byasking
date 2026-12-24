import { Effect, Record, Schema } from "effect"
import { Principal } from "@tutor/core"
import { type DbError, dieOnDbError } from "./db/client.ts"

/** A schema that needs no services either way, so either side can encode and decode with it alone. */
type WireCodec = Schema.Top & { readonly DecodingServices: never; readonly EncodingServices: never }

/**
 * One method across the Learner Durable Object boundary. Everything over the stub is Schema-encoded on both sides:
 * the Worker encodes with {@link clientOf}, the object decodes with {@link serveAll}, and answers come back the same way.
 * Defects are not encoded; they reject the call.
 */
export interface Method<
  I extends WireCodec = WireCodec,
  A extends WireCodec = WireCodec,
  E extends WireCodec = WireCodec
> {
  readonly input: I
  readonly success: A
  readonly failure: E
}

/** What a method made for one caller takes: who they are, beside its other fields. */
export const forCaller = <F extends Schema.Struct.Fields>(fields: F) =>
  Schema.Struct({ principal: Principal, ...fields })
export const withInput = <S extends Schema.Top>(input: S) => forCaller({ input })

/** A method by what it takes, what it answers, and the failures it declares, if it declares any. */
export function method<I extends WireCodec, A extends WireCodec>(input: I, success: A): Method<I, A, Schema.Never>
export function method<I extends WireCodec, A extends WireCodec, const F extends ReadonlyArray<WireCodec>>(
  input: I,
  success: A,
  failures: F
): Method<I, A, Schema.Union<F>>
// The signatures say which codecs the method holds; the body puts each in its place.
export function method(input: WireCodec, success: WireCodec, failures: ReadonlyArray<WireCodec> = []): object {
  return { input, success, failure: Schema.Union(failures) }
}

export type WireResult =
  | { readonly _tag: "Success"; readonly value: unknown }
  | { readonly _tag: "Failure"; readonly error: unknown }

/** A group of methods, by name. */
type Methods = Readonly<Record<string, Method>>

/** What runs a method: its input to its answer, or its declared error. */
type Run<M extends Method, E, R> = (
  input: M["input"]["Type"]
) => Effect.Effect<M["success"]["Type"], M["failure"]["Type"] | E, R>

/** The typed client of a group of methods. */
export type ClientOf<M extends Methods, R> = { readonly [K in keyof M]: Run<M[K], never, R> }

/** The object's handlers for a group of methods. One whose database fails dies: see {@link dieOnDbError}. */
export type HandlersOf<M extends Methods> = { readonly [K in keyof M]: Run<M[K], DbError, never> }

/** The object's side of a method: decode the call, run it, encode the answer or the declared failure. */
export const serve =
  <M extends Method>({ failure, input, success }: M, handler: Run<M, DbError, never>) =>
  (wire: unknown): Effect.Effect<WireResult> =>
    Schema.decodeUnknownEffect(input)(wire).pipe(
      Effect.orDie,
      Effect.flatMap((decoded) => dieOnDbError(handler(decoded))),
      Effect.matchEffect({
        onSuccess: (a) =>
          Effect.map(Schema.encodeEffect(success)(a), (value): WireResult => ({ _tag: "Success", value })),
        onFailure: (e) =>
          Effect.map(Schema.encodeUnknownEffect(failure)(e), (error): WireResult => ({ _tag: "Failure", error }))
      }),
      Effect.orDie
    )

/** Every method of a group served, by name. */
export function serveAll<M extends Methods>(
  methods: M,
  handlers: HandlersOf<M>
): Readonly<Record<string, (wire: unknown) => Effect.Effect<WireResult>>>
// The signature gives each method the handler of its own types; the body only looks it up by the method's name.
export function serveAll(methods: Methods, handlers: Readonly<Record<string, Run<Method, DbError, never>>>) {
  return Record.map(methods, (each, name) => serve(each, handlers[name] ?? (() => Effect.die(`No handler: ${name}`))))
}

/** The Worker's side of a method: encode the call, send it, decode the answer or fail with the declared error. */
const call =
  <M extends Method, R>({ failure, input, success }: M, send: (wire: unknown) => Effect.Effect<WireResult, never, R>) =>
  (value: M["input"]["Type"]): ReturnType<Run<M, never, R>> =>
    Schema.encodeEffect(input)(value).pipe(
      Effect.orDie,
      Effect.flatMap(send),
      Effect.flatMap((result) =>
        result._tag === "Success"
          ? Effect.orDie(Schema.decodeUnknownEffect(success)(result.value))
          : Effect.flip(Effect.orDie(Schema.decodeUnknownEffect<M["failure"]>(failure)(result.error)))
      )
    )

/** The Worker's side of a group of methods. Transport failures are defects; declared failures are typed. */
export function clientOf<M extends Methods, R>(
  methods: M,
  send: (method: string, wire: unknown) => Effect.Effect<WireResult, never, R>
): ClientOf<M, R>
// The signature gives each method its own types; the body sends every one the same way.
export function clientOf<R>(
  methods: Methods,
  send: (method: string, wire: unknown) => Effect.Effect<WireResult, never, R>
): object {
  return Record.map(methods, (each, name) => call(each, (wire) => send(name, wire)))
}
