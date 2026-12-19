import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { HttpClient } from "effect/http"
import { ApiClient } from "../src/services/apiClient.ts"
import { Bookmark, BOOKMARK_HEADER, type BookmarkStorage, layerBookmarkedHttp } from "../src/services/Bookmark.ts"
import { answersFor, fakeApi } from "./support/api.ts"

const storage = (seed: Record<string, string> = {}): BookmarkStorage & { readonly kept: Record<string, string> } => ({
  kept: seed,
  getItem: (key) => seed[key] ?? null,
  setItem: (key, value) => void (seed[key] = value)
})

/** An API whose answers carry these bookmarks in turn. */
const setup = (bookmarks: Array<string | undefined>, store: () => BookmarkStorage = () => storage()) => {
  const api = fakeApi((url) => {
    const answer = answersFor("ada@example.com")(url)
    const bookmark = bookmarks.shift()
    if (bookmark !== undefined) answer.headers.set(BOOKMARK_HEADER, bookmark)
    return answer
  })
  const layer = ApiClient.layer.pipe(
    Layer.provideMerge(layerBookmarkedHttp),
    Layer.provide(api.layer),
    Layer.provideMerge(Bookmark.layer(store))
  )
  return { layer, sent: () => api.requests.map(({ headers }) => headers[BOOKMARK_HEADER]) }
}

describe("the D1 bookmark in the API client", () => {
  it.effect("sends back the newest one it was given, on the next call", () => {
    const { layer, sent } = setup(["0002", "0003", undefined])
    return Effect.gen(function* () {
      const client = yield* ApiClient
      for (let i = 0; i < 4; i++) yield* client.read.list_courses()
      expect(sent()).toEqual([undefined, "0002", "0003", "0003"])
    }).pipe(Effect.provide(layer))
  })

  it.effect("never goes back to an older one when answers arrive out of order", () => {
    const { layer, sent } = setup(["0005", "0004"])
    return Effect.gen(function* () {
      const client = yield* ApiClient
      for (let i = 0; i < 3; i++) yield* client.read.list_courses()
      expect(sent()).toEqual([undefined, "0005", "0005"])
    }).pipe(Effect.provide(layer))
  })

  it.effect("goes only to this origin's /api, and is taken only from there", () => {
    const { layer, sent } = setup(["0001", "0009", "0009", "0009"])
    return Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      for (const url of ["/api/me", "/sign-in", "/apiary", "https://evil.test/api/me", "/api/me"]) yield* http.get(url)
      expect(sent()).toEqual([undefined, undefined, undefined, undefined, "0001"])
    }).pipe(Effect.provide(layer))
  })

  it.effect("outlives a reload in the tab's storage", () => {
    const tab = storage()
    const before = setup(["0007"], () => tab)
    const after = setup([], () => tab)
    return Effect.gen(function* () {
      yield* Effect.flatMap(ApiClient, (client) => client.read.list_courses()).pipe(Effect.provide(before.layer))
      expect(tab.kept).toEqual({ [BOOKMARK_HEADER]: "0007" })
      yield* Effect.flatMap(ApiClient, (client) => client.read.list_courses()).pipe(Effect.provide(after.layer))
      expect(after.sent()).toEqual(["0007"])
    })
  })

  it.effect("works from memory when the browser blocks storage", () => {
    const { layer, sent } = setup(["0001"], () => {
      throw new Error("SecurityError")
    })
    return Effect.gen(function* () {
      const client = yield* ApiClient
      yield* client.read.list_courses()
      yield* client.read.list_courses()
      expect(sent()).toEqual([undefined, "0001"])
      expect(yield* (yield* Bookmark).newest).toEqual(Option.some("0001"))
    }).pipe(Effect.provide(layer))
  })
})
