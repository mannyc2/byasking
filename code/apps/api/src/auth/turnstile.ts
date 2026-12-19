import { Context, Effect, Layer, Option, Redacted, Schedule, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { WorkerConfig } from "../config.ts"

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
const Verdict = Schema.Struct({ success: Schema.Boolean })

/** Cloudflare Turnstile's server check on the sign-in form. */
export class TurnstileVerifier extends Context.Service<
  TurnstileVerifier,
  {
    /** The widget's public key, for the page. */
    readonly siteKey: string
    /** False for a bad or missing answer, and also when Cloudflare can't be reached: no mail goes out unchecked. */
    readonly verify: (response: string, ip: Option.Option<string>) => Effect.Effect<boolean>
  }
>()("@tutor/api/auth/turnstile/TurnstileVerifier") {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const config = yield* WorkerConfig
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.filterStatusOk,
        HttpClient.retryTransient({ times: 2, schedule: Schedule.exponential("100 millis") })
      )
      return {
        siteKey: config.turnstileSiteKey,
        verify: Effect.fn("TurnstileVerifier.verify")(
          function* (response: string, ip: Option.Option<string>) {
            if (response === "") return false
            const request = HttpClientRequest.post(SITEVERIFY).pipe(
              HttpClientRequest.bodyUrlParams({
                secret: Redacted.value(config.turnstileSecret),
                response,
                ...(Option.isSome(ip) ? { remoteip: ip.value } : {})
              })
            )
            const verdict = yield* client
              .execute(request)
              .pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Verdict)))
            return verdict.success
          },
          Effect.timeout("5 seconds"),
          Effect.catch((error) => Effect.as(Effect.logWarning("Turnstile could not be reached", error), false))
        )
      }
    })
  )
}
