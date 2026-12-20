import { Array as Arr, type Context } from "effect"
import * as HttpApi from "effect/http-api/HttpApi"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import type * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import type { AnyContract } from "./contract.ts"
import type { HttpRoute } from "./endpoint.ts"

/** A contract that answers over HTTP. */
export interface HttpContract extends AnyContract {
  readonly endpoint: HttpApiEndpoint.Constraint & HttpRoute
}

export type HttpContracts = Arr.NonEmptyReadonlyArray<HttpContract>

export interface ApiGroups {
  readonly read: HttpContracts
  readonly write: HttpContracts
  readonly manage: HttpContracts
  readonly jobs: HttpContracts
  readonly transcripts: HttpContracts
}

/** Middleware on every endpoint of the API, each as its key and the service that key holds. */
export interface ApiMiddleware<
  Decode extends HttpApiMiddleware.AnyId,
  DecodeService,
  Authorize extends HttpApiMiddleware.AnyId,
  AuthorizeService
> {
  /** Answers a request whose input doesn't decode. Its layer is `HttpApiMiddleware.layerSchemaErrorTransform`. */
  readonly decodeErrors: Context.Key<Decode, DecodeService>
  /** Turns away a caller whose scopes don't cover the endpoint's `EndpointScope`. */
  readonly authorize: Context.Key<Authorize, AuthorizeService>
}

const groupOf = <
  const Id extends string,
  C extends HttpContract,
  Decode extends HttpApiMiddleware.AnyId,
  DecodeService,
  Authorize extends HttpApiMiddleware.AnyId,
  AuthorizeService
>(
  id: Id,
  contracts: Arr.NonEmptyReadonlyArray<C>,
  { authorize, decodeErrors }: ApiMiddleware<Decode, DecodeService, Authorize, AuthorizeService>
) =>
  HttpApiGroup.make(id)
    .add(...Arr.map(contracts, (contract): C["endpoint"] => contract.endpoint))
    .middleware(decodeErrors)
    // The last one added runs first, so a call is authorized before anything reads its input.
    .middleware(authorize)

/** The typed HTTP API from contracts, grouped as clients see it. */
export const toHttpApi = <
  const G extends ApiGroups,
  Decode extends HttpApiMiddleware.AnyId,
  DecodeService,
  Authorize extends HttpApiMiddleware.AnyId,
  AuthorizeService
>(
  contracts: G,
  middleware: ApiMiddleware<Decode, DecodeService, Authorize, AuthorizeService>
) => {
  const group = <const Id extends keyof ApiGroups>(id: Id) =>
    groupOf<Id, G[Id][number], Decode, DecodeService, Authorize, AuthorizeService>(id, contracts[id], middleware)
  return HttpApi.make("TutorApi").add(
    group("read"),
    group("write"),
    group("manage"),
    group("jobs"),
    group("transcripts")
  )
}
