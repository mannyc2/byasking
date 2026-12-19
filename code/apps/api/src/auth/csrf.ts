import { Context, Effect, Layer, Redacted, Result } from "effect"
import { Mac } from "effect/crypto"
import * as Base64Url from "effect/encoding/Base64Url"
import { WorkerConfig } from "../config.ts"

const utf8 = (text: string) => new TextEncoder().encode(text)
const message = (handle: string, userId: string) => utf8(`consent\n${handle}\n${userId}`)

/**
 * The consent form carries an HMAC of (consent handle, signed-in user). The OAuth library already binds the
 * handle to this browser; the tag also binds it to the account that saw the page, so a sign-in as someone else
 * between showing the page and pressing Allow can't approve for the wrong learner.
 */
export class CsrfService extends Context.Service<
  CsrfService,
  {
    readonly sign: (handle: string, userId: string) => Effect.Effect<string>
    readonly verify: (handle: string, userId: string, tag: string) => Effect.Effect<boolean>
  }
>()("@tutor/api/auth/csrf/CsrfService") {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const mac = yield* Mac.Mac
      const { consentSecret } = yield* WorkerConfig
      const key = yield* Effect.orDie(Mac.key(Mac.hmacSha256, utf8(Redacted.value(consentSecret))))
      return {
        sign: Effect.fn("CsrfService.sign")((handle: string, userId: string) =>
          mac.sign(key, message(handle, userId)).pipe(Effect.orDie, Effect.map(Base64Url.encode))
        ),
        verify: Effect.fn("CsrfService.verify")((handle: string, userId: string, tag: string) => {
          const bytes = Base64Url.decode(tag)
          return Result.isFailure(bytes)
            ? Effect.succeed(false)
            : Effect.orDie(mac.verify(key, bytes.success, message(handle, userId)))
        })
      }
    })
  )
}
