/**
 * The two mails: the sign-in link and the reminder that reviews are due. Each is one set of words, rendered
 * on the server as inline-styled HTML and as plain text, and drawn in the gallery by the same primitives.
 */
import { LINK_MINUTES } from "../check-email/check-email.logic.ts"
import {
  emailButton,
  emailDocument,
  emailHeading,
  emailLink,
  emailList,
  emailParagraph,
  emailRule,
  safeUrl
} from "./email-html.logic.ts"

export { escapeHtml, safeUrl } from "./email-html.logic.ts"

export const PRODUCT = "Socratic tutor"

export interface MagicLinkEmailOptions {
  /** The sign-in link. Only an http or https address goes in the mail. */
  readonly link: string
  /** How long it works. */
  readonly minutes?: number
}

export interface MagicLinkEmailContent {
  readonly subject: string
  readonly title: string
  readonly message: string
  readonly action: string
  /** `undefined` when the address given wasn't a safe one. */
  readonly link: string | undefined
  readonly expiry: string
  readonly fallback: string
  readonly footer: string
}

export const magicLinkEmail = ({ link, minutes = LINK_MINUTES }: MagicLinkEmailOptions): MagicLinkEmailContent => ({
  subject: `Your sign-in link for ${PRODUCT}`,
  title: `Sign in to ${PRODUCT}`,
  message: "Press the button to sign in, on the device where you asked for the link.",
  action: "Sign in",
  link: safeUrl(link),
  expiry: `The link works once, for ${minutes} minutes.`,
  fallback: "If the button doesn't work, paste this address into your browser:",
  footer: "If you didn't ask for it, ignore this email. Nobody can sign in without the link."
})

export const renderMagicLinkEmailHtml = (o: MagicLinkEmailOptions): string => {
  const c = magicLinkEmail(o)
  return emailDocument({
    title: c.subject,
    body: [
      emailHeading(c.title),
      emailParagraph(c.message),
      emailButton(c.action, c.link),
      emailParagraph(c.expiry, "quiet"),
      c.link === undefined ? "" : emailParagraph(c.fallback, "muted") + emailLink(c.link, c.link),
      emailRule(),
      emailParagraph(c.footer, "muted")
    ].join("\n")
  })
}

export const renderMagicLinkEmailText = (o: MagicLinkEmailOptions): string => {
  const c = magicLinkEmail(o)
  return [c.title, "", c.message, ...(c.link === undefined ? [] : ["", c.link]), "", c.expiry, "", c.footer].join("\n")
}

export interface NudgeReview {
  readonly key: string
  /** The skill: "Recollection". */
  readonly skill: string
  /** The course it's in. */
  readonly course: string
}

export interface NudgeEmailOptions {
  /** How many are due, which may be more than are listed. */
  readonly due: number
  /** How many of those were due before today. */
  readonly overdue: number
  /** The oldest few. The mail lists three. */
  readonly reviews: ReadonlyArray<NudgeReview>
  /** Today, where reviews start. */
  readonly openUrl: string
  /** Turns these mails off in one press, with no sign-in. */
  readonly unsubscribeUrl: string
}

export interface NudgeEmailContent {
  readonly subject: string
  readonly summary: string
  readonly reviews: ReadonlyArray<NudgeReview>
  readonly more: string | undefined
  readonly action: string
  readonly openUrl: string | undefined
  readonly footer: string
  readonly unsubscribe: string
  readonly unsubscribeUrl: string | undefined
}

const LISTED = 3

/** "3 reviews are due, 1 of them overdue." */
export const nudgeSummary = ({ due, overdue }: Pick<NudgeEmailOptions, "due" | "overdue">): string => {
  const all = due === 1 ? "1 review is" : `${due} reviews are`
  if (overdue >= due) return `${all} overdue.`
  return overdue > 0 ? `${all} due, ${overdue} of them overdue.` : `${all} due.`
}

export const nudgeEmail = (o: NudgeEmailOptions): NudgeEmailContent => {
  const reviews = o.reviews.slice(0, LISTED)
  const rest = o.due - reviews.length
  return {
    subject: o.due === 1 ? "One review is due" : `${o.due} reviews are due`,
    summary: nudgeSummary(o),
    reviews,
    more: rest > 0 ? `And ${rest} more.` : undefined,
    action: "See what's due",
    openUrl: safeUrl(o.openUrl),
    footer: "You get this on days when reviews are due, and on no other days.",
    unsubscribe: "Stop these emails",
    unsubscribeUrl: safeUrl(o.unsubscribeUrl)
  }
}

export const renderNudgeEmailHtml = (o: NudgeEmailOptions): string => {
  const c = nudgeEmail(o)
  return emailDocument({
    title: c.subject,
    body: [
      emailHeading(c.summary),
      emailList(c.reviews.map(({ course, skill }) => ({ title: skill, detail: course }))),
      c.more === undefined ? "" : emailParagraph(c.more, "quiet"),
      emailButton(c.action, c.openUrl),
      emailRule(),
      emailParagraph(c.footer, "muted"),
      emailLink(c.unsubscribe, c.unsubscribeUrl)
    ].join("\n")
  })
}

export const renderNudgeEmailText = (o: NudgeEmailOptions): string => {
  const c = nudgeEmail(o)
  return [
    c.summary,
    "",
    ...c.reviews.map(({ course, skill }) => `${skill}, in ${course}`),
    ...(c.more === undefined ? [] : [c.more]),
    ...(c.openUrl === undefined ? [] : ["", `${c.action}:`, c.openUrl]),
    "",
    c.footer,
    ...(c.unsubscribeUrl === undefined ? [] : [`${c.unsubscribe}:`, c.unsubscribeUrl])
  ].join("\n")
}
