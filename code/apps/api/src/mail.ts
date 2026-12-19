import { Context, Effect, ErrorReporter, Predicate, Schema } from "effect"

/**
 * Mail through Cloudflare Email Sending (the Worker's `send_email` binding). Sending to any learner's address needs
 * the Workers Paid plan and a sending domain onboarded on the account.
 */
export interface MailMessage {
  readonly to: string
  readonly subject: string
  readonly text: string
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
  subject: "Your sign-in link for Socratic tutor",
  text: `Sign in to Socratic tutor:\n\n${url}\n\nThe link works once, for 10 minutes. If you didn't ask for it, ignore this email.`
})

export const reviewsDueMail = (to: string, dueCount: number, siteUrl: string): MailMessage => ({
  to,
  subject: dueCount === 1 ? "One skill is due for review" : `${dueCount} skills are due for review`,
  text:
    `${dueCount === 1 ? "One skill is" : `${dueCount} skills are`} ready for a short review.\n\n` +
    `Open your agent and ask it to start a review, or see what's due here:\n\n${siteUrl}`
})
