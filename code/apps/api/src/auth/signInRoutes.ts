import { Effect, Layer, Option } from "effect"
import { HttpRouter, HttpServerRequest, UrlParams } from "effect/http"
import { WorkerConfig } from "../config.ts"
import { checkEmailPage, errorPage, pageResponse, signInPage } from "../pages.ts"
import { EdgeLimiter, WebAccounts } from "../services.ts"
import { isLocalHost, isLocalStage } from "../site.ts"
import { isCrossSite } from "./middleware.ts"
import { TurnstileVerifier } from "./turnstile.ts"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** Browsers drop these from a URL, so `/<tab>/evil.example` would open `//evil.example`. */
// oxlint-disable-next-line no-control-regex -- control characters are what it looks for
const CONTROL = /[\u0000-\u001f\u007f]/
const OTHER_SITE = /^[/\\]{2}/
const OWN_SITE = "https://tutor.invalid"

/** Only a path on this site, so a sign-in link can't be aimed at another one. */
export const safeReturn = (value: string) => {
  if (!value.startsWith("/") || OTHER_SITE.test(value) || CONTROL.test(value)) return "/"
  const { hash, origin, pathname, search } = new URL(value, OWN_SITE)
  // Resolving dots can leave two slashes in front: `/.//evil.example` is the path `//evil.example`.
  return origin === OWN_SITE && !OTHER_SITE.test(pathname) ? `${pathname}${search}${hash}` : "/"
}

const pageUrl = Effect.map(
  HttpServerRequest.HttpServerRequest,
  ({ originalUrl }) => new URL(originalUrl, "https://tutor")
)

/** A local `alchemy dev` page can't pass the check. The host alone doesn't say so: a client picks its Host header. */
const skipsCheck = Effect.gen(function* () {
  const { stage } = yield* WorkerConfig
  return isLocalStage(stage) && isLocalHost((yield* pageUrl).hostname)
})

const signInForm = Effect.fnUntraced(function* (
  returnTo: string,
  problem?: { readonly status: number; readonly message: string }
) {
  const { siteKey } = yield* TurnstileVerifier
  const shown = (yield* skipsCheck) ? Option.none() : Option.some(siteKey)
  return pageResponse(signInPage({ returnTo, siteKey: shown, error: problem?.message }), {
    status: problem?.status ?? 200,
    turnstile: Option.isSome(shown),
    ...(problem?.status === 429 ? { headers: new Headers({ "retry-after": "60" }) } : {})
  })
})

const showSignIn = Effect.flatMap(pageUrl, (url) => signInForm(safeReturn(url.searchParams.get("return_to") ?? "/")))

const TOO_MANY = { status: 429, message: "Too many tries. Wait a minute and try again." }

const sendLink = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (isCrossSite(request)) {
    return pageResponse(errorPage("This form wasn't sent from the tutor's own sign-in page. Open it and try again."), {
      status: 403
    })
  }
  const form = yield* Effect.orElseSucceed(request.urlParamsBody, () => UrlParams.empty)
  const field = (name: string) => Option.getOrElse(UrlParams.getFirst(form, name), () => "").trim()
  const callbackPath = safeReturn(field("return_to"))
  const email = field("email")
  const ip = Option.fromNullishOr(request.headers["cf-connecting-ip"])
  const limiter = yield* EdgeLimiter
  if (!(yield* limiter.allow(`sign-in:${Option.getOrElse(ip, () => "unknown")}`))) {
    return yield* signInForm(callbackPath, TOO_MANY)
  }
  const passed = (yield* skipsCheck) || (yield* (yield* TurnstileVerifier).verify(field("cf-turnstile-response"), ip))
  if (!passed) {
    return yield* signInForm(callbackPath, { status: 400, message: "Please complete the check and try again." })
  }
  if (!EMAIL.test(email)) {
    return yield* signInForm(callbackPath, { status: 400, message: "That doesn't look like an email address." })
  }
  if (!(yield* limiter.allowMail(email.toLowerCase()))) return yield* signInForm(callbackPath, TOO_MANY)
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
