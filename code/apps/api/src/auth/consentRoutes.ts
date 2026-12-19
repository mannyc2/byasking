import { Effect, Layer, Option } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"
import type { Principal } from "@tutor/core"
import { consentPage, errorPage, pageResponse } from "../pages.ts"
import { WebAccounts } from "../services.ts"
import { AccountDirectory } from "../v3Bridge.ts"
import { CsrfService } from "./csrf.ts"
import { type ConsentRefused, GRANTABLE, isGrantable, OAuthServer } from "./oauthServer.ts"

const agentOf = ({ id, name }: { readonly id: string; readonly name: string }): Principal["agent"] => {
  const text = `${id} ${name}`.toLowerCase()
  if (text.includes("claude.ai") || text.includes("anthropic.com")) return "claude_ai"
  if (text.includes("claude code")) return "claude_code"
  if (text.includes("cursor")) return "cursor"
  if (text.includes("chatgpt") || text.includes("openai.com")) return "chatgpt"
  return "other"
}

const refused = ({ reason, redirectTo }: ConsentRefused) =>
  Option.match(redirectTo, {
    onSome: (location) => HttpServerResponse.redirect(location),
    onNone: () => pageResponse(errorPage(reason), { status: 400 })
  })

const redirectWith = (headers: globalThis.Headers) => HttpServerResponse.fromWeb(new Response(null, { status: 302, headers }))

const webRequest = Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => Effect.orDie(HttpServerRequest.toWeb(request)))

/** The consent page, or the sign-in page first. */
const showConsent = Effect.gen(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest
  const user = yield* (yield* WebAccounts).currentUser
  if (Option.isNone(user)) {
    return HttpServerResponse.redirect(`/sign-in?${new URLSearchParams({ return_to: request.url })}`)
  }
  const { facts, handle, headers } = yield* (yield* OAuthServer).beginConsent(yield* webRequest)
  const csrf = yield* (yield* CsrfService).sign(handle, user.value.id)
  const asked = facts.scope.filter(isGrantable)
  return pageResponse(
    consentPage({ ...facts, scope: asked.length > 0 ? asked : GRANTABLE }, { handle, csrf, email: user.value.email }),
    { headers }
  )
}).pipe(Effect.catchTag("ConsentRefused", (error) => Effect.succeed(refused(error))))

/** The learner's answer on that page. */
const answerConsent = Effect.gen(function*() {
  const request = yield* webRequest
  const form = yield* HttpServerRequest.HttpServerRequest.pipe(
    Effect.flatMap((body) => body.urlParamsBody),
    Effect.orElseSucceed(() => UrlParams.empty)
  )
  const field = (name: string) => Option.getOrElse(UrlParams.getFirst(form, name), () => "")
  const handle = field("handle")
  const user = yield* (yield* WebAccounts).currentUser
  if (Option.isNone(user) || !(yield* (yield* CsrfService).verify(handle, user.value.id, field("csrf")))) {
    return pageResponse(
      errorPage("This page expired or belongs to another sign-in. Start connecting again from your app."),
      { status: 400 }
    )
  }
  const oauth = yield* OAuthServer
  if (field("decision") !== "approve") return redirectWith(yield* oauth.denyConsent(request, handle))

  // The grant carries the learner's id, so no later MCP call has to look the account up.
  const { jurisdiction, learnerId } = yield* (yield* AccountDirectory).ensureLearner(user.value)
  const chosen = UrlParams.getAll(form, "scope").filter(isGrantable)
  return redirectWith(yield* oauth.approveConsent(request, handle, {
    userId: user.value.id,
    scopes: chosen.length > 0 ? chosen : ["tutor:read"],
    props: (client) => ({ learnerId, jurisdiction, agent: agentOf(client) })
  }))
}).pipe(Effect.catchTag("ConsentRefused", (error) => Effect.succeed(refused(error))))

export const ConsentRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/authorize", showConsent),
  HttpRouter.add("POST", "/authorize", answerConsent)
)
