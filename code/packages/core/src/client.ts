/**
 * The API as our own apps call it. Each app gives this its HttpClient, which says where the API is and who is calling,
 * and every failed call becomes the one error its screens explain.
 */
import { Context, Effect, Layer, Predicate, Schema } from "effect"
// lint-allow no-core-adapters: reads the status off a call that failed, and makes no call itself
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import { failureStatuses } from "@tutor/capability"
import { TutorApi } from "./api.ts"

/** The typed client for the API Worker's /api. */
export class ApiClient extends Context.Service<ApiClient, HttpApiClient.ForApi<typeof TutorApi>>()(
  "@tutor/core/client/ApiClient"
) {
  static readonly layer = Layer.effect(ApiClient, HttpApiClient.make(TutorApi))
}

/** A call to the API that gave no answer to show. */
export class ApiFailed extends Schema.TaggedError<ApiFailed, { readonly brand: unique symbol }>()("ApiFailed", {
  /** The HTTP status, or 0 when no response came back at all. */
  status: Schema.Int,
  /** The failure's tag, when the API named one: `UnknownCourse`, `StepUpRequired`. */
  reason: Schema.optional(Schema.String)
}) {}

export const isApiFailed = Schema.is(ApiFailed)

let statuses: ReadonlyMap<string, number> | undefined
/** Each declared failure's status, worked out when the first call fails. */
const declaredStatus = (tag: string) => (statuses ??= failureStatuses(TutorApi)).get(tag)

const failedAs = (error: unknown): ApiFailed => {
  if (isApiFailed(error)) return error
  if (HttpClientError.isHttpClientError(error)) return new ApiFailed({ status: error.response?.status ?? 0 })
  const reason = Predicate.hasProperty(error, "_tag") && Predicate.isString(error._tag) ? error._tag : ""
  const status = declaredStatus(reason)
  return status === undefined ? new ApiFailed({ status: 0 }) : new ApiFailed({ status, reason })
}

/** Turns any failed call into the one error the screens explain. */
export const asApiFailed = <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<A, ApiFailed, R> =>
  Effect.mapError(call, failedAs)

/** The write needs a sign-in from the last few minutes, and this one is older. */
export const needsFreshSignIn = ({ reason }: ApiFailed) => reason === "StepUpRequired"
