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
  /** What anyone may call, signed in or not. */
  readonly open: HttpContracts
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
  AuthorizeService,
  SignIn extends HttpApiMiddleware.AnyId,
  SignInService,
  Visitor extends HttpApiMiddleware.AnyId,
  VisitorService
> {
  /** Answers a request whose input doesn't decode. Its layer is `HttpApiMiddleware.layerSchemaErrorTransform`. */
  readonly decodeErrors: Context.Key<Decode, DecodeService>
  /** Turns away a caller whose scopes don't cover the endpoint's `EndpointScope`. */
  readonly authorize: Context.Key<Authorize, AuthorizeService>
  /** Says who is calling, or turns them away. It guards every group but `open`. */
  readonly signedIn: Context.Key<SignIn, SignInService>
  /** Says who is calling the `open` group, if anyone is signed in. */
  readonly visitor: Context.Key<Visitor, VisitorService>
}

const endpointsOf = <C extends HttpContract>(contracts: Arr.NonEmptyReadonlyArray<C>) =>
  Arr.map(contracts, (contract): C["endpoint"] => contract.endpoint)

/** The typed HTTP API from contracts, grouped as clients see it. */
export const toHttpApi = <
  const G extends ApiGroups,
  Decode extends HttpApiMiddleware.AnyId,
  DecodeService,
  Authorize extends HttpApiMiddleware.AnyId,
  AuthorizeService,
  SignIn extends HttpApiMiddleware.AnyId,
  SignInService,
  Visitor extends HttpApiMiddleware.AnyId,
  VisitorService
>(
  contracts: G,
  {
    authorize,
    decodeErrors,
    signedIn,
    visitor
  }: ApiMiddleware<Decode, DecodeService, Authorize, AuthorizeService, SignIn, SignInService, Visitor, VisitorService>
) => {
  // The last middleware added runs first: who is calling, then whether they may, and only then what they sent.
  const group = <const Id extends Exclude<keyof ApiGroups, "open">>(id: Id) =>
    HttpApiGroup.make(id)
      .add(...endpointsOf<G[Id][number]>(contracts[id]))
      .middleware(decodeErrors)
      .middleware(authorize)
      .middleware(signedIn)
  return HttpApi.make("TutorApi").add(
    HttpApiGroup.make("open")
      .add(...endpointsOf<G["open"][number]>(contracts.open))
      .middleware(decodeErrors)
      .middleware(visitor),
    group("read"),
    group("write"),
    group("manage"),
    group("jobs"),
    group("transcripts")
  )
}
