import { Effect, Option, Redacted } from "effect"
import { HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"

/** A refusal from a route that isn't one of the typed API's: its name and what to do about it, never cached. */
export const problem = (status: number, error: string, message: string, headers: Record<string, string> = {}) =>
  HttpServerResponse.jsonUnsafe({ error, message }, { status, headers: { "cache-control": "no-store", ...headers } })

/** The address a request asked for. One that names no host is read against a made-up one. */
export const requestUrl = ({ originalUrl }: HttpServerRequest.HttpServerRequest) =>
  new URL(originalUrl, "https://tutor")

/** The form a request posts. A field that isn't there is empty, and so is every field of a form that can't be read. */
export const postedForm = Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
  Effect.map(
    Effect.orElseSucceed(request.urlParamsBody, () => UrlParams.empty),
    (params) => ({
      field: (name: string) => Option.getOrElse(UrlParams.getFirst(params, name), () => ""),
      all: (name: string) => UrlParams.getAll(params, name)
    })
  )
)

/** The token a request carries in its Authorization header. */
export const bearerOf = ({ headers }: HttpServerRequest.HttpServerRequest) =>
  Option.map(Option.fromNullishOr(/^Bearer\s+(\S+)\s*$/i.exec(headers.authorization ?? "")?.[1]), Redacted.make)

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * A browser sends the sign-in cookie from any site, so a call from another site is refused before the cookie counts.
 * `Sec-Fetch-Site` is the browser's own word, which no page can change. A sibling subdomain counts as another site too.
 * A call that could change something has to show it came from here, so one that says nothing is refused.
 */
export const isCrossSite = (request: HttpServerRequest.HttpServerRequest) => {
  const { headers, method } = request
  const site = headers["sec-fetch-site"]
  const { origin } = headers
  const sameOrigin = origin === requestUrl(request).origin
  // Our pages send no referrer, and then the browser gives a form's origin as "null".
  if (site === "same-origin") return origin !== undefined && origin !== "null" && !sameOrigin
  if (site !== undefined && site !== "none") return true
  return SAFE_METHODS.has(method) ? origin !== undefined && !sameOrigin : !sameOrigin
}
