import { Effect, Layer, Result } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import * as Base64Url from "effect/encoding/Base64Url"

/**
 * The consent form carries an HMAC of (consent handle, signed-in user). The OAuth library already binds the
 * handle to this browser; the tag also binds it to the account that saw the page, so a sign-in as someone else
 * between showing the page and pressing Allow can't approve for the wrong learner.
 */
const MacLive = Mac.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

const message = (handle: string, userId: string) => new TextEncoder().encode(`consent\n${handle}\n${userId}`)

const withKey = <A>(secret: string, f: (mac: Mac.Mac["Service"], key: Mac.Key) => Effect.Effect<A, unknown>) =>
  Effect.runPromise(
    Effect.gen(function*() {
      const mac = yield* Mac.Mac
      const key = yield* Mac.key(Mac.hmacSha256, new TextEncoder().encode(secret))
      return yield* f(mac, key)
    }).pipe(Effect.provide(MacLive))
  )

export const signConsent = (secret: string, handle: string, userId: string): Promise<string> =>
  withKey(secret, (mac, key) => Effect.map(mac.sign(key, message(handle, userId)), Base64Url.encode))

export const verifyConsent = (secret: string, handle: string, userId: string, tag: string): Promise<boolean> => {
  const bytes = Base64Url.decode(tag)
  if (Result.isFailure(bytes)) return Promise.resolve(false)
  return withKey(secret, (mac, key) => mac.verify(key, bytes.success, message(handle, userId))).catch(() => false)
}
