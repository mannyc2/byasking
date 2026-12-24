/**
 * Tags that prove a text came from this server: an HMAC-SHA256 under one of its secrets. Several uses share a secret, so
 * each signs under its own `purpose`, and a tag made for one is worth nothing to another.
 */
import { Effect, Redacted, Result } from "effect"
import { Mac } from "effect/crypto"
import * as Base64Url from "effect/encoding/Base64Url"

const utf8 = new TextEncoder()

export interface Signer {
  /** The text's tag, in base64url. */
  readonly sign: (text: string) => Effect.Effect<string>
  /** Whether the tag was made here for this text. One that isn't base64url wasn't. */
  readonly verify: (text: string, tag: string) => Effect.Effect<boolean>
}

/** Imports the key once, since that's work and every tag needs the same one. A secret no key can be made of is a defect. */
export const makeSigner = Effect.fnUntraced(function* (options: {
  readonly secret: Redacted.Redacted<string>
  readonly purpose: string
}): Effect.fn.Return<Signer, never, Mac.Mac> {
  const mac = yield* Mac.Mac
  const key = yield* Effect.orDie(Mac.key(Mac.hmacSha256, utf8.encode(Redacted.value(options.secret))))
  const message = (text: string) => utf8.encode(`${options.purpose}${text}`)
  return {
    sign: (text) => mac.sign(key, message(text)).pipe(Effect.orDie, Effect.map(Base64Url.encode)),
    verify: (text, tag) =>
      Result.match(Base64Url.decode(tag), {
        onFailure: () => Effect.succeed(false),
        onSuccess: (bytes) => Effect.orDie(mac.verify(key, bytes, message(text)))
      })
  }
})
