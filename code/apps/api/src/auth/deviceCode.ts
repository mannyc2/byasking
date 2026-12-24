import { DateTime, Duration, Effect, Layer, Option, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpRouter, HttpServerRequest } from "effect/http"
import { hashToken } from "@tutor/auth"
import { DeviceCodes, Jurisdiction, type Principal, Scope } from "@tutor/core"
import { LearnerId } from "@tutor/domain"
import { codeCharacters, CODE_LENGTH } from "@tutor/ui/account/logic"
import { WorkerConfig } from "../config.ts"
import { EdgeLimiter } from "../services.ts"
import { siteOrigin } from "../site.ts"
import { form, handToken, neverCached, oauthError, param, scopesAsked } from "./appGrant.ts"
import { OAuthPlatform } from "./oauthServer.ts"

/** How long a device code waits to be approved (RFC 8628 `expires_in`). */
export const DEVICE_CODE_TTL = Duration.minutes(10)
/** How often a device may ask whether it was approved, in seconds; each `slow_down` adds {@link SLOW_DOWN_STEP}. */
export const POLL_INTERVAL = 5
export const SLOW_DOWN_STEP = 5
export const DEVICE_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code"

/** Consonants only, as RFC 8628 suggests, so no code spells a word or mixes up 0 and O. */
const ALPHABET = "BCDFGHJKLMNPQRSTVWXZ"
const TTL_SECONDS = Duration.toSeconds(DEVICE_CODE_TTL)

const DeviceGrant = Schema.Struct({
  userCode: Schema.String,
  scopes: Schema.Array(Scope),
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

const storeOver = Effect.fnUntraced(function* ({ kv }: OAuthPlatform["Service"]) {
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
const store = Effect.flatMap(OAuthPlatform, storeOver)

/** A fair pick from the alphabet per character: bytes past the last whole run of it are drawn again. */
const newUserCode = Effect.gen(function* () {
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
  const scopes = scopesAsked(param(yield* form, "scope"))
  if (Option.isNone(scopes)) return oauthError("invalid_scope")
  const deviceCode = Base64Url.encode(yield* (yield* SecureRandom.SecureRandom).randomBytes(32))
  const code = yield* newUserCode
  const kv = yield* store
  const hash = yield* hashToken(deviceCode)
  const grant = {
    userCode: code,
    scopes: scopes.value,
    learner: null,
    interval: POLL_INTERVAL,
    lastPollAt: null,
    expiresAt: kv.nowMs + TTL_SECONDS * 1000
  }
  yield* kv.save(hash, grant)
  yield* kv.put(userKey(code), hash, { expirationTtl: TTL_SECONDS })
  const { domain, stage } = yield* WorkerConfig
  const page = `${siteOrigin(domain, stage)}/device`
  return neverCached({
    device_code: deviceCode,
    user_code: `${code.slice(0, 4)}-${code.slice(4)}`,
    verification_uri: page,
    verification_uri_complete: `${page}?code=${code}`,
    expires_in: TTL_SECONDS,
    interval: POLL_INTERVAL
  })
})

/**
 * The devices waiting for one learner to let them in. The learner types the code on the tutor's own site, or on an app
 * that manages their account, so this answers through the typed API and not at an OAuth address.
 */
export const deviceCodes = Effect.map(OAuthPlatform, (platform) => ({ jurisdiction, learnerId }: Principal) => {
  const waiting = Effect.fnUntraced(function* (entered: string) {
    const kv = yield* storeOver(platform)
    const hash = yield* kv.hashOf(codeCharacters(entered))
    const grant = Option.isNone(hash) ? Option.none() : yield* kv.find(hash.value)
    return Option.isSome(hash) && Option.isSome(grant) && grant.value.expiresAt > kv.nowMs
      ? Option.some({ kv, hash: hash.value, grant: grant.value })
      : Option.none()
  })
  return DeviceCodes.of({
    find: (userCode) =>
      Effect.map(
        waiting(userCode),
        Option.map(({ grant: { scopes } }) => ({ scopes }))
      ),
    approve: Effect.fn("DeviceCodes.approve")(function* (userCode) {
      const found = yield* waiting(userCode)
      if (Option.isNone(found)) return false
      const { grant, hash, kv } = found.value
      yield* kv.save(hash, { ...grant, learner: { learnerId, jurisdiction } })
      return true
    })
  })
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
  return yield* handToken(grant.learner, { name: "Device sign-in", scopes: grant.scopes })
})

/** RFC 8628's device authorization grant, over the OAuth store's key-value table. */
export const DeviceCodeRoutes = Layer.mergeAll(
  HttpRouter.add("POST", "/oauth/device/code", issue),
  HttpRouter.add("POST", "/oauth/device/token", token)
)
