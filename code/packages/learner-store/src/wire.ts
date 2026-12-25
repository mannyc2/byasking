import type { Call, Calls, PortOf, Run } from "@tutor/capability"
import { Effect, Record, Schema } from "effect"
import { Principal } from "@tutor/core"
import { type DbError, dieOnDbError } from "./db/client.ts"

// Everything over the Learner Durable Object's stub is Schema-encoded on both sides: the Worker encodes with `clientOf`,
// the object decodes with `serveAll`, and answers come back the same way. Defects are not encoded; they reject the call.

export type WireResult =
  | { readonly _tag: "Success"; readonly value: unknown }
  | { readonly _tag: "Failure"; readonly error: unknown }

/** Calls that depend on who is making them, as they cross to the object: with the caller beside what each takes. */
export type ForCaller<C extends Calls> = {
  readonly [K in keyof C]: Call<
    Schema.Struct<{ readonly principal: typeof Principal; readonly input: C[K]["input"] }>,
    C[K]["success"],
    C[K]["failure"]
  >
}
export function forCaller<C extends Calls>(calls: C): ForCaller<C>
export function forCaller(calls: Calls): object {
  return Record.map(calls, (each) => ({ ...each, input: Schema.Struct({ principal: Principal, input: each.input }) }))
}

/** The Worker's side of a port, over the object's client. */
export function portOver<C extends Calls>(calls: C, client: ClientOf<C, never>): PortOf<C>
export function portOver(calls: Calls, client: ClientOf<Calls, never>): object {
  return Record.map(calls, (each, name) => ("takesNothing" in each ? client[name]?.({}) : client[name]))
}

/** The object's side of a port. */
export function answeredBy<C extends Calls>(calls: C, port: PortOf<C, DbError>): HandlersOf<C>
export function answeredBy(calls: Calls, port: Readonly<Record<string, unknown>>): object {
  return Record.map(calls, (each, name) => ("takesNothing" in each ? () => port[name] : port[name]))
}

/** A client whose every call is made by one caller. */
export function madeBy<C extends Calls>(
  calls: C,
  client: ClientOf<ForCaller<C>, never>,
  who: Principal
): ClientOf<C, never>
export function madeBy(calls: Calls, client: ClientOf<ForCaller<Calls>, never>, principal: Principal): object {
  return Record.map(calls, (_, name) => (input: unknown) => client[name]?.({ principal, input }))
}

/** Handlers that ask `handlersOf` for each call's own caller. */
export function perCaller<C extends Calls>(
  calls: C,
  handlersOf: (who: Principal) => HandlersOf<C>
): HandlersOf<ForCaller<C>>
export function perCaller(calls: Calls, handlersOf: (who: Principal) => HandlersOf<Calls>): object {
  return Record.map(
    calls,
    (_, name) => (made: { readonly input: unknown; readonly principal: Principal }) =>
      handlersOf(made.principal)[name]?.(made.input)
  )
}

/** The typed client of a group of calls. */
export type ClientOf<M extends Calls, R> = { readonly [K in keyof M]: Run<M[K], never, R> }

/** The object's handlers for a group of methods. One whose database fails dies: see {@link dieOnDbError}. */
export type HandlersOf<M extends Calls> = { readonly [K in keyof M]: Run<M[K], DbError, never> }

/** The object's side of a method: decode the call, run it, encode the answer or the declared failure. */
export const serve =
  <M extends Call>({ failure, input, success }: M, handler: Run<M, DbError, never>) =>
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
export function serveAll<M extends Calls>(
  methods: M,
  handlers: HandlersOf<M>
): Readonly<Record<string, (wire: unknown) => Effect.Effect<WireResult>>>
// The signature gives each method the handler of its own types; the body only looks it up by the method's name.
export function serveAll(methods: Calls, handlers: Readonly<Record<string, Run<Call, DbError, never>>>) {
  return Record.map(methods, (each, name) => serve(each, handlers[name] ?? (() => Effect.die(`No handler: ${name}`))))
}

/** The Worker's side of a method: encode the call, send it, decode the answer or fail with the declared error. */
const call =
  <M extends Call, R>({ failure, input, success }: M, send: (wire: unknown) => Effect.Effect<WireResult, never, R>) =>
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
export function clientOf<M extends Calls, R>(
  methods: M,
  send: (method: string, wire: unknown) => Effect.Effect<WireResult, never, R>
): ClientOf<M, R>
// The signature gives each method its own types; the body sends every one the same way.
export function clientOf<R>(
  methods: Calls,
  send: (method: string, wire: unknown) => Effect.Effect<WireResult, never, R>
): object {
  return Record.map(methods, (each, name) => call(each, (wire) => send(name, wire)))
}
