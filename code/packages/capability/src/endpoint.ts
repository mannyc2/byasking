import { Context, type Schema } from "effect"
import * as Tool from "effect/ai/Tool"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type { Scope } from "./scope.ts"

/**
 * Where a contract answers over HTTP. A POST reads its input from the body. A GET reads it from the path when the path
 * names parameters, which then have to be all of the input, and from the query string otherwise. A GET with `NoInput`
 * reads nothing.
 */
export interface HttpRoute {
  readonly method: "GET" | "POST"
  readonly path: `/${string}`
}

export type InputSchema = Schema.Top & { readonly sseMode?: never }

/** The input of a capability that takes none. MCP wants an object there, which an empty struct doesn't promise. */
export const NoInput = Tool.EmptyParams
export type NoInput = Tool.EmptyParams

type JsonCodec<S extends Schema.Top> = [S] extends [never] ? never : Schema.toCodecJson<S>

type HasParams<Path extends string> = Path extends `${string}/:${string}` ? true : false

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
      Http["method"] extends "GET"
        ? HasParams<Http["path"]> extends true
          ? Schema.toCodecStringTree<I>
          : never
        : never,
      Http["method"] extends "GET"
        ? [true, I] extends [HasParams<Http["path"]>, unknown] | [unknown, NoInput]
          ? never
          : Schema.toCodecStringTree<I>
        : never,
      Http["method"] extends "POST" ? Schema.toCodecJson<I> : never,
      never,
      Schema.toCodecJson<O>,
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

/** Which part of a request holds the contract's input. */
export const inputPart = ({
  method,
  path
}: {
  readonly method: string
  readonly path: string
}): "payload" | "params" | "query" => (method === "POST" ? "payload" : path.includes("/:") ? "params" : "query")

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
  switch (inputPart(http)) {
    case "payload":
      return HttpApiEndpoint.post(name, http.path, { payload: input, success, error }).annotate(EndpointScope, scope)
    case "params":
      return HttpApiEndpoint.get(name, http.path, { params: input, success, error }).annotate(EndpointScope, scope)
    case "query":
      return input === NoInput
        ? HttpApiEndpoint.get(name, http.path, { success, error }).annotate(EndpointScope, scope)
        : HttpApiEndpoint.get(name, http.path, { query: input, success, error }).annotate(EndpointScope, scope)
  }
}
