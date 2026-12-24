/** How every call reaches the tutor's API: its address, the token, and how far the reads have got. */
import { Effect, Layer, Option, Ref } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { Auth } from "./auth.ts"
import { APP_NAME, Server } from "./config.ts"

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
