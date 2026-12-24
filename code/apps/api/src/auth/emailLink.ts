import { DateTime, Duration, Effect, Layer, Option, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpRouter, HttpServerRequest } from "effect/http"
import { hashToken } from "@tutor/auth"
import { Jurisdiction, Scope } from "@tutor/core"
import { APP_CALLBACK, EMAIL_LINK_PATH, EMAIL_OPEN_PATH, EMAIL_TOKEN_PATH } from "@tutor/core/emailLink"
import { LearnerId } from "@tutor/domain"
import { errorPage, openAppPage, pageResponse } from "../pages.ts"
import { EdgeLimiter, WebAccounts } from "../services.ts"
import { form, handToken, neverCached, oauthError, param, scopesAsked } from "./appGrant.ts"
import { DirectoryMiddleware, learnerOf } from "./d1Session.ts"
import { OAuthPlatform } from "./oauthServer.ts"
import { EMAIL, safeReturn } from "./signInRoutes.ts"
import { WebSessions } from "./stepUp.ts"

/** How long an app may take from asking for the mail to trading its code, which is as long as the link works. */
const TTL_SECONDS = Duration.toSeconds(Duration.minutes(10))
/** A session's start may be kept to the second, so one begun in the same second as the request still counts. */
const CLOCK_GRAIN_MS = 1000

const EmailGrant = Schema.Struct({
  email: Schema.String,
  scopes: Schema.Array(Scope),
  returnTo: Schema.String,
  askedAt: Schema.Int,
  /** Set once the link was opened: who it signed in, and the hash of the code handed to the app. */
  opened: Schema.NullOr(
    Schema.Struct({
      learner: Schema.Struct({ learnerId: LearnerId, jurisdiction: Jurisdiction }),
      codeHash: Schema.String
    })
  )
})
type EmailGrant = typeof EmailGrant.Type
const GrantJson = Schema.fromJsonString(EmailGrant)
const decodeGrant = Schema.decodeUnknownOption(GrantJson)
const encodeGrant = Schema.encodeSync(GrantJson)

const newSecret = Effect.gen(function* () {
  return Base64Url.encode(yield* (yield* SecureRandom.SecureRandom).randomBytes(32))
})

/** Grants waiting for their link, kept under the hash of the request, which only the app has. */
const grants = Effect.gen(function* () {
  const { kv } = yield* OAuthPlatform
  const nowMs = DateTime.toEpochMillis(yield* DateTime.now)
  const keyOf = (hash: string) => `email:link:${hash}`
  const left = ({ askedAt }: EmailGrant) => askedAt + TTL_SECONDS * 1000 - nowMs
  return {
    nowMs,
    find: (hash: string) =>
      Effect.map(kv.get(keyOf(hash)), (raw) =>
        raw === null ? Option.none() : Option.filter(decodeGrant(raw), (grant) => left(grant) > 0)
      ),
    save: (hash: string, grant: EmailGrant) =>
      kv.put(keyOf(hash), encodeGrant(grant), { expirationTtl: Math.max(60, Math.ceil(left(grant) / 1000)) }),
    forget: (hash: string) => kv.delete(keyOf(hash))
  }
})

/**
 * POST /oauth/email/link: an app asks for a sign-in mail. An app can't show the page's Turnstile check, so the tight
 * mail limit counts here by where the call came from as well as by inbox, and no other site's page may make it.
 */
const ask = Effect.gen(function* () {
  const { headers } = yield* HttpServerRequest.HttpServerRequest
  const site = headers["sec-fetch-site"]
  if (site !== undefined && site !== "same-origin" && site !== "none") return oauthError("access_denied", {}, 403)
  const body = yield* form
  const email = param(body, "email").trim()
  const scopes = scopesAsked(param(body, "scope"))
  if (Option.isNone(scopes)) return oauthError("invalid_scope")
  if (!EMAIL.test(email)) return oauthError("invalid_request")
  const limiter = yield* EdgeLimiter
  const from = headers["cf-connecting-ip"] ?? "unknown"
  const allowed = (yield* limiter.allowMail(`from:${from}`)) && (yield* limiter.allowMail(email.toLowerCase()))
  if (!allowed) return oauthError("slow_down", {}, 429)

  const waiting = yield* grants
  const request = yield* newSecret
  const hash = yield* hashToken(request)
  const returnTo = safeReturn(param(body, "return_to"))
  yield* waiting.save(hash, { email, scopes: scopes.value, returnTo, askedAt: waiting.nowMs, opened: null })
  yield* (yield* WebAccounts).sendMagicLink({ email, callbackPath: `${EMAIL_OPEN_PATH}?link=${hash}` })
  return neverCached({ request, expires_in: TTL_SECONDS })
})

const spent = (status: number) =>
  pageResponse(errorPage("That link has run out or was used already. Ask for a new one in the app."), { status })

/**
 * GET /oauth/email/open: the link in the mail, once it signed this browser in. The session has to have begun after the
 * app asked, and as the address it asked for: that is what shows the mail was opened, and not just this address.
 */
const open = Effect.gen(function* () {
  const { originalUrl } = yield* HttpServerRequest.HttpServerRequest
  const hash = new URL(originalUrl, "https://tutor").searchParams.get("link") ?? ""
  const user = yield* (yield* WebAccounts).currentUser
  const startedAt = yield* (yield* WebSessions).startedAt
  const waiting = yield* grants
  const found = yield* waiting.find(hash)
  if (Option.isNone(found) || Option.isNone(user)) return spent(400)
  const grant = found.value
  const byThisLink =
    user.value.email.toLowerCase() === grant.email.toLowerCase() &&
    Option.exists(startedAt, (at) => DateTime.toEpochMillis(at) >= grant.askedAt - CLOCK_GRAIN_MS)
  if (!byThisLink) return spent(403)
  const { jurisdiction, learnerId } = yield* learnerOf(user.value)
  const code = yield* newSecret
  const opened = { learner: { learnerId, jurisdiction }, codeHash: yield* hashToken(code) }
  yield* waiting.save(hash, { ...grant, opened })
  return pageResponse(openAppPage(`${APP_CALLBACK}?${new URLSearchParams({ code, return_to: grant.returnTo })}`))
})

/** POST /oauth/email/token: the app trades its request and the code it was handed for a token, once. */
const trade = Effect.gen(function* () {
  const body = yield* form
  const waiting = yield* grants
  const hash = yield* hashToken(param(body, "request"))
  const found = yield* waiting.find(hash)
  if (Option.isNone(found)) return oauthError("invalid_grant")
  const { opened, scopes } = found.value
  if (opened === null || (yield* hashToken(param(body, "code"))) !== opened.codeHash) return oauthError("invalid_grant")
  // Gone before the token exists, so the code can't be used twice.
  yield* waiting.forget(hash)
  return yield* handToken(opened.learner, { name: "Phone sign-in", scopes })
})

/** Signing an app in by emailed link, over the OAuth store's key-value table. */
export const EmailLinkRoutes = Layer.mergeAll(
  HttpRouter.add("POST", EMAIL_LINK_PATH, ask),
  HttpRouter.add("GET", EMAIL_OPEN_PATH, open).pipe(Layer.provide(DirectoryMiddleware.layer)),
  HttpRouter.add("POST", EMAIL_TOKEN_PATH, trade)
)
