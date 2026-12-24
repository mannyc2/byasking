/** Signing in by a link sent to the learner's email. There's no password. The page keeps the state and sends the link. */
import { type PressableOptions, type TextFieldOptions, timeWords } from "@tutor/design-system/options"
import { DateTime } from "effect"

export type SignInState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Sending" }
  | { readonly _tag: "Sent" }
  | { readonly _tag: "Failed"; readonly message: string }
  /** Too many links asked for. Another can be sent at `retryAt`. */
  | { readonly _tag: "Limited"; readonly retryAt: DateTime.DateTime }

export interface SignInFormOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** `page` is the sign-in page, with its heading and the terms. `inline` is the field and the button alone. */
  readonly form?: "page" | "inline"
  readonly state: SignInState
  /** What's typed so far. */
  readonly email: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  /** Where the terms and the privacy notice are. The page form shows them. */
  readonly links?: { readonly terms: string; readonly privacy: string } | undefined
  readonly onType: (email: string) => M
  readonly onSubmit: M
}

/** Something before an @, and a dot somewhere after it. The link itself is the real check. */
export const looksLikeEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

/** True while asking again would be refused. */
export const isLimited = (state: SignInState, now: DateTime.Zoned): boolean =>
  state._tag === "Limited" && DateTime.toEpochMillis(state.retryAt) > DateTime.toEpochMillis(now)

export const canSendLink = ({ email, now, state }: SignInFormOptions<unknown>): boolean =>
  looksLikeEmail(email) && state._tag !== "Sending" && !isLimited(state, now)

export const signInTitle = "Sign in"
export const signInIntro = "We'll email you a link to sign in. There's no password."
export const termsWords = "By going on, you agree to the terms and the privacy notice."

/** What a screen reader hears as the state changes. Drawn from the start, so it's heard. */
export const signInStatus = ({ email, now, state }: SignInFormOptions<unknown>): string => {
  switch (state._tag) {
    case "Idle":
      return ""
    case "Sending":
      return "Sending the link"
    case "Sent":
      return `Link sent to ${email.trim()}. Check your email.`
    case "Failed":
      return state.message
    case "Limited":
      return `You've asked for several links. You can ask again ${timeWords({ at: state.retryAt, now })}.`
  }
}

export const signInForm = <M>(
  o: SignInFormOptions<M>
): { readonly field: TextFieldOptions<M>; readonly submit: PressableOptions<M> } => {
  const sendable = canSendLink(o)
  return {
    field: {
      key: `${o.key}:email`,
      label: "Email",
      kind: "email",
      value: o.email,
      error: o.state._tag === "Failed" ? o.state.message : undefined,
      disabled: o.state._tag === "Sending",
      onUpdate: o.onType,
      onSubmit: () => (sendable ? o.onSubmit : undefined)
    },
    submit: {
      label: o.state._tag === "Sending" ? "Sending link" : "Email me a link",
      emphasis: "primary",
      disabled: !sendable,
      onPress: o.onSubmit
    }
  }
}
