import { Effect, Option, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"
import { TokenEdgeVerifier } from "@tutor/auth"
import { type Principal, Scope } from "@tutor/core"
import { Learners } from "../services.ts"

// What the ways to sign an app in share: a form in, an OAuth error or a token out.

/**
 * What an app that doesn't say may do: read and write the learner's courses. The phone app also asks to manage the
 * account, which takes a sign-in made just now.
 */
export const APP_SCOPES: ReadonlyArray<Scope> = ["tutor:read", "tutor:write"]
const isScope = Schema.is(Scope)

/** An answer that holds a secret, so nothing on the way keeps it. */
export const neverCached = (body: Record<string, unknown>, status = 200) =>
  HttpServerResponse.jsonUnsafe(body, { status, headers: { "cache-control": "no-store" } })

/** RFC 6749's error answer: the error's name, never cached. */
export const oauthError = (error: string, extra: Record<string, unknown> = {}, status = 400) =>
  neverCached({ error, ...extra }, status)

/** An app's request: a form, as OAuth has it. */
export const form = Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
  Effect.orElseSucceed(request.urlParamsBody, () => UrlParams.empty)
)
export const param = (all: UrlParams.UrlParams, name: string) =>
  Option.getOrElse(UrlParams.getFirst(all, name), () => "")

/** The scopes an app asked for, or none when it named one there isn't. Each reads, or it is no use. */
export const scopesAsked = (scope: string): Option.Option<ReadonlyArray<Scope>> => {
  const named = scope.split(" ").filter((name) => name !== "")
  if (named.length === 0) return Option.some(APP_SCOPES)
  return named.every(isScope) ? Option.some([...new Set<Scope>(["tutor:read", ...named])]) : Option.none()
}

/** Answers with a new token of the learner's, listed in their settings under `name`. */
export const handToken = Effect.fnUntraced(function* (
  learner: Pick<Principal, "learnerId" | "jurisdiction">,
  { name, scopes }: { readonly name: string; readonly scopes: ReadonlyArray<Scope> }
) {
  const minted = yield* (yield* TokenEdgeVerifier).mint(learner)
  yield* (yield* Learners).object(learner).mintCredential({
    name,
    agent: "other",
    scopes,
    expiresInDays: null,
    minted: { hash: minted.hash, prefix: minted.prefix, lastFour: minted.lastFour }
  })
  return neverCached({ access_token: minted.token, token_type: "Bearer", scope: scopes.join(" ") })
})
