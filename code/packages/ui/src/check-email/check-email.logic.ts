/** What follows a sign-in link being sent: where it went, and a way to send it again or to another address. */
import type { PressableOptions } from "@tutor/design-system/options"
import { DateTime } from "effect"

export type CheckEmailState =
  | { readonly _tag: "Waiting" }
  | { readonly _tag: "Resent" }
  /** Asked again too soon. Another can go at `until`. */
  | { readonly _tag: "ResendLater"; readonly until: DateTime.DateTime }

export interface CheckEmailOptions<M> {
  readonly email: string
  readonly state: CheckEmailState
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  /** How long a link works. */
  readonly minutes?: number
  readonly onResend: M
  readonly onChangeEmail: M
}

/** The sign-in link's life, as the mail sends it. */
export const LINK_MINUTES = 10

export const checkEmailWords = ({
  email,
  minutes = LINK_MINUTES
}: Pick<CheckEmailOptions<unknown>, "email" | "minutes">): { readonly title: string; readonly body: string } => ({
  title: "Check your email",
  body: `We sent a sign-in link to ${email}. Open it on this device. It works once, for ${minutes} minutes.`
})

export const resentWords = "We sent another link. Use the newest one."

export const canResend = ({ now, state }: Pick<CheckEmailOptions<unknown>, "now" | "state">): boolean =>
  state._tag !== "ResendLater" || DateTime.toEpochMillis(state.until) <= DateTime.toEpochMillis(now)

export const checkEmailActions = <M>(
  o: CheckEmailOptions<M>
): { readonly resend: PressableOptions<M>; readonly change: PressableOptions<M> } => ({
  resend: { label: "Send it again", disabled: !canResend(o), onPress: o.onResend },
  change: { label: "Use a different email", emphasis: "bare", onPress: o.onChangeEmail }
})
