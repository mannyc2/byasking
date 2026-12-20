import { Effect, Layer, Option } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"
import type { Principal } from "@tutor/core"
import { consentPage, errorPage, pageResponse } from "../pages.ts"
import { WebAccounts } from "../services.ts"
import { CsrfService } from "./csrf.ts"
import { learnerOf } from "./d1Session.ts"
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

const redirectWith = (headers: globalThis.Headers) =>
  HttpServerResponse.fromWeb(new Response(null, { status: 302, headers }))

const webRequest = Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
  Effect.orDie(HttpServerRequest.toWeb(request))
)

/** The consent page, or the sign-in page first. */
const showConsent = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  const user = yield* (yield* WebAccounts).currentUser
  if (Option.isNone(user)) {
    return HttpServerResponse.redirect(`/sign-in?${new URLSearchParams({ return_to: request.url })}`)
  }
  const { facts, handle, headers } = yield* (yield* OAuthServer).beginConsent(yield* webRequest)
  // An app that names no scope gets the usual ones to choose from. One that names some is offered nothing more.
  const scope = facts.scope.length === 0 ? GRANTABLE : facts.scope.filter(isGrantable)
  if (scope.length === 0) {
    return pageResponse(errorPage("This app asked only for access that the tutor doesn't give to apps."), {
      status: 400
    })
  }
  const offered = scope.join(" ")
  const csrf = yield* (yield* CsrfService).sign({ handle, userId: user.value.id, offered })
  return pageResponse(consentPage({ ...facts, scope }, { handle, csrf, offered, email: user.value.email }), {
    headers,
    redirectsTo: facts.redirectUri
  })
}).pipe(Effect.catchTag("ConsentRefused", (error) => Effect.succeed(refused(error))))

/** The learner's answer on that page. */
const answerConsent = Effect.gen(function* () {
  const request = yield* webRequest
  const form = yield* HttpServerRequest.HttpServerRequest.pipe(
    Effect.flatMap((body) => body.urlParamsBody),
    Effect.orElseSucceed(() => UrlParams.empty)
  )
  const field = (name: string) => Option.getOrElse(UrlParams.getFirst(form, name), () => "")
  const handle = field("handle")
  const offered = field("offered")
  const user = yield* (yield* WebAccounts).currentUser
  if (
    Option.isNone(user) ||
    !(yield* (yield* CsrfService).verify({ handle, userId: user.value.id, offered }, field("csrf")))
  ) {
    return pageResponse(
      errorPage("This page expired or belongs to another sign-in. Start connecting again from your app."),
      { status: 400 }
    )
  }
  const oauth = yield* OAuthServer
  const shown = offered.split(" ")
  const scopes = UrlParams.getAll(form, "scope")
    .filter(isGrantable)
    .filter((scope) => shown.includes(scope))
  // Pressing Allow with every box cleared allows nothing.
  if (field("decision") !== "approve" || scopes.length === 0) {
    return redirectWith(yield* oauth.denyConsent(request, handle))
  }

  // The grant carries the learner's id, so no later MCP call has to look the account up.
  const { jurisdiction, learnerId } = yield* learnerOf(user.value)
  return redirectWith(
    yield* oauth.approveConsent(request, handle, {
      userId: user.value.id,
      scopes,
      props: (client) => ({ learnerId, jurisdiction, agent: agentOf(client) })
    })
  )
}).pipe(Effect.catchTag("ConsentRefused", (error) => Effect.succeed(refused(error))))

export const ConsentRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/authorize", showConsent),
  HttpRouter.add("POST", "/authorize", answerConsent)
)
