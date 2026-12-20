/** Calls to the tutor's API: the address, the token, and the one error the screens explain. */
import { Effect, Layer, Option, Ref, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"
import { UnknownCheck, UnknownCourse, UnknownSkill } from "@tutor/domain"
import { Auth } from "./auth.ts"
import { APP_NAME, Server } from "./config.ts"

/** A call that gave no answer to show. The status is 0 when no response came back at all. */
export class ApiFailed extends Schema.TaggedError<ApiFailed, { readonly brand: unique symbol }>()("ApiFailed", {
  status: Schema.Int
}) {}

/** A course, skill or check the learner doesn't have reads as a page that isn't there. */
const isMissing = (error: unknown) =>
  error instanceof UnknownCourse || error instanceof UnknownSkill || error instanceof UnknownCheck

const statusOf = (error: unknown): number =>
  isMissing(error) ? 404 : HttpClientError.isHttpClientError(error) ? (error.response?.status ?? 0) : 0

export const asApiFailed = <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<A, ApiFailed, R> =>
  Effect.mapError(call, (error) => (error instanceof ApiFailed ? error : new ApiFailed({ status: statusOf(error) })))

/** The server answers, but not this route. */
export const notThereYet = (status: number) => status === 404 || status === 501

/** A signed-out app or an unknown course won't fix itself by trying again. */
export const isFinal = ({ status }: ApiFailed) => status === 401 || status === 403 || status === 404

/** How far this app's view of the database has got, so a read after its own write never lands on an older copy. */
const BOOKMARK_HEADER = "x-d1-bookmark"
const isBookmark = (value: string) => /^[0-9a-f]+(-[0-9a-f]+){1,7}$/i.test(value)

/**
 * The HttpClient every call goes through. It calls the tutor's server and no other, so the token and the bookmark
 * can't reach anyone else.
 */
export const layerTutorHttp = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function* () {
    const { origin } = yield* Server
    const auth = yield* Auth
    const newest = yield* Ref.make(Option.none<string>())
    const dress = Effect.fnUntraced(function* (request: HttpClientRequest.HttpClientRequest) {
      const token = yield* auth.token
      const bookmark = yield* Ref.get(newest)
      const named = HttpClientRequest.setHeader(request, "user-agent", APP_NAME)
      const signed = Option.isNone(token) ? named : HttpClientRequest.bearerToken(named, token.value)
      return Option.isNone(bookmark) ? signed : HttpClientRequest.setHeader(signed, BOOKMARK_HEADER, bookmark.value)
    })
    return (yield* HttpClient.HttpClient).pipe(
      HttpClient.mapRequestInput(HttpClientRequest.prependUrl(origin)),
      HttpClient.mapRequestEffect(dress),
      // Bookmarks sort from oldest to newest, and answers can arrive out of order.
      HttpClient.tap(({ headers }) => {
        const value = headers[BOOKMARK_HEADER]
        return value === undefined || !isBookmark(value)
          ? Effect.void
          : Ref.update(newest, (seen) => (Option.exists(seen, (it) => it >= value) ? seen : Option.some(value)))
      })
    )
  })
)

const call = (request: HttpClientRequest.HttpClientRequest) =>
  Effect.flatMap(HttpClient.HttpClient, (client) => HttpClient.filterStatusOk(client).execute(request))

type Call<A> = Effect.Effect<A, ApiFailed, HttpClient.HttpClient>

/** A JSON answer, decoded. */
export const jsonCall = <A, I>(schema: Schema.Codec<A, I>, request: HttpClientRequest.HttpClientRequest): Call<A> =>
  call(request).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)), asApiFailed)

/** A call whose answer says nothing beyond its status. */
export const voidCall = (request: HttpClientRequest.HttpClientRequest): Call<void> =>
  call(request).pipe(Effect.asVoid, asApiFailed)

export const get = (path: string) => HttpClientRequest.get(path)

export const send = (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) => {
  const request = HttpClientRequest.make(method)(path)
  return body === undefined ? request : HttpClientRequest.bodyJsonUnsafe(request, body)
}

/** One piece of an address, such as an id. */
export const id = encodeURIComponent
