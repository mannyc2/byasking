import { Context, Effect, Layer, Redacted, Result } from "effect"
import { Mac } from "effect/crypto"
import * as Base64Url from "effect/encoding/Base64Url"
import { WorkerConfig } from "../config.ts"

const utf8 = (text: string) => new TextEncoder().encode(text)
const message = ({ handle, offered, userId }: ConsentTicket) => utf8(`consent\n${handle}\n${userId}\n${offered}`)

/** The consent page one learner was shown: the library's handle, who they are, and the scopes it offered. */
export interface ConsentTicket {
  readonly handle: string
  readonly userId: string
  /** Space-separated, as the form carries it. */
  readonly offered: string
}

/**
 * The consent form carries an HMAC of (consent handle, signed-in user, offered scopes). The OAuth library already binds
 * the handle to this browser; the tag also binds it to the account that saw the page, so a sign-in as someone else
 * between showing the page and pressing Allow can't approve for the wrong learner. The library keeps the scopes an app
 * asked for to itself until it has approved them, so the tag also vouches for the ones the form brings back.
 */
export class CsrfService extends Context.Service<
  CsrfService,
  {
    readonly sign: (ticket: ConsentTicket) => Effect.Effect<string>
    readonly verify: (ticket: ConsentTicket, tag: string) => Effect.Effect<boolean>
  }
>()("@tutor/api/auth/csrf/CsrfService") {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const mac = yield* Mac.Mac
      const { consentSecret } = yield* WorkerConfig
      const key = yield* Effect.orDie(Mac.key(Mac.hmacSha256, utf8(Redacted.value(consentSecret))))
      return {
        sign: Effect.fn("CsrfService.sign")((ticket: ConsentTicket) =>
          mac.sign(key, message(ticket)).pipe(Effect.orDie, Effect.map(Base64Url.encode))
        ),
        verify: Effect.fn("CsrfService.verify")((ticket: ConsentTicket, tag: string) => {
          const bytes = Base64Url.decode(tag)
          return Result.isFailure(bytes)
            ? Effect.succeed(false)
            : Effect.orDie(mac.verify(key, bytes.success, message(ticket)))
        })
      }
    })
  )
}
