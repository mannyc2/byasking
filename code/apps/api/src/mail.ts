import { Config, Context, Effect, ErrorReporter, Layer, Option, Predicate, Redacted, Schema } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { LearnerId } from "@tutor/domain"
import {
  magicLinkEmail,
  type NudgeReview,
  nudgeEmail,
  renderMagicLinkEmailHtml,
  renderMagicLinkEmailText,
  renderNudgeEmailHtml,
  renderNudgeEmailText
} from "@tutor/ui/account/logic"

/**
 * Mail through Cloudflare Email Sending (the Worker's `send_email` binding). Sending to any learner's address needs
 * the Workers Paid plan and a sending domain onboarded on the account. Every mail has a plain-text part; the designed
 * ones have an HTML part beside it.
 */
export interface MailMessage {
  readonly to: string
  readonly subject: string
  readonly text: string
  readonly html?: string
  readonly headers?: Readonly<Record<string, string>>
}

/** Carries the binding's error code and never the address, because this error is logged. */
export class MailFailed extends Schema.TaggedError<MailFailed, { readonly brand: unique symbol }>()("MailFailed", {
  code: Schema.String
}) {
  get [ErrorReporter.attributes]() {
    return { code: this.code }
  }
  override get message() {
    return `Email failed with ${this.code}`
  }
}

/** The binding throws an Error with a `code` (E_RECIPIENT_PLAN_RESTRICTED, E_DAILY_LIMIT_EXCEEDED and so on); a TypeError has none. */
export const errorCode = (error: unknown): string =>
  Predicate.hasProperty(error, "code") && Predicate.isString(error.code)
    ? error.code
    : error instanceof TypeError
      ? "E_TYPE_ERROR"
      : "E_UNKNOWN"

export class Mailer extends Context.Service<
  Mailer,
  {
    readonly send: (message: MailMessage) => Effect.Effect<void, MailFailed>
  }
>()("@tutor/api/mail/Mailer") {
  /** Sends from one address through a client whose failures carry the binding's own error as their cause. */
  static readonly make = <E extends { readonly cause?: unknown }>(
    from: string,
    send: (message: MailMessage & { readonly from: string }) => Effect.Effect<unknown, E>
  ) =>
    Mailer.of({
      send: Effect.fn("Mailer.send")((message: MailMessage) =>
        send({ from, ...message }).pipe(
          Effect.asVoid,
          Effect.mapError((error) => new MailFailed({ code: errorCode(error.cause) }))
        )
      )
    })
}

export const magicLinkMail = (to: string, url: string): MailMessage => ({
  to,
  subject: magicLinkEmail({ link: url }).subject,
  text: renderMagicLinkEmailText({ link: url }),
  html: renderMagicLinkEmailHtml({ link: url })
})

/** What a reminder can say beyond how many are due: which, how many are late, and how to stop them. */
export interface ReviewsDueDetail {
  readonly overdue?: number
  readonly reviews?: ReadonlyArray<NudgeReview>
  /** One press turns the reminders off, with no sign-in; mail clients offer it too (RFC 8058). */
  readonly unsubscribeUrl?: string
}

export const reviewsDueMail = (
  to: string,
  dueCount: number,
  siteUrl: string,
  { overdue = 0, reviews = [], unsubscribeUrl = "" }: ReviewsDueDetail = {}
): MailMessage => {
  const options = { due: dueCount, overdue, reviews, openUrl: siteUrl, unsubscribeUrl }
  const { unsubscribeUrl: safeUnsubscribe } = nudgeEmail(options)
  return {
    to,
    // The subject counts skills, as reminders always have; the body is the designed one.
    subject: dueCount === 1 ? "One skill is due for review" : `${dueCount} skills are due for review`,
    text: renderNudgeEmailText(options),
    html: renderNudgeEmailHtml(options),
    ...(safeUnsubscribe === undefined
      ? {}
      : {
          headers: {
            "List-Unsubscribe": `<${safeUnsubscribe}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
          }
        })
  }
}

const utf8 = new TextEncoder()
const PURPOSE = "unsubscribe:nudges:"

/**
 * Signs the one-click link that turns a learner's reminders off without a sign-in: their learner id and an
 * HMAC-SHA256 of it under `UNSUBSCRIBE_SECRET`. It names no address, and does only that one thing.
 */
export class UnsubscribeTokens extends Context.Service<
  UnsubscribeTokens,
  {
    readonly sign: (learnerId: LearnerId) => Effect.Effect<string>
    /** The learner a token was signed for; none when it wasn't signed with this key. */
    readonly verify: (token: string) => Effect.Effect<Option.Option<LearnerId>>
  }
>()("@tutor/api/mail/UnsubscribeTokens") {
  static readonly layer = (secret: Redacted.Redacted<string>) =>
    Layer.effect(
      UnsubscribeTokens,
      Effect.gen(function* () {
        const mac = yield* Mac.Mac
        const key = yield* Effect.orDie(Mac.key(Mac.hmacSha256, utf8.encode(Redacted.value(secret))))
        const tagOf = (learnerId: string) => Effect.orDie(mac.sign(key, utf8.encode(`${PURPOSE}${learnerId}`)))
        const decodeId = Schema.decodeUnknownOption(LearnerId)
        return UnsubscribeTokens.of({
          sign: (learnerId) => Effect.map(tagOf(learnerId), (tag) => `${learnerId}.${Base64Url.encode(tag)}`),
          verify: Effect.fn("UnsubscribeTokens.verify")(function* (token: string) {
            const dot = token.lastIndexOf(".")
            const learnerId = decodeId(token.slice(0, Math.max(dot, 0)))
            const tag = Base64Url.decode(token.slice(dot + 1))
            if (Option.isNone(learnerId) || tag._tag === "Failure") return Option.none()
            const valid = yield* Effect.orDie(mac.verify(key, tag.success, utf8.encode(`${PURPOSE}${learnerId.value}`)))
            return valid ? learnerId : Option.none()
          })
        })
      })
    ).pipe(Layer.provide(Mac.layerWebCrypto), Layer.provide(SecureRandom.layerWebCrypto))

  static readonly layerConfig = Layer.unwrap(
    Effect.map(Effect.orDie(Config.Redacted("UNSUBSCRIBE_SECRET")), UnsubscribeTokens.layer)
  )
}
