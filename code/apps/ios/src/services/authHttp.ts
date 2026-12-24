/**
 * The one HttpClient every screen uses. On a phone there is no page origin
 * and no cookie, so it adds both halves of what a browser does for free:
 * the API's origin before a `/api/…` path, and the bearer token. It also
 * carries D1's bookmark, so a read after the app's own write never lands on
 * an older replica, and turns a 401 into a sign-out the app can show.
 */
import { Bookmark, bookmarked } from "@tutor/client/bookmark"
import { Context, Effect, Layer, Option } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { SITE_ORIGIN } from "../routes.ts"
import { Auth, Network } from "./auth.ts"

/** Where the API Worker answers. A staging build or a test points it elsewhere. */
export const ApiOrigin = Context.Reference<string>("@tutor/ios/services/authHttp/ApiOrigin", {
  defaultValue: () => SITE_ORIGIN
})

/** A path the API answers, which gets the origin, the token and the bookmark. Sign-in's own paths get the origin only. */
const isApiPath = (path: string) => path.startsWith("/api/")
const isOwnPath = (path: string) => /^\/(api|auth|oauth)(\/|$)/.test(path)

/** The path of a URL on the API's origin, or none for any other site. */
const ownPath = (origin: string, url: string): Option.Option<string> =>
  url.startsWith("/")
    ? Option.some(url)
    : url.startsWith(`${origin}/`)
      ? Option.some(url.slice(origin.length))
      : Option.none()

/**
 * The platform's HttpClient, as the API's client: the origin before its
 * paths, the bearer and the bookmark on `/api/…` calls and nowhere else, the
 * bookmark it answers with kept, every answer or silence reported to the
 * network signal, and a 401 from `/api/…` signing the app out, unless the
 * call went with another token than the app holds.
 */
export const layerAuthenticatedHttp: Layer.Layer<
  HttpClient.HttpClient,
  never,
  HttpClient.HttpClient | Auth | Bookmark | Network
> = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function* () {
    const platform = yield* HttpClient.HttpClient
    const auth = yield* Auth
    const network = yield* Network
    const origin = yield* ApiOrigin
    const isApiCall = (url: string) => Option.exists(ownPath(origin, url), isApiPath)
    const prepared = (request: HttpClientRequest.HttpClientRequest) =>
      Effect.gen(function* () {
        const path = ownPath(origin, request.url)
        if (Option.isNone(path) || !isOwnPath(path.value)) return request
        const absolute = request.url.startsWith("/") ? HttpClientRequest.prependUrl(request, origin) : request
        if (!isApiPath(path.value)) return absolute
        const token = yield* auth.bearer
        return Option.isSome(token) ? HttpClientRequest.bearerToken(absolute, token.value) : absolute
      })
    const signed = platform.pipe(
      HttpClient.mapRequestEffect(prepared),
      HttpClient.tap((response) =>
        Effect.gen(function* () {
          network.set(true)
          if (response.status !== 401 || !isApiCall(response.request.url)) return
          const held = yield* auth.bearer
          const sent = response.request.headers["authorization"]
          if (Option.exists(held, (token) => sent === `Bearer ${token}`)) yield* auth.expire
        })
      ),
      // No answer at all: the phone is offline, or the API is out of reach.
      HttpClient.tapError((error) =>
        Effect.sync(() => {
          if (error._tag === "HttpClientError" && error.reason._tag === "TransportError") network.set(false)
        })
      )
    )
    return yield* bookmarked(signed, isApiCall)
  })
)

/** Everything the authenticated client stands on, but the platform's own HttpClient. */
export const layerAuthenticated = (platform: Layer.Layer<HttpClient.HttpClient>) =>
  layerAuthenticatedHttp.pipe(Layer.provide(Layer.mergeAll(platform, Bookmark.layer())))
