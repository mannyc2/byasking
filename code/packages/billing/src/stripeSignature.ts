/**
 * Whether a webhook is Stripe's. Stripe signs `<timestamp>.<raw body>` with the endpoint's secret and sends the result
 * in `Stripe-Signature: t=<seconds>,v1=<hex>`. The bytes that arrived are what is checked, never a parsed copy.
 */
import { Clock, Duration, Effect, Option, Redacted, Result } from "effect"
import { Mac } from "effect/crypto"
import { Hex } from "effect/encoding"
import { WebhookRejected } from "./errors.ts"

/** How far an event's timestamp may be from now. Past it, a signed event someone kept is worth nothing. */
export const REPLAY_TOLERANCE = Duration.minutes(5)

export interface SignatureHeader {
  readonly timestamp: number
  /** Stripe sends one for each secret while an endpoint's secret is being replaced. */
  readonly signatures: ReadonlyArray<Uint8Array>
}

/** The header's timestamp and its `v1` signatures. Other schemes are skipped, so no weaker one is ever taken. */
export const parseSignatureHeader = (header: string): Option.Option<SignatureHeader> => {
  const fields = header.split(",").map((field) => {
    const at = field.indexOf("=")
    return { name: field.slice(0, at).trim(), value: field.slice(at + 1).trim() }
  })
  const times = fields.filter(({ name }) => name === "t")
  const [time] = times
  const signatures = fields.flatMap(({ name, value }) =>
    name === "v1" ? Option.toArray(Result.getSuccess(Hex.decode(value))) : []
  )
  return time !== undefined && times.length === 1 && /^\d{1,12}$/u.test(time.value) && signatures.length > 0
    ? Option.some({ timestamp: Number(time.value), signatures })
    : Option.none()
}

const utf8 = new TextEncoder()

/** What Stripe signs: the timestamp as sent, a full stop, then the body's bytes. */
const signedBytes = (timestamp: number, body: Uint8Array): Uint8Array => {
  const prefix = utf8.encode(`${timestamp}.`)
  const bytes = new Uint8Array(prefix.length + body.length)
  bytes.set(prefix)
  bytes.set(body, prefix.length)
  return bytes
}

const signingKey = (secret: Redacted.Redacted<string>) => Mac.key(Mac.hmacSha256, utf8.encode(Redacted.value(secret)))

/** Signs a body as Stripe does, for tests and local tools that stand in for it. */
export const signPayload = Effect.fn("StripeSignature.sign")(function* (
  secret: Redacted.Redacted<string>,
  timestamp: number,
  body: Uint8Array
) {
  const key = yield* signingKey(secret)
  const tag = yield* Mac.Mac.use((mac) => mac.sign(key, signedBytes(timestamp, body)))
  return `t=${timestamp},v1=${Hex.encode(tag)}`
}, Effect.orDie)

/**
 * Passes only a fresh body signed with the secret. Each signature is compared in constant time, and every one is
 * compared, so how long a refusal takes says nothing about which came close.
 */
export const verifySignature = Effect.fn("StripeSignature.verify")(function* (
  secret: Redacted.Redacted<string>,
  header: Option.Option<string>,
  body: Uint8Array
): Effect.fn.Return<void, WebhookRejected, Mac.Mac> {
  if (Option.isNone(header)) return yield* new WebhookRejected({ problem: "missing_signature" })
  const parsed = parseSignatureHeader(header.value)
  if (Option.isNone(parsed)) return yield* new WebhookRejected({ problem: "malformed_signature" })
  const { signatures, timestamp } = parsed.value

  const mac = yield* Mac.Mac
  const key = yield* Effect.orDie(signingKey(secret))
  const data = signedBytes(timestamp, body)
  const matches = yield* Effect.forEach(signatures, (tag) => Effect.orDie(mac.verify(key, tag, data)), {
    concurrency: 1
  })
  if (!matches.includes(true)) return yield* new WebhookRejected({ problem: "forged" })

  // Checked after the signature, so only someone holding a real one learns that it is stale.
  const age = Math.abs((yield* Clock.currentTimeMillis) - timestamp * 1000)
  if (age > Duration.toMillis(REPLAY_TOLERANCE)) return yield* new WebhookRejected({ problem: "stale" })
})
