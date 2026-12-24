/** How far this app's view of D1 has got, so a read after its own write never lands on an older replica. */
import { Context, Effect, Layer, Option, Ref, Result } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"

/** What the API Worker reads it from and answers with it in. */
export const BOOKMARK_HEADER = "x-d1-bookmark"

/** D1's bookmarks are dash-separated hex. The API Worker takes nothing else, so nothing else is kept or sent back. */
const isBookmark = (value: string) => /^[0-9a-f]+(-[0-9a-f]+){1,7}$/i.test(value)

/** Where a bookmark outlives the app, such as a browser tab's `sessionStorage`. */
export interface BookmarkStorage {
  readonly getItem: (key: string) => string | null
  readonly setItem: (key: string, value: string) => void
}

const nowhere: BookmarkStorage = { getItem: () => null, setItem: () => {} }

/** The newest D1 bookmark this app has seen. */
export class Bookmark extends Context.Service<
  Bookmark,
  {
    readonly newest: Effect.Effect<Option.Option<string>>
    readonly saw: (bookmark: string) => Effect.Effect<void>
  }
>()("@tutor/client/bookmark") {
  /**
   * Kept in memory, and in `storage` if there is one, so a reloaded page still reads its own writes. A browser can
   * block storage, so reaching for it may throw, and then memory alone does.
   */
  static readonly layer = (storage: () => BookmarkStorage = () => nowhere) =>
    Layer.effect(
      Bookmark,
      Effect.gen(function* () {
        const saved = yield* Effect.sync(() => Result.try(() => storage().getItem(BOOKMARK_HEADER)))
        const newest = yield* Ref.make(
          Result.getSuccess(saved).pipe(Option.flatMap(Option.fromNullishOr), Option.filter(isBookmark))
        )
        return {
          newest: Ref.get(newest),
          saw: Effect.fn("Bookmark.saw")(function* (bookmark) {
            if (!isBookmark(bookmark)) return
            // Bookmarks sort from oldest to newest, and answers can arrive out of order.
            const moved = yield* Ref.modify(newest, (current) =>
              Option.exists(current, (seen) => seen >= bookmark) ? [false, current] : [true, Option.some(bookmark)]
            )
            if (moved) yield* Effect.sync(() => Result.try(() => storage().setItem(BOOKMARK_HEADER, bookmark)))
          })
        }
      })
    )
}

/** An HttpClient that carries the bookmark on the API's calls, the ones `isApiCall` knows, and on nothing else. */
export const bookmarked = Effect.fnUntraced(function* (
  client: HttpClient.HttpClient,
  isApiCall: (url: string) => boolean
) {
  const { newest, saw } = yield* Bookmark
  return client.pipe(
    HttpClient.mapRequestEffect((request) =>
      isApiCall(request.url)
        ? Effect.map(
            newest,
            Option.match({
              onNone: () => request,
              onSome: (value) => HttpClientRequest.setHeader(request, BOOKMARK_HEADER, value)
            })
          )
        : Effect.succeed(request)
    ),
    HttpClient.tap(({ headers, request }) => {
      const value = headers[BOOKMARK_HEADER]
      return value !== undefined && isApiCall(request.url) ? saw(value) : Effect.void
    })
  )
})
