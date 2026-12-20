import { DateTime, Duration, Effect, Layer, Option, Result, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpRouter, HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"
import { hashToken, TokenEdgeVerifier } from "@tutor/auth"
import { Jurisdiction } from "@tutor/core"
import { LearnerId } from "@tutor/domain"
import { codeCharacters, CODE_LENGTH } from "@tutor/ui/account/logic"
import { WorkerConfig } from "../config.ts"
import { EdgeLimiter, Learners } from "../services.ts"
import { siteOrigin } from "../site.ts"
import { DirectoryMiddleware } from "./d1Session.ts"
import { problem } from "./middleware.ts"
import { OAuthPlatform } from "./oauthServer.ts"
import { webCaller } from "./stepUp.ts"

/** How long a device code waits to be approved (RFC 8628 `expires_in`). */
export const DEVICE_CODE_TTL = Duration.minutes(10)
/** How often a device may ask whether it was approved, in seconds; each `slow_down` adds {@link SLOW_DOWN_STEP}. */
export const POLL_INTERVAL = 5
export const SLOW_DOWN_STEP = 5
export const DEVICE_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code"
/** What an approved device may do: read and write the learner's courses. Managing the account takes a consent. */
export const DEVICE_SCOPES = ["tutor:read", "tutor:write"] as const

/** Consonants only, as RFC 8628 suggests, so no code spells a word or mixes up 0 and O. */
const ALPHABET = "BCDFGHJKLMNPQRSTVWXZ"
const TTL_SECONDS = Duration.toSeconds(DEVICE_CODE_TTL)

const DeviceGrant = Schema.Struct({
  userCode: Schema.String,
  learner: Schema.NullOr(Schema.Struct({ learnerId: LearnerId, jurisdiction: Jurisdiction })),
  interval: Schema.Int,
  lastPollAt: Schema.NullOr(Schema.Int),
  expiresAt: Schema.Int
})
type DeviceGrant = typeof DeviceGrant.Type
const GrantJson = Schema.fromJsonString(DeviceGrant)
const decodeGrant = Schema.decodeUnknownOption(GrantJson)
const encodeGrant = Schema.encodeSync(GrantJson)

const codeKey = (hash: string) => `device:code:${hash}`
const userKey = (userCode: string) => `device:user:${userCode}`

/** RFC 8628's error answer: 400 with the error's name, never cached. */
const oauthError = (error: string, extra: Record<string, unknown> = {}) =>
  HttpServerResponse.jsonUnsafe({ error, ...extra }, { status: 400, headers: { "cache-control": "no-store" } })

/** A device's request: a form, as RFC 8628 has it. */
const form = Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
  Effect.orElseSucceed(request.urlParamsBody, () => UrlParams.empty)
)
const EnteredCode = Schema.Struct({ user_code: Schema.String })
const param = (all: UrlParams.UrlParams, name: string) => Option.getOrElse(UrlParams.getFirst(all, name), () => "")

const store = Effect.gen(function* () {
  const { kv } = yield* OAuthPlatform
  const nowMs = DateTime.toEpochMillis(yield* DateTime.now)
  const ttl = (grant: DeviceGrant) => ({ expirationTtl: Math.max(60, Math.ceil((grant.expiresAt - nowMs) / 1000)) })
  return {
    nowMs,
    find: (hash: string) =>
      Effect.map(kv.get(codeKey(hash)), (raw) => (raw === null ? Option.none() : decodeGrant(raw))),
    hashOf: (userCode: string) => Effect.map(kv.get(userKey(userCode)), Option.fromNullishOr),
    save: (hash: string, grant: DeviceGrant) => kv.put(codeKey(hash), encodeGrant(grant), ttl(grant)),
    forget: (hash: string, grant: DeviceGrant) =>
      Effect.andThen(kv.delete(codeKey(hash)), kv.delete(userKey(grant.userCode))),
    put: kv.put
  }
})

/** A fair pick from the alphabet per character: bytes past the last whole run of it are drawn again. */
const userCode = Effect.gen(function* () {
  const random = yield* SecureRandom.SecureRandom
  const limit = 256 - (256 % ALPHABET.length)
  let code = ""
  while (code.length < CODE_LENGTH) {
    for (const byte of yield* random.randomBytes(CODE_LENGTH)) {
      if (byte < limit && code.length < CODE_LENGTH) code += ALPHABET[byte % ALPHABET.length]
    }
  }
  return code
})

/** POST /oauth/device/code: a device starts signing in, and shows the learner a code to enter on the tutor's site. */
const issue = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  const from = request.headers["cf-connecting-ip"] ?? "unknown"
  if (!(yield* (yield* EdgeLimiter).allow(`device:${from}`))) return oauthError("slow_down")
  const deviceCode = Base64Url.encode(yield* (yield* SecureRandom.SecureRandom).randomBytes(32))
  const code = yield* userCode
  const kv = yield* store
  const hash = yield* hashToken(deviceCode)
  const grant = {
    userCode: code,
    learner: null,
    interval: POLL_INTERVAL,
    lastPollAt: null,
    expiresAt: kv.nowMs + TTL_SECONDS * 1000
  }
  yield* kv.save(hash, grant)
  yield* kv.put(userKey(code), hash, { expirationTtl: TTL_SECONDS })
  const { domain, stage } = yield* WorkerConfig
  const page = `${siteOrigin(domain, stage)}/device`
  return HttpServerResponse.jsonUnsafe(
    {
      device_code: deviceCode,
      user_code: `${code.slice(0, 4)}-${code.slice(4)}`,
      verification_uri: page,
      verification_uri_complete: `${page}?code=${code}`,
      expires_in: TTL_SECONDS,
      interval: POLL_INTERVAL
    },
    { headers: { "cache-control": "no-store" } }
  )
})

/** POST /oauth/device/approve: the signed-in learner enters the device's code on the tutor's own page. */
const approve = Effect.gen(function* () {
  const caller = yield* webCaller
  if (Result.isFailure(caller)) return caller.failure
  const request = yield* HttpServerRequest.HttpServerRequest
  if (request.headers["content-type"]?.includes("application/json") !== true) {
    return problem(415, "unsupported_media_type", "Send the code as JSON.")
  }
  const entered = Schema.decodeUnknownOption(EnteredCode)(yield* Effect.orElseSucceed(request.json, () => null))
  const code = codeCharacters(Option.match(entered, { onNone: () => "", onSome: ({ user_code }) => user_code }))
  const kv = yield* store
  const hash = yield* kv.hashOf(code)
  const grant = Option.isNone(hash) ? Option.none() : yield* kv.find(hash.value)
  if (Option.isNone(hash) || Option.isNone(grant) || grant.value.expiresAt <= kv.nowMs) {
    return problem(
      404,
      "invalid_user_code",
      "That code isn't waiting for approval. Check it, or start again on the device."
    )
  }
  const { jurisdiction, learnerId } = caller.success.principal
  yield* kv.save(hash.value, { ...grant.value, learner: { learnerId, jurisdiction } })
  return HttpServerResponse.jsonUnsafe({ approved: true }, { headers: { "cache-control": "no-store" } })
})

/** POST /oauth/device/token: the device asks whether it was approved, and gets its token once it was. */
const token = Effect.gen(function* () {
  const body = yield* form
  if (param(body, "grant_type") !== DEVICE_GRANT_TYPE) return oauthError("unsupported_grant_type")
  const kv = yield* store
  const hash = yield* hashToken(param(body, "device_code"))
  const found = yield* kv.find(hash)
  // An expired code is gone from the store, so an unknown one is answered as expired: either way, start again.
  if (Option.isNone(found) || found.value.expiresAt <= kv.nowMs) return oauthError("expired_token")
  const grant = found.value
  if (grant.learner === null) {
    const early = grant.lastPollAt !== null && kv.nowMs - grant.lastPollAt < grant.interval * 1000
    const interval = early ? grant.interval + SLOW_DOWN_STEP : grant.interval
    yield* kv.save(hash, { ...grant, interval, lastPollAt: kv.nowMs })
    return early ? oauthError("slow_down", { interval }) : oauthError("authorization_pending")
  }
  // Gone before the token exists, so the code can't be used twice.
  yield* kv.forget(hash, grant)
  const minted = yield* (yield* TokenEdgeVerifier).mint(grant.learner)
  yield* (yield* Learners).object(grant.learner).mintCredential({
    name: "Device sign-in",
    agent: "other",
    scopes: DEVICE_SCOPES,
    expiresInDays: null,
    minted: { hash: minted.hash, prefix: minted.prefix, lastFour: minted.lastFour }
  })
  return HttpServerResponse.jsonUnsafe(
    { access_token: minted.token, token_type: "Bearer", scope: DEVICE_SCOPES.join(" ") },
    { headers: { "cache-control": "no-store" } }
  )
})

/** RFC 8628's device authorization grant, over the OAuth store's key-value table. */
export const DeviceCodeRoutes = Layer.mergeAll(
  HttpRouter.add("POST", "/oauth/device/code", issue),
  HttpRouter.add("POST", "/oauth/device/token", token),
  HttpRouter.add("POST", "/oauth/device/approve", approve).pipe(Layer.provide(DirectoryMiddleware.layer))
)
