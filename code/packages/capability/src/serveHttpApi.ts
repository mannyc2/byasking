import { type Array as Arr, Effect, Layer, type Schema } from "effect"
// lint-allow no-core-adapters: a type only, the router's own marker for a service each request provides
import type { Request } from "effect/http/HttpRouter"
import type * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import type { CapabilityId, Dependencies, HttpAnswer, Runnable } from "./contract.ts"
import type { HttpRoute } from "./endpoint.ts"
import type { HttpContract } from "./toHttpApi.ts"

/** A contract with an endpoint, and the answer `defineContract` built for it. */
export interface ServedContract extends HttpContract, Runnable {
  readonly answer: Effect.Effect<HttpAnswer<never, unknown, unknown, unknown>, never, unknown>
}

/** For each group of an API, the contracts that answer it, each named after one of the group's endpoints. */
export type ServedGroups<Groups extends HttpApiGroup.Constraint> = {
  readonly [Group in Groups as HttpApiGroup.Identifier<Group>]: Arr.NonEmptyReadonlyArray<
    ServedContract & { readonly contractName: HttpApiGroup.Endpoints<Group>["identifier"] }
  >
}

type ContractsOf<G> = G[keyof G] extends ReadonlyArray<infer C extends ServedContract> ? C : never

/** What a group's contracts read from each request, but for what the group's own middleware gives them. */
type NeededBy<Groups extends HttpApiGroup.Constraint, G> = {
  readonly [Group in Groups as HttpApiGroup.Identifier<Group>]: Exclude<
    Dependencies<ContractsOf<Pick<G, HttpApiGroup.Identifier<Group> & keyof G>>>,
    HttpApiEndpoint.MiddlewareProvides<HttpApiGroup.Endpoints<Group>>
  >
}[HttpApiGroup.Identifier<Groups>]

/** What the contracts' answers are made from: their implementations, needed once, when the groups are built. */
type Answering<C extends ServedContract> = Effect.Services<C["answer"]>

// Below, every group is served the same way, so a group is seen without the types of its own endpoints: each takes
// some input and gives some output or failure, and an answer is anything that takes a request.
type OpenEndpoint = HttpApiEndpoint.HttpApiEndpoint<
  string,
  HttpRoute["method"],
  string,
  Schema.Top,
  Schema.Top,
  Schema.Top,
  never,
  Schema.Top,
  Schema.Top
>
type OpenApi = HttpApi.HttpApi<string, HttpApiGroup.HttpApiGroup<string, OpenEndpoint>>
interface OpenContract {
  readonly contractName: string
  readonly answer: Effect.Effect<HttpAnswer<unknown, unknown, unknown, unknown>, never, CapabilityId<string>>
}

const serveGroup = (api: OpenApi, group: string, contracts: ReadonlyArray<OpenContract>) =>
  HttpApiBuilder.group(api, group, (handlers) =>
    Effect.map(
      Effect.forEach(
        contracts,
        (contract) => Effect.map(contract.answer, (answer) => [contract.contractName, answer]),
        { concurrency: 1 }
      ),
      (answers) => handlers.handleAll(Object.fromEntries(answers))
    )
  )

/**
 * The server side of `toHttpApi`: every endpoint answered by its capability. Give it the same groups. It needs each
 * capability implemented and the middleware on the endpoints, once; and on each request, what the handlers and that
 * middleware read from it that no middleware of the group's gives them, which router middleware provides.
 */
export function serveHttpApi<
  ApiId extends string,
  Groups extends HttpApiGroup.Constraint,
  const G extends ServedGroups<Groups>
>(
  api: HttpApi.HttpApi<ApiId, Groups>,
  contracts: G
): Layer.Layer<
  HttpApiGroup.ToService<ApiId, Groups>,
  never,
  | Answering<ContractsOf<G>>
  | HttpApiEndpoint.Middleware<HttpApiGroup.Endpoints<Groups>>
  | Request.From<"Requires", NeededBy<Groups, G> | HttpApiEndpoint.MiddlewareServices<HttpApiGroup.Endpoints<Groups>>>
>
// The signature ties each group's endpoints to the contracts named after them, and each endpoint was projected from
// its contract's own schemas, so the answer stored under an endpoint's name takes and gives what the endpoint carries.
// No loop over contracts of different types can show the compiler that, so the body serves open groups.
export function serveHttpApi(api: OpenApi, contracts: Readonly<Record<string, ReadonlyArray<OpenContract>>>) {
  return Layer.mergeAll(
    Layer.empty,
    ...Object.entries(contracts).map(([group, served]) => serveGroup(api, group, served))
  )
}

/** Mounts a projected HTTP API onto an Effect HttpRouter. */
export const routeHttpApi = HttpApiBuilder.layer
