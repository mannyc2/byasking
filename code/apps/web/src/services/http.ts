import { Effect, type Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { type ApiFailed, asApiFailed } from "./apiClient.ts"

/**
 * Calls to API routes the typed client doesn't have yet: the settings, catalogue and reader routes that Wave 3's
 * other lanes add. Once a route is a contract in `@tutor/core`, its call moves to `ApiClient`.
 */
const call = (request: HttpClientRequest.HttpClientRequest) =>
  Effect.flatMap(HttpClient.HttpClient, (client) => HttpClient.filterStatusOk(client).execute(request))

/** A JSON answer, decoded. */
export const jsonCall = <A, I>(
  schema: Schema.Codec<A, I>,
  request: HttpClientRequest.HttpClientRequest
): Effect.Effect<A, ApiFailed, HttpClient.HttpClient> =>
  call(request).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)), asApiFailed)

/** A text answer as it came, such as a file to save. */
export const textCall = (
  request: HttpClientRequest.HttpClientRequest
): Effect.Effect<string, ApiFailed, HttpClient.HttpClient> =>
  call(request).pipe(
    Effect.flatMap((response) => response.text),
    asApiFailed
  )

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

/** The server answers, but not this route yet: another Wave 3 lane adds it. */
export const notThereYet = (status: number) => status === 404 || status === 501
