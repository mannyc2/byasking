/**
 * Queries and Commands made from an endpoint of the API. The endpoint already says what goes in and what comes back,
 * so each one adds only how long an answer lasts, or which answers it makes out of date.
 */
import { ApiClient, ApiFailed, asApiFailed } from "@tutor/core/client"
import type { HttpContract } from "@tutor/capability"
import type { TutorApi } from "@tutor/core/api"
import { apiContracts } from "@tutor/core/capabilities/contracts"
import { type Duration, Effect, type Layer, type Schema, Struct } from "effect"
import type * as HttpApi from "effect/http-api/HttpApi"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import { Command, Query, type UiHttpApi } from "effect/ui"
import { newEventId } from "./ids.ts"

type Groups = typeof TutorApi extends HttpApi.HttpApi<infer _Id, infer G> ? G : never
type GroupId = HttpApiGroup.Identifier<Groups>
type EndpointId<G extends GroupId> = UiHttpApi.Supported<Groups, G>
type Endpoint<G extends GroupId, E extends string> = UiHttpApi.Endpoint<Groups, G, E>
type Success<G extends GroupId, E extends string> = UiHttpApi.Success<Endpoint<G, E>>

type Slot<T> = [T] extends [never] ? {} : T
type Simplify<T> = { readonly [K in keyof T]: T[K] } & {}
/** Everything the endpoint takes, whichever part of the request carries it. */
type Input<G extends GroupId, E extends string> = Slot<Endpoint<G, E>["~Params"]["Type"]> &
  Slot<Endpoint<G, E>["~Query"]["Type"]> &
  Slot<Endpoint<G, E>["~Payload"]["Type"]>
/** What a caller gives: not the id a write is told apart by, nor what's `fixed`. */
type Args<G extends GroupId, E extends string, Fixed> = Simplify<Omit<Input<G, E>, "eventId" | keyof Fixed>>

type Fields = Readonly<Record<string, Schema.Codec<unknown>>>
/** One method of the typed client, once its types are the endpoint's own business. */
type Method = (request: object) => Effect.Effect<unknown, ApiFailed>

/** A Command's options, before the endpoint's own types are put back on it. */
interface Untyped {
  readonly args: Fields
  readonly success: Schema.Codec<unknown>
  readonly error: typeof ApiFailed
}

/** What a contract says goes in and comes back. */
interface Spec {
  readonly input: Schema.Top & { readonly fields?: Schema.Struct<Fields>["fields"] }
  readonly output: Schema.Codec<unknown>
}

/** A contract by the group and name its endpoint has. */
const contractOf = (group: GroupId, name: string) => {
  const contracts: ReadonlyArray<HttpContract & { readonly spec: Partial<Spec> }> = apiContracts[group]
  const found = contracts.find(({ endpoint }) => endpoint.identifier === name) as
    | (HttpContract & { readonly spec: Spec })
    | undefined
  if (found === undefined) throw new Error(`The API has no ${group}.${name}`)
  return found
}

/** The args and answer of an endpoint, and the call that spreads those args back over the request. */
const derive = (group: GroupId, name: string, fixed: object = {}, also: Fields = {}) => {
  const { endpoint, spec } = contractOf(group, name)
  const { fields = {} } = spec.input
  const minted = "eventId" in fields
  const inPath = new Set([...endpoint.path.matchAll(/:(\w+)/g)].map(([, param]) => param))
  const beside = endpoint.method === "GET" || endpoint.method === "DELETE" ? "query" : "payload"
  const requestOf = (given: object) => {
    const request: Record<string, Record<string, unknown>> = {}
    for (const [field, value] of Object.entries({ ...given, ...fixed })) {
      if (field in fields) (request[inPath.has(field) ? "params" : beside] ??= {})[field] = value
    }
    return request
  }
  const call = Effect.map(ApiClient, (client) => {
    // SAFETY: `contractOf` found the endpoint in this group, and the client has a method for each.
    const method = Reflect.get(client[group], name) as Method
    return (given: object) =>
      (minted
        ? Effect.flatMap(newEventId, (eventId) => method(requestOf({ ...given, eventId })))
        : method(requestOf(given))
      ).pipe(asApiFailed)
  })
  const args = Struct.omit(fields, ["eventId", ...Object.keys(fixed)])
  return { args: { ...args, ...also }, call, success: spec.output }
}

/** A read of one endpoint. `fixed` is sent with every call, such as how many rows to ask for. */
export const apiQuery =
  <Self>() =>
  <const G extends GroupId, const E extends EndpointId<G>, const Fixed extends Partial<Input<G, E>> = {}>(
    group: G,
    endpoint: E,
    options: { readonly staleTime: Duration.Input; readonly fixed?: Fixed }
  ) => {
    const { args, call, success } = derive(group, endpoint, options.fixed)
    const Base = Query.Service<Self>()(`tutor/${String(endpoint)}`, {
      args,
      success,
      error: ApiFailed,
      staleTime: options.staleTime
    })
    // SAFETY: `derive` read the args and the answer from the same endpoint these types are read from.
    return Object.assign(Base, { layer: Base.toLayer(call) }) as unknown as Query.Service<
      Self,
      `tutor/${E}`,
      Schema.Codec<Args<G, E, Fixed>>,
      Schema.Codec<Success<G, E>>,
      typeof ApiFailed
    > & { readonly layer: Layer.Layer<Self, never, ApiClient> }
  }

/**
 * A write to one endpoint. One the API tells apart by an `eventId` gets a new one each time. `also` is what
 * `invalidates` and `optimistic` need to know that the endpoint isn't sent.
 */
export const apiCommand =
  <Self>() =>
  <const G extends GroupId, const E extends EndpointId<G>, const Also extends Fields = {}>(
    group: G,
    endpoint: E,
    options: {
      readonly mode: Command.Mode
      readonly also?: Also
      readonly invalidates?: (args: Args<G, E, {}> & Schema.Struct.Type<Also>) => ReadonlyArray<Query.Target>
      readonly optimistic?: (args: Args<G, E, {}> & Schema.Struct.Type<Also>) => ReadonlyArray<Query.Patch>
    }
  ) => {
    const { also, ...rest } = options
    const { args, call, success } = derive(group, endpoint, {}, also)
    // SAFETY: the options were checked against the endpoint's types above, which the untyped schemas here have lost.
    const Base = Command.Service<Self>()(`tutor/${String(endpoint)}`, {
      ...rest,
      args,
      success,
      error: ApiFailed
    } as object as Untyped)
    // SAFETY: as for a query: the schemas `derive` gave are the endpoint's own, and so are these types.
    return Object.assign(Base, { layer: Base.toLayer(call) }) as unknown as Command.Service<
      Self,
      `tutor/${E}`,
      Simplify<Args<G, E, {}> & Schema.Struct.Type<Also>>,
      Schema.Codec<Success<G, E>>,
      false,
      typeof ApiFailed
    > & { readonly layer: Layer.Layer<Self, never, ApiClient> }
  }

/** What a query or Command written by hand gives `toLayer`: its call, with every failure as `ApiFailed`. */
export const calling = <A, R, E>(call: (client: ApiClient["Service"], args: A) => Effect.Effect<R, E>) =>
  Effect.map(ApiClient, (client) => (args: A) => asApiFailed(call(client, args)))

/** What this app was signed in with can't manage the account. A sign-in on the website can. */
export const cannotManage = ({ reason }: ApiFailed) => reason === "ScopeMissing"
