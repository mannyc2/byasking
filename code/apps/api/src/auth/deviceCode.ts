import { Duration, Effect, Layer, Option, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServerRequest } from "effect/http"
import { hashToken } from "@tutor/auth"
import { DeviceCodes, Jurisdiction, type Principal, Scope } from "@tutor/core"
import { LearnerId } from "@tutor/domain"
import { codeCharacters, CODE_LENGTH } from "@tutor/ui/account/logic"
import { WorkerConfig } from "../config.ts"
import { EdgeLimiter } from "../services.ts"
import { siteOrigin } from "../site.ts"
import { handToken, neverCached, newSecret, oauthError, pendingGrants, scopesAsked } from "./appGrant.ts"
import { OAuthPlatform } from "./oauthServer.ts"
import { postedForm } from "./request.ts"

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

/** Kept under the hash of the device's code, with that hash under the code the learner types. */
const grants = pendingGrants({ prefix: "device:code:", schema: DeviceGrant, expiresAt: (grant) => grant.expiresAt })
const userKey = (userCode: string) => `device:user:${userCode}`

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
  const scopes = scopesAsked((yield* postedForm).field("scope"))
  if (Option.isNone(scopes)) return oauthError("invalid_scope")
  const deviceCode = yield* newSecret
  const code = yield* newUserCode
  const waiting = yield* grants
  const hash = yield* hashToken(deviceCode)
  yield* waiting.save(hash, {
    userCode: code,
    scopes: scopes.value,
    learner: null,
    interval: POLL_INTERVAL,
    lastPollAt: null,
    expiresAt: waiting.nowMs + TTL_SECONDS * 1000
  })
  yield* (yield* OAuthPlatform).kv.put(userKey(code), hash, { expirationTtl: TTL_SECONDS })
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
  const waiting = Effect.fnUntraced(
    function* (entered: string) {
      const hash = yield* platform.kv.get(userKey(codeCharacters(entered)))
      if (hash === null) return Option.none()
      const { find, save } = yield* grants
      return Option.map(yield* find(hash), (grant) => ({
        scopes: grant.scopes,
        approve: save(hash, { ...grant, learner: { learnerId, jurisdiction } })
      }))
    },
    Effect.provideService(OAuthPlatform, platform)
  )
  return DeviceCodes.of({
    find: (userCode) =>
      Effect.map(
        waiting(userCode),
        Option.map(({ scopes }) => ({ scopes }))
      ),
    approve: Effect.fn("DeviceCodes.approve")(function* (userCode) {
      const found = yield* waiting(userCode)
      if (Option.isNone(found)) return false
      yield* found.value.approve
      return true
    })
  })
})

/** POST /oauth/device/token: the device asks whether it was approved, and gets its token once it was. */
const token = Effect.gen(function* () {
  const { field } = yield* postedForm
  if (field("grant_type") !== DEVICE_GRANT_TYPE) return oauthError("unsupported_grant_type")
  const waiting = yield* grants
  const hash = yield* hashToken(field("device_code"))
  const found = yield* waiting.find(hash)
  // An expired code is gone from the store, so an unknown one is answered as expired: either way, start again.
  if (Option.isNone(found)) return oauthError("expired_token")
  const grant = found.value
  if (grant.learner === null) {
    const early = grant.lastPollAt !== null && waiting.nowMs - grant.lastPollAt < grant.interval * 1000
    const interval = early ? grant.interval + SLOW_DOWN_STEP : grant.interval
    yield* waiting.save(hash, { ...grant, interval, lastPollAt: waiting.nowMs })
    return early ? oauthError("slow_down", { interval }) : oauthError("authorization_pending")
  }
  // Gone before the token exists, so the code can't be used twice.
  yield* waiting.forget(hash)
  yield* (yield* OAuthPlatform).kv.delete(userKey(grant.userCode))
  return yield* handToken(grant.learner, { name: "Device sign-in", scopes: grant.scopes })
})

/** RFC 8628's device authorization grant, over the OAuth store's key-value table. */
export const DeviceCodeRoutes = Layer.mergeAll(
  HttpRouter.add("POST", "/oauth/device/code", issue),
  HttpRouter.add("POST", "/oauth/device/token", token)
)
