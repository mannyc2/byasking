import { Context, Effect, Layer, Schema } from "effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import { HttpClientError } from "effect/http"
import { TutorApi } from "@tutor/core/api"
import { UnknownCourse } from "@tutor/domain"

/** A call to the API that gave no answer to show. The status is 0 when no response came back at all. */
export class ApiFailed extends Schema.TaggedError<ApiFailed, { readonly brand: unique symbol }>()("ApiFailed", {
  status: Schema.Int
}) {}

const statusOf = (error: unknown): number =>
  error instanceof UnknownCourse ? 404 : HttpClientError.isHttpClientError(error) ? (error.response?.status ?? 0) : 0

/** Turns any failed call into the one error the pages explain. */
export const asApiFailed = <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<A, ApiFailed, R> =>
  Effect.mapError(call, (error) => new ApiFailed({ status: statusOf(error) }))

/** The typed client for the API Worker's /api, on the page's own origin. */
export class ApiClient extends Context.Service<ApiClient, HttpApiClient.ForApi<typeof TutorApi>>()(
  "@tutor/web/services/apiClient"
) {
  static readonly layer = Layer.effect(ApiClient, HttpApiClient.make(TutorApi))
}
