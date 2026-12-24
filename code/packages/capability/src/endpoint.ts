import { Context, Schema, Struct } from "effect"
import * as Tool from "effect/ai/Tool"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import type { Scope } from "./scope.ts"

/**
 * Where a contract answers over HTTP. The fields its path names, as in `/courses/:courseId`, are read from the path. The
 * rest of the input is read from the body of a POST, PUT or PATCH, and from the query string of a GET or DELETE. A route
 * whose path names every field, or whose input is `NoInput`, reads nothing more.
 */
export interface HttpRoute {
  readonly method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  readonly path: `/${string}`
}

export type InputSchema = Schema.Top & { readonly sseMode?: never }

/** The input of a capability that takes none. MCP wants an object there, which an empty struct doesn't promise. */
export const NoInput = Tool.EmptyParams
export type NoInput = Tool.EmptyParams

/** The names a path gives its parameters. */
export type PathParam<Path extends string> = Path extends `${string}/:${infer Rest}`
  ? Rest extends `${infer Name}/${infer Tail}`
    ? Name | PathParam<`/${Tail}`>
    : Rest
  : never

type FieldsOf<I> = I extends { readonly fields: infer F extends Schema.Struct.Fields } ? F : Record<never, never>

type NotInInput<I, Path extends string> = Exclude<PathParam<Path>, keyof FieldsOf<I>>
// Asked of each path in turn, so a path still generic is let through here and checked when the contract is made.
type IsNamed<I, Path> = Path extends string ? ([NotInInput<I, Path>] extends [never] ? "yes" : "no") : never

/** Refuses a route whose path names a field the input doesn't have. */
export type NamesInput<I, Http> = Http extends { readonly path: infer Path extends string }
  ? {
      readonly yes: unknown
      readonly no: { readonly "~not in the input": NotInInput<I, Path> }
    }["no" extends IsNamed<I, Path> ? "no" : "yes"]
  : unknown

type StructOf<F> = F extends Schema.Struct.Fields ? Schema.Struct<F> : never

/** The part of an input its path carries. */
type InPath<I extends InputSchema, Path extends string> = [PathParam<Path>] extends [never]
  ? never
  : StructOf<Pick<FieldsOf<I>, PathParam<Path> & keyof FieldsOf<I>>>

/** The part of an input its path leaves to the body or the query string. */
type BesidePath<I extends InputSchema, Path extends string> = [I] extends [NoInput]
  ? never
  : [PathParam<Path>] extends [never]
    ? I
    : [Exclude<keyof FieldsOf<I>, PathParam<Path>>] extends [never]
      ? never
      : StructOf<Omit<FieldsOf<I>, PathParam<Path>>>

type JsonCodec<S extends Schema.Top> = [S] extends [never] ? never : Schema.toCodecJson<S>
type StringCodec<S extends Schema.Top> = [S] extends [never] ? never : Schema.toCodecStringTree<S>
/** A stream frames its own events, so only an answer that comes whole is encoded as JSON. */
type AnswerCodec<O extends Schema.Top> = O extends HttpApiSchema.StreamSchema ? O : Schema.toCodecJson<O>

type WithBody = "POST" | "PUT" | "PATCH"

export type EndpointOf<
  Name extends string,
  I extends InputSchema,
  O extends Schema.Top,
  E extends ReadonlyArray<Schema.Top>,
  Http extends HttpRoute | undefined
> = Http extends HttpRoute
  ? HttpApiEndpoint.HttpApiEndpoint<
      Name,
      Http["method"],
      Http["path"],
      StringCodec<InPath<I, Http["path"]>>,
      Http["method"] extends WithBody ? never : StringCodec<BesidePath<I, Http["path"]>>,
      Http["method"] extends WithBody ? JsonCodec<BesidePath<I, Http["path"]>> : never,
      never,
      AnswerCodec<O>,
      JsonCodec<E[number]>
    >
  : undefined

/** The scope an endpoint needs, on its annotations. One that never says needs the widest. */
export const EndpointScope = Context.Reference<Scope>("@tutor/capability/endpoint/EndpointScope", {
  defaultValue: () => "tutor:manage"
})

interface EndpointSpec<
  I extends InputSchema,
  O extends Schema.Top,
  E extends ReadonlyArray<Schema.Top>,
  Http extends HttpRoute | undefined
> {
  readonly scope: Scope
  readonly input: I
  readonly output: O
  readonly errors: E
  readonly http?: Http | undefined
}

const namesIn = (path: string): ReadonlyArray<string> =>
  path.split("/").flatMap((segment) => (segment.startsWith(":") ? [segment.slice(1)] : []))

type AnyStruct = Schema.Struct<Schema.Struct.Fields>
const isStruct = (schema: Schema.Top): schema is Schema.Top & AnyStruct => "fields" in schema && "mapFields" in schema

interface Parts {
  readonly params: Schema.Top | undefined
  readonly rest: Schema.Top | undefined
}

/** An input in its two parts: what the path names, and what is left, if anything is. */
const partsOf = (name: string, path: string, input: Schema.Top): Parts => {
  if (input === NoInput) return { params: undefined, rest: undefined }
  const names = namesIn(path)
  if (names.length === 0) return { params: undefined, rest: input }
  if (!isStruct(input)) throw new Error(`${name}: the path ${path} names parameters, so its input has to be a struct`)
  const missing = names.filter((param) => !(param in input.fields))
  if (missing.length > 0)
    throw new Error(`${name}: the path ${path} names ${missing.join(", ")}, which isn't in its input`)
  const rest = input.mapFields(Struct.omit(names))
  return {
    params: input.mapFields(Struct.pick(names)),
    rest: Object.keys(rest.fields).length === 0 ? undefined : rest
  }
}

const hasBody = (method: HttpRoute["method"]): method is WithBody => method !== "GET" && method !== "DELETE"

// The signature says where the route puts the input; the body puts it there.
export function endpointOf<
  Name extends string,
  I extends InputSchema,
  O extends Schema.Top,
  E extends ReadonlyArray<Schema.Top>,
  Http extends HttpRoute | undefined
>(name: Name, spec: EndpointSpec<I, O, E, Http>): EndpointOf<Name, I, O, E, Http>
export function endpointOf(
  name: string,
  {
    errors: error,
    http,
    input,
    output: success,
    scope
  }: EndpointSpec<InputSchema, Schema.Top, ReadonlyArray<Schema.Top>, HttpRoute | undefined>
): HttpApiEndpoint.Constraint | undefined {
  if (http === undefined) return undefined
  const { method, path } = http
  const { params, rest } = partsOf(name, path, input)
  return hasBody(method)
    ? HttpApiEndpoint.make(method)(name, path, { params, payload: rest, success, error }).annotate(EndpointScope, scope)
    : HttpApiEndpoint.make(method)(name, path, { params, query: rest, success, error }).annotate(EndpointScope, scope)
}
