/**
 * Asks for a fresh sign-in before something that can't be taken back or that gives more away: managing the
 * account from an agent, deleting it, making a token. It sends a new link to the address already signed in.
 */
import type { DialogOptions, PressableOptions } from "@tutor/design-system/options"

export type StepUpReason = "manage" | "delete" | "token"

export type StepUpState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Sending" }
  | { readonly _tag: "Sent" }
  | { readonly _tag: "Failed"; readonly message: string }

export interface StepUpPromptOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** `dialog` over the page that asked. `page` is a page of its own, for a link from an agent. */
  readonly form?: "dialog" | "page"
  /** For the dialog. */
  readonly open?: boolean
  readonly reason: StepUpReason
  /** The address signed in. The link goes there and nowhere else. */
  readonly email: string
  readonly state: StepUpState
  readonly onSend: M
  readonly onClose: M
}

const doing: Record<StepUpReason, string> = {
  manage: "Letting an agent manage your account",
  delete: "Deleting your account",
  token: "Making a token"
}

export const stepUpTitle = "Sign in again to go on"

export const stepUpWords = ({
  email,
  reason
}: Pick<StepUpPromptOptions<unknown>, "email" | "reason">): { readonly why: string; readonly how: string } => ({
  why: `${doing[reason]} needs a sign-in from the last few minutes, so someone else at this computer can't.`,
  how: `We'll email a link to ${email}. Open it, and you'll come back here.`
})

/** What a screen reader hears, and what the page says once the link is out. */
export const stepUpStatus = ({ state }: Pick<StepUpPromptOptions<unknown>, "state">): string => {
  switch (state._tag) {
    case "Idle":
      return ""
    case "Sending":
      return "Sending the link"
    case "Sent":
      return "Link sent. Check your email."
    case "Failed":
      return state.message
  }
}

/** Once sent or failed, sending again is plain: the page may already have its one primary. */
export const stepUpSend = <M>({ onSend, state }: StepUpPromptOptions<M>): PressableOptions<M> => {
  switch (state._tag) {
    case "Idle":
      return { label: "Send link", emphasis: "primary", onPress: onSend }
    case "Sending":
      return { label: "Sending", emphasis: "primary", disabled: true, onPress: onSend }
    case "Sent":
      return { label: "Send it again", onPress: onSend }
    case "Failed":
      return { label: "Try again", onPress: onSend }
  }
}

export const stepUpDialog = <M>(o: StepUpPromptOptions<M>): DialogOptions<M> => ({
  key: o.key,
  open: o.open ?? true,
  title: stepUpTitle,
  onClose: o.onClose
})

export const stepUpCancel = <M>(o: StepUpPromptOptions<M>): PressableOptions<M> => ({
  label: o.state._tag === "Sent" ? "Close" : "Cancel",
  onPress: o.onClose
})
