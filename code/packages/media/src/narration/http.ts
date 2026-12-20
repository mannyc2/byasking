/** Asking a voice provider over HTTP, and saying what went wrong in words of ours. */
import { Clock, type Config, Duration, Effect, type Redacted, Result, Schedule, Schema } from "effect"
import { Headers, HttpClient, type HttpClientError, type HttpClientRequest, type HttpClientResponse } from "effect/http"
import { type NarrationError, NarrationRateLimited, NarrationRejected, NarrationUnavailable } from "./port.ts"

export interface VoiceLimits {
  readonly provider: string
  /** The most characters it reads in one go. */
  readonly longest: number
  readonly timeout?: Duration.Input
}

/** Makes something of an answer that's a success. */
export type VoiceReader<A> = (
  response: HttpClientResponse.HttpClientResponse
) => Effect.Effect<A, HttpClientError.HttpClientError | Schema.SchemaError | NarrationError>

export type ApiKey = Config.Config<Redacted.Redacted>

const WAIT_SECONDS = 30
const TIMEOUT: Duration.Input = "20 seconds"

const secondsToWait = Effect.fnUntraced(function* (header: string | undefined) {
  const asked = header === undefined ? undefined : Headers.parseRetryAfter(header)
  if (asked === undefined || Result.isFailure(asked)) return WAIT_SECONDS
  const now = yield* Clock.currentTimeMillis
  return Math.max(Math.ceil(Duration.toSeconds(Headers.retryAfterDelay(asked.success, now))), 1)
})

/** An answer that isn't the sound. It carries no part of the request, since an error can end up in a log. */
const refusal = Effect.fnUntraced(function* (
  { longest, provider }: VoiceLimits,
  { headers, status }: HttpClientResponse.HttpClientResponse
) {
  const unavailable = (reason: NarrationUnavailable["reason"]) => new NarrationUnavailable({ provider, reason })
  if (status === 429) {
    return new NarrationRateLimited({ provider, retryInSeconds: yield* secondsToWait(headers["retry-after"]) })
  }
  if (status === 401 || status === 403) return unavailable("badKey")
  if (status === 402) return unavailable("noCredit")
  if (status === 408 || status === 504) return unavailable("timedOut")
  if (status >= 500) return unavailable("failing")
  const why = `It answered ${status}. Fix: check the voice's name, and that the text is under ${longest} characters.`
  return new NarrationRejected({ provider, why })
})

const isPassing = (error: NarrationError): boolean =>
  error._tag === "NarrationUnavailable" && (error.reason === "unreachable" || error.reason === "failing")

/**
 * Sends one request and reads its answer, within a time. It tries once more when the first try failed for a reason that
 * passes. A key in a header of the provider's own is kept out of traces.
 */
export const askVoice = Effect.fn("askVoice")(function* <A>(
  limits: VoiceLimits,
  text: string,
  request: HttpClientRequest.HttpClientRequest,
  read: VoiceReader<A>
) {
  const { longest, provider, timeout = TIMEOUT } = limits
  if (text === "") return yield* new NarrationRejected({ provider, why: "There are no words in it. Fix: send some." })
  if (text.length > longest) {
    const why = `It's ${text.length} characters and the most is ${longest}. Fix: send fewer captions at once.`
    return yield* new NarrationRejected({ provider, why })
  }
  const http = yield* HttpClient.HttpClient
  const redacted = yield* Headers.CurrentRedactedNames
  const badReply = ({ _tag: detail }: { readonly _tag: string }) =>
    Effect.fail(new NarrationUnavailable({ provider, reason: "badReply", detail }))
  return yield* http.execute(request).pipe(
    Effect.mapError(({ reason }) => new NarrationUnavailable({ provider, reason: "unreachable", detail: reason._tag })),
    Effect.flatMap((response) =>
      response.status >= 200 && response.status < 300
        ? read(response).pipe(Effect.catchTag(["HttpClientError", "SchemaError"], badReply))
        : Effect.flatMap(refusal(limits, response), Effect.fail)
    ),
    Effect.retry({ while: isPassing, times: 1, schedule: Schedule.exponential("300 millis") }),
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(new NarrationUnavailable({ provider, reason: "timedOut" }))
    }),
    Effect.provideService(Headers.CurrentRedactedNames, [...redacted, "xi-api-key"])
  )
})
