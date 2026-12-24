/**
 * Settings: deleting the account. It asks once, with what goes, then waits out a grace period in which the
 * learner can cancel. A sign-in from the last few minutes is needed first, so someone else at the computer can't.
 */
import { type PressableOptions, timeWords } from "@tutor/design-system/options"
import { DateTime } from "effect"
import type { ConfirmDialogOptions } from "../confirm-dialog/confirm-dialog.logic.ts"
import type { StepUpPromptOptions, StepUpState } from "../step-up-prompt/step-up-prompt.logic.ts"

export type DeleteAccountState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Confirming" }
  /** The sign-in is too old: a fresh one comes first. */
  | { readonly _tag: "StepUpRequired"; readonly stepUp: StepUpState }
  /** Everything goes at `purgeAt`. Until then it can be cancelled. */
  | { readonly _tag: "Scheduled"; readonly purgeAt: DateTime.DateTime }
  | { readonly _tag: "Undone" }

export interface DeleteAccountOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly state: DeleteAccountState
  /** The address signed in, where a fresh sign-in link goes. */
  readonly email: string
  /** Days between confirming and the account being gone. */
  readonly graceDays?: number
  /** While the server takes the answer, so it isn't given twice. */
  readonly working?: boolean
  /** Why confirming it didn't work. */
  readonly error?: string | undefined
  /** Opens the confirmation. */
  readonly onDelete: M
  readonly onConfirm: M
  readonly onCancel: M
  readonly onUndo: M
  readonly onSendLink: M
}

export const GRACE_DAYS = 30

/** What goes with the account, a line each, in the dialog that asks. */
export const consequences: ReadonlyArray<string> = [
  "Your courses, and the sources in them",
  "Your levels, reviews and sessions",
  "Every agent's access, and your tokens"
]

export const deleteTitle = "Delete your account"

export const deleteIntro = (graceDays: number = GRACE_DAYS): string =>
  `Everything goes ${graceDays} days after you confirm. Until then you can cancel.`

export const deleteConfirm = <M>(o: DeleteAccountOptions<M>): ConfirmDialogOptions<M> => {
  const lastDay = DateTime.add(o.now, { days: o.graceDays ?? GRACE_DAYS })
  return {
    key: `${o.key}:confirm`,
    open: o.state._tag === "Confirming",
    title: "Delete your account?",
    losses: consequences,
    recovery: `You can cancel until ${timeWords({ at: lastDay, now: o.now, form: "date" })}. After that it can't be undone.`,
    confirm: "Delete account",
    working: o.working === true ? "Deleting" : undefined,
    error: o.error,
    onConfirm: o.onConfirm,
    onClose: o.onCancel
  }
}

export const deleteStepUp = <M>(o: DeleteAccountOptions<M>): StepUpPromptOptions<M> => ({
  key: `${o.key}:step-up`,
  form: "dialog",
  open: o.state._tag === "StepUpRequired",
  reason: "delete",
  email: o.email,
  state: o.state._tag === "StepUpRequired" ? o.state.stepUp : { _tag: "Idle" },
  onSend: o.onSendLink,
  onClose: o.onCancel
})

/** Opens the dialog. Plain, not danger: only the dialog's own confirm is. */
export const deleteButton = <M>(o: DeleteAccountOptions<M>): PressableOptions<M> => ({
  label: "Delete account",
  onPress: o.onDelete
})

/** Undo, while it's scheduled. It stays ink, as anything with Undo does. */
export const undoButton = <M>(o: DeleteAccountOptions<M>): PressableOptions<M> => ({
  label: "Cancel deletion",
  emphasis: "primary",
  onPress: o.onUndo
})

export const undoneWords = "Deletion cancelled. Your account stays as it is."

export const scheduledHead = {
  title: "Deletion is on its way",
  detail: "Until then, everything stays as it is."
} as const
export const scheduledWords = "Your account will be deleted on"

/** What a screen reader hears once it's scheduled or cancelled. */
export const deleteStatus = ({ now, state }: Pick<DeleteAccountOptions<unknown>, "now" | "state">): string => {
  switch (state._tag) {
    case "Scheduled":
      return `${scheduledWords} ${timeWords({ at: state.purgeAt, now, form: "date" })}.`
    case "Undone":
      return undoneWords
    default:
      return ""
  }
}
