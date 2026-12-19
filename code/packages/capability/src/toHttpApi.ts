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

/** Middleware on every endpoint of the API. */
export interface ApiMiddleware<Decode extends HttpApiMiddleware.AnyId, Authorize extends HttpApiMiddleware.AnyId> {
  /** Answers a request whose input doesn't decode. Its layer is `HttpApiMiddleware.layerSchemaErrorTransform`. */
  // oxlint-disable-next-line typescript/no-explicit-any -- keys are invariant in their service type
  readonly decodeErrors: Context.Key<Decode, any>
  /** Turns away a caller whose scopes don't cover the endpoint's `EndpointScope`. */
  // oxlint-disable-next-line typescript/no-explicit-any -- keys are invariant in their service type
  readonly authorize: Context.Key<Authorize, any>
}

const groupOf = <
  const Id extends string,
  C extends HttpContract,
  Decode extends HttpApiMiddleware.AnyId,
  Authorize extends HttpApiMiddleware.AnyId
>(
  id: Id,
  contracts: Arr.NonEmptyReadonlyArray<C>,
  { authorize, decodeErrors }: ApiMiddleware<Decode, Authorize>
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
  Authorize extends HttpApiMiddleware.AnyId
>(
  contracts: G,
  middleware: ApiMiddleware<Decode, Authorize>
) =>
  HttpApi.make("TutorApi").add(
    groupOf<"read", G["read"][number], Decode, Authorize>("read", contracts.read, middleware),
    groupOf<"write", G["write"][number], Decode, Authorize>("write", contracts.write, middleware),
    groupOf<"manage", G["manage"][number], Decode, Authorize>("manage", contracts.manage, middleware),
    groupOf<"jobs", G["jobs"][number], Decode, Authorize>("jobs", contracts.jobs, middleware),
    groupOf<"transcripts", G["transcripts"][number], Decode, Authorize>(
      "transcripts",
      contracts.transcripts,
      middleware
    )
  )
