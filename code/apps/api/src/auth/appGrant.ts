import { DateTime, Effect, Option, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"
import { TokenEdgeVerifier } from "@tutor/auth"
import { type Principal, Scope } from "@tutor/core"
import { Learners } from "../services.ts"
import { OAuthPlatform } from "./oauthServer.ts"

// What the ways to sign an app in share: a form in, a grant that waits, an OAuth error or a token out.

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

/** A secret only its holder knows. The server keeps its hash. */
export const newSecret = Effect.gen(function* () {
  return Base64Url.encode(yield* (yield* SecureRandom.SecureRandom).randomBytes(32))
})

/**
 * Grants waiting for their learner, in the OAuth store under `prefix` and the hash of the secret the app holds. One
 * past `expiresAt` (epoch milliseconds) reads as none, even while the store still has it.
 */
export const pendingGrants = <S extends Schema.Codec<unknown, unknown>>({
  expiresAt,
  prefix,
  schema
}: {
  readonly prefix: string
  readonly schema: S
  readonly expiresAt: (grant: S["Type"]) => number
}) => {
  const json = Schema.fromJsonString(schema)
  const decode = Schema.decodeUnknownOption(json)
  const encode = Schema.encodeSync(json)
  return Effect.gen(function* () {
    const { kv } = yield* OAuthPlatform
    const nowMs = DateTime.toEpochMillis(yield* DateTime.now)
    return {
      nowMs,
      find: (hash: string): Effect.Effect<Option.Option<S["Type"]>> =>
        Effect.map(kv.get(`${prefix}${hash}`), (raw) =>
          raw === null ? Option.none() : Option.filter(decode(raw), (grant) => expiresAt(grant) > nowMs)
        ),
      save: (hash: string, grant: S["Type"]) =>
        kv.put(`${prefix}${hash}`, encode(grant), {
          expirationTtl: Math.max(60, Math.ceil((expiresAt(grant) - nowMs) / 1000))
        }),
      forget: (hash: string) => kv.delete(`${prefix}${hash}`)
    }
  })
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
