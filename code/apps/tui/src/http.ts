/** How every call reaches the tutor's API: its address, the token, and how far the reads have got. */
import { Bookmark, bookmarked } from "@tutor/client/bookmark"
import { Effect, Layer, Option } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { Auth } from "./auth.ts"
import { APP_NAME, Server } from "./config.ts"

/**
 * The HttpClient every call goes through. It calls the tutor's server and no other, so the token and the bookmark
 * can't reach anyone else.
 */
export const layerTutorHttp = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function* () {
    const { origin } = yield* Server
    const auth = yield* Auth
    const dress = Effect.fnUntraced(function* (request: HttpClientRequest.HttpClientRequest) {
      const token = yield* auth.token
      const named = HttpClientRequest.setHeader(request, "user-agent", APP_NAME)
      return Option.isNone(token) ? named : HttpClientRequest.bearerToken(named, token.value)
    })
    const dressed = (yield* HttpClient.HttpClient).pipe(
      HttpClient.mapRequestInput(HttpClientRequest.prependUrl(origin)),
      HttpClient.mapRequestEffect(dress)
    )
    return yield* bookmarked(dressed, () => true)
  })
).pipe(Layer.provide(Bookmark.layer()))
