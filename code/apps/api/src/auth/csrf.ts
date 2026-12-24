import { Context, Effect, Layer } from "effect"
import { WorkerConfig } from "../config.ts"
import { makeSigner } from "./signer.ts"

const textOf = ({ handle, offered, userId }: ConsentTicket) => `${handle}\n${userId}\n${offered}`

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
      const { consentSecret } = yield* WorkerConfig
      const signer = yield* makeSigner({ secret: consentSecret, purpose: "consent\n" })
      return {
        sign: Effect.fn("CsrfService.sign")((ticket: ConsentTicket) => signer.sign(textOf(ticket))),
        verify: Effect.fn("CsrfService.verify")((ticket: ConsentTicket, tag: string) =>
          signer.verify(textOf(ticket), tag)
        )
      }
    })
  )
}
