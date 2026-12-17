/**
 * Sign-in mail through Cloudflare Email Sending (the Worker's `send_email` binding), in place of Resend.
 * Sending to any learner's address needs the Workers Paid plan and a sending domain onboarded on the account.
 */

/** The part of the runtime `send_email` binding this module uses. */
export interface MailSender {
  send(message: { from: string; to: string; subject: string; text: string }): Promise<{ messageId: string }>
}

export const MAGIC_LINK_SUBJECT = "Your sign-in link for Socratic tutor"

export const magicLinkText = (url: string) =>
  `Sign in to Socratic tutor:\n\n${url}\n\nThe link works once, for 10 minutes. If you didn't ask for it, ignore this email.`

/** The binding throws an Error with a `code` (E_RECIPIENT_PLAN_RESTRICTED, E_DAILY_LIMIT_EXCEEDED and so on); a TypeError has none. */
export const errorCode = (error: unknown): string =>
  typeof error === "object" && error !== null && "code" in error && typeof (error as { code: unknown }).code === "string"
    ? (error as { code: string }).code
    : error instanceof TypeError
    ? "E_TYPE_ERROR"
    : "E_UNKNOWN"

/**
 * Sends one magic link. On failure it reports the error code (never the address) and throws,
 * so Better Auth answers the sign-in request with an error.
 */
export const sendMagicLinkEmail = async (
  sender: MailSender,
  from: string,
  to: string,
  url: string,
  onFailure: (detail: { code: string }) => void
): Promise<void> => {
  try {
    await sender.send({ from, to, subject: MAGIC_LINK_SUBJECT, text: magicLinkText(url) })
  } catch (error) {
    const code = errorCode(error)
    onFailure({ code })
    throw new Error(`Email failed with ${code}`)
  }
}
