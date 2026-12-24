import { Effect, Layer, Option } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"
import { AccountDirectory } from "@tutor/auth"
import { WorkerConfig } from "../config.ts"
import { checkEmailPage, errorPage, pageResponse, signInPage } from "../pages.ts"
import { EdgeLimiter, WebAccounts } from "../services.ts"
import { isLocalHost, isLocalStage } from "../site.ts"
import { DirectoryMiddleware } from "./d1Session.ts"
import { isCrossSite } from "./request.ts"
import { TurnstileVerifier } from "./turnstile.ts"

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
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

/** Where a link lands first when its learner asked for the EU: their data is placed there before any page reads it. */
const REGION_PATH = "/api/sign-in/region"
const inEuPath = (returnTo: string) => `${REGION_PATH}?${new URLSearchParams({ return_to: returnTo })}`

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
  { inEu, returnTo }: { readonly returnTo: string; readonly inEu: boolean },
  problem?: { readonly status: number; readonly message: string }
) {
  const { siteKey } = yield* TurnstileVerifier
  const shown = (yield* skipsCheck) ? Option.none() : Option.some(siteKey)
  return pageResponse(signInPage({ returnTo, inEu, siteKey: shown, error: problem?.message }), {
    status: problem?.status ?? 200,
    turnstile: Option.isSome(shown),
    ...(problem?.status === 429 ? { headers: new Headers({ "retry-after": "60" }) } : {})
  })
})

const showSignIn = Effect.flatMap(pageUrl, ({ searchParams }) =>
  signInForm({
    returnTo: safeReturn(searchParams.get("return_to") ?? "/"),
    inEu: searchParams.get("jurisdiction") === "e"
  })
)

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
  const asked = { returnTo: safeReturn(field("return_to")), inEu: field("jurisdiction") === "e" }
  const email = field("email")
  const ip = Option.fromNullishOr(request.headers["cf-connecting-ip"])
  const limiter = yield* EdgeLimiter
  if (!(yield* limiter.allow(`sign-in:${Option.getOrElse(ip, () => "unknown")}`))) {
    return yield* signInForm(asked, TOO_MANY)
  }
  const passed = (yield* skipsCheck) || (yield* (yield* TurnstileVerifier).verify(field("cf-turnstile-response"), ip))
  if (!passed) {
    return yield* signInForm(asked, { status: 400, message: "Please complete the check and try again." })
  }
  if (!EMAIL.test(email)) {
    return yield* signInForm(asked, { status: 400, message: "That doesn't look like an email address." })
  }
  if (!(yield* limiter.allowMail(email.toLowerCase()))) return yield* signInForm(asked, TOO_MANY)
  yield* (yield* WebAccounts).sendMagicLink({
    email,
    callbackPath: asked.inEu ? inEuPath(asked.returnTo) : asked.returnTo
  })
  return pageResponse(checkEmailPage())
})

/** Makes a new learner's store in the EU, then goes on to the page they asked for. One made before stays where it is. */
const placeInEu = Effect.gen(function* () {
  const returnTo = safeReturn((yield* pageUrl).searchParams.get("return_to") ?? "/")
  const user = yield* (yield* WebAccounts).currentUser
  if (Option.isSome(user)) {
    yield* (yield* AccountDirectory).ensureLearner({ userId: user.value.id, jurisdiction: "e" })
  }
  return HttpServerResponse.empty({ status: 303, headers: { location: returnTo, "cache-control": "no-store" } })
})

export const SignInRoutes = Layer.mergeAll(
  HttpRouter.add("GET", REGION_PATH, placeInEu).pipe(Layer.provide(DirectoryMiddleware.layer)),
  HttpRouter.add("GET", "/sign-in", showSignIn),
  HttpRouter.add("POST", "/sign-in", sendLink),
  HttpRouter.add(
    "*",
    "/auth/*",
    Effect.flatMap(WebAccounts, (accounts) => accounts.routes)
  )
)
