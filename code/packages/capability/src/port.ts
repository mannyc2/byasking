import { type Effect, Schema } from "effect"

/** A schema that needs no services either way, so either side of a wire can encode and decode with it alone. */
export type Codec = Schema.Top & { readonly DecodingServices: never; readonly EncodingServices: never }

/** One call of a port: what it takes, what it answers, and what it can fail with. */
export interface Call<I extends Codec = Codec, A extends Codec = Codec, E extends Codec = Codec> {
  readonly input: I
  readonly success: A
  readonly failure: E
}

/** A port, as its calls by name. The port's type, its wire and its client are all read from this one table. */
export type Calls = Readonly<Record<string, Call>>

const Nothing = Schema.Struct({})

/** A call by what it takes, what it answers, and the failures it declares, if it declares any. */
export function call<I extends Codec, A extends Codec>(input: I, success: A): Call<I, A, Schema.Never>
export function call<I extends Codec, A extends Codec, const F extends ReadonlyArray<Codec>>(
  input: I,
  success: A,
  failures: F
): Call<I, A, Schema.Union<F>>
// The signatures say which codecs the call holds; the body puts each in its place.
export function call(input: Codec, success: Codec, failures: ReadonlyArray<Codec> = []): object {
  return { input, success, failure: Schema.Union(failures) }
}

/** A call that takes nothing, so a port holds its answer as an effect and not as a function. */
export interface Answer<A extends Codec> extends Call<typeof Nothing, A, Schema.Never> {
  readonly takesNothing: true
}
export const answer = <A extends Codec>(success: A): Answer<A> => ({ ...call(Nothing, success), takesNothing: true })

/** What runs a call: its input to its answer, or its declared failure. */
export type Run<C extends Call, E = never, R = never> = (
  input: C["input"]["Type"]
) => Effect.Effect<C["success"]["Type"], C["failure"]["Type"] | E, R>

/** The service a table of calls describes. `E` is what an implementation may fail with besides. */
export type PortOf<C extends Calls, E = never> = {
  readonly [K in keyof C]: C[K] extends { readonly takesNothing: true } ? ReturnType<Run<C[K], E>> : Run<C[K], E>
}
