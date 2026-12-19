import { Effect, Layer, Option } from "effect"
import { HttpRouter, HttpServerRequest, UrlParams } from "effect/http"
import { checkEmailPage, pageResponse, signInPage } from "../pages.ts"
import { WebAccounts } from "../services.ts"
import { isLocalHost } from "../site.ts"
import { TurnstileVerifier } from "./turnstile.ts"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Only a path on this site, so a sign-in link can't be aimed at another one. */
const safeReturn = (value: string) => (/^\/(?![/\\])/.test(value) ? value : "/")

const pageUrl = Effect.map(
  HttpServerRequest.HttpServerRequest,
  ({ originalUrl }) => new URL(originalUrl, "https://tutor")
)

const signInForm = Effect.fnUntraced(function* (returnTo: string, error?: string) {
  const { siteKey } = yield* TurnstileVerifier
  // A local `alchemy dev` page can't pass the check, so it has none.
  const shown = isLocalHost((yield* pageUrl).hostname) ? Option.none() : Option.some(siteKey)
  return pageResponse(signInPage({ returnTo, siteKey: shown, error }), { status: error === undefined ? 200 : 400 })
})

const showSignIn = Effect.flatMap(pageUrl, (url) => signInForm(safeReturn(url.searchParams.get("return_to") ?? "/")))

const sendLink = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  const form = yield* Effect.orElseSucceed(request.urlParamsBody, () => UrlParams.empty)
  const field = (name: string) => Option.getOrElse(UrlParams.getFirst(form, name), () => "").trim()
  const callbackPath = safeReturn(field("return_to"))
  const email = field("email")
  const turnstile = yield* TurnstileVerifier
  const ip = Option.fromNullishOr(request.headers["cf-connecting-ip"])
  const passed = isLocalHost((yield* pageUrl).hostname) || (yield* turnstile.verify(field("cf-turnstile-response"), ip))
  if (!passed) {
    return yield* signInForm(callbackPath, "Please complete the check and try again.")
  }
  if (!EMAIL.test(email)) return yield* signInForm(callbackPath, "That doesn't look like an email address.")
  yield* (yield* WebAccounts).sendMagicLink({ email, callbackPath })
  return pageResponse(checkEmailPage())
})

export const SignInRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/sign-in", showSignIn),
  HttpRouter.add("POST", "/sign-in", sendLink),
  HttpRouter.add(
    "*",
    "/auth/*",
    Effect.flatMap(WebAccounts, (accounts) => accounts.routes)
  )
)
