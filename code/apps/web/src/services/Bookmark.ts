import { Context, Effect, Layer, Option, Ref, Result } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"

/** Says how far this browser's view of D1 has got, so a read after its own write never lands on an older replica. */
export const BOOKMARK_HEADER = "x-d1-bookmark"

/** D1's bookmarks are dash-separated hex. The API Worker takes nothing else, so nothing else is kept or sent back. */
const isBookmark = (value: string) => /^[0-9a-f]+(-[0-9a-f]+){1,7}$/i.test(value)

/** Where a bookmark outlives a reload. The browser's `sessionStorage`, or nothing. */
export type BookmarkStorage = Pick<Storage, "getItem" | "setItem">

/** The newest D1 bookmark this tab has seen. */
export class Bookmark extends Context.Service<
  Bookmark,
  {
    readonly newest: Effect.Effect<Option.Option<string>>
    readonly saw: (bookmark: string) => Effect.Effect<void>
  }
>()("@tutor/web/services/Bookmark") {
  /**
   * Kept in memory, and in the tab's storage so a reload still reads its own writes. A browser can block storage, so
   * reaching for it may throw, and then memory alone does.
   */
  static readonly layer = (storage: () => BookmarkStorage) =>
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

/** Only a path on the page's own origin starts this way, so no other site or page is ever sent a bookmark. */
const isApiCall = (url: string) => url.startsWith("/api/")

/** The platform's HttpClient, carrying the bookmark on this app's `/api/*` calls and on nothing else. */
export const layerBookmarkedHttp = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function* () {
    const bookmark = yield* Bookmark
    return (yield* HttpClient.HttpClient).pipe(
      HttpClient.mapRequestEffect((request) =>
        isApiCall(request.url)
          ? Effect.map(
              bookmark.newest,
              Option.match({
                onNone: () => request,
                onSome: (value) => HttpClientRequest.setHeader(request, BOOKMARK_HEADER, value)
              })
            )
          : Effect.succeed(request)
      ),
      HttpClient.tap(({ headers, request }) => {
        const value = headers[BOOKMARK_HEADER]
        return value !== undefined && isApiCall(request.url) ? bookmark.saw(value) : Effect.void
      })
    )
  })
)
