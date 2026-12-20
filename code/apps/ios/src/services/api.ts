/**
 * The API, as the screens call it: the typed client for the routes that are
 * a contract in `@tutor/core`, and plain JSON calls for the rest. Every call
 * goes through the authenticated HttpClient, which adds the origin and the
 * token, so paths here are the web app's own `/api/…` paths.
 */
import { TutorApi } from "@tutor/core/api"
import { UnknownCheck, UnknownCourse, UnknownSkill } from "@tutor/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"
import * as HttpApiClient from "effect/http-api/HttpApiClient"

/** A call to the API that gave no answer to show. The status is 0 when no response came back at all. */
export class ApiFailed extends Schema.TaggedError<ApiFailed, { readonly brand: unique symbol }>()("ApiFailed", {
  status: Schema.Int
}) {}

/** A course, skill or check the learner doesn't have reads as a screen that isn't there. */
const isMissing = (error: unknown) =>
  error instanceof UnknownCourse || error instanceof UnknownSkill || error instanceof UnknownCheck

const statusOf = (error: unknown): number =>
  isMissing(error) ? 404 : HttpClientError.isHttpClientError(error) ? (error.response?.status ?? 0) : 0

/** Turns any failed call into the one error the screens explain. */
export const asApiFailed = <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<A, ApiFailed, R> =>
  Effect.mapError(call, (error) => new ApiFailed({ status: statusOf(error) }))

/** No answer came back: the phone is offline or the API is out of reach. */
export const isOffline = (error: ApiFailed) => error.status === 0

/** The typed client for the API Worker's /api. The authenticated HttpClient puts it on the API's origin. */
export class ApiClient extends Context.Service<ApiClient, HttpApiClient.ForApi<typeof TutorApi>>()(
  "@tutor/ios/services/api/ApiClient"
) {
  static readonly layer = Layer.effect(ApiClient, HttpApiClient.make(TutorApi))
}

const call = (request: HttpClientRequest.HttpClientRequest) =>
  Effect.flatMap(HttpClient.HttpClient, (client) => HttpClient.filterStatusOk(client).execute(request))

/** A JSON answer, decoded. */
export const jsonCall = <A, I>(
  schema: Schema.Codec<A, I>,
  request: HttpClientRequest.HttpClientRequest
): Effect.Effect<A, ApiFailed, HttpClient.HttpClient> =>
  call(request).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)), asApiFailed)

/** A call whose answer says nothing beyond its status. */
export const voidCall = (
  request: HttpClientRequest.HttpClientRequest
): Effect.Effect<void, ApiFailed, HttpClient.HttpClient> => call(request).pipe(Effect.asVoid, asApiFailed)

export const get = (path: string) => HttpClientRequest.get(path)

/** A write with a JSON body. */
export const send = (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) => {
  const request = HttpClientRequest.make(method)(path)
  return body === undefined ? request : HttpClientRequest.bodyJsonUnsafe(request, body)
}

/** The server answers, but not this route yet: another lane adds it. */
export const notThereYet = (status: number) => status === 404 || status === 501

/** A fetcher or handler that runs on the HttpClient its Layer was built with, so a query's Layer asks for it once. */
export const onHttp = <Args extends ReadonlyArray<unknown>, A, E>(
  f: (...args: Args) => Effect.Effect<A, E, HttpClient.HttpClient>
) =>
  Effect.map(
    HttpClient.HttpClient,
    (http) =>
      (...args: Args) =>
        Effect.provideService(f(...args), HttpClient.HttpClient, http)
  )
