import type { DialogOptions, PressableOptions } from "@tutor/design-system/options"

/**
 * Asks before a loss that can't be undone, or one that reaches other people.
 * Anything else happens at once, and can be undone where it shows.
 */
export interface ConfirmDialogOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly open: boolean
  /** A question that names the thing: "Delete Meno, Part 1?" */
  readonly title: string
  /** What goes with it, a line each: "214 reviews". */
  readonly losses?: ReadonlyArray<string>
  /** Whether it can come back: "You can't undo this." */
  readonly recovery: string
  /** The verb and the thing again: "Delete this course". */
  readonly confirm: string
  /** While it's going on: "Deleting". It can't be closed then. */
  readonly working?: string | undefined
  /** Why it didn't happen. */
  readonly error?: string | undefined
  readonly onConfirm: M
  readonly onClose: M
}

/** While it's working, nothing closes it and neither button sends anything (decision 31). */
export const confirmDialog = <M>(
  o: ConfirmDialogOptions<M>
): { readonly dialog: DialogOptions<M>; readonly confirm: PressableOptions<M> } => {
  const busy = o.working !== undefined
  return {
    dialog: {
      key: o.key,
      open: o.open,
      title: o.title,
      description: o.recovery,
      locked: busy,
      onClose: o.onClose,
      cancel: { label: "Cancel", disabled: busy, ...(busy ? {} : { onPress: o.onClose }) }
    },
    confirm: {
      label: o.working ?? o.confirm,
      emphasis: "danger",
      disabled: busy,
      ...(busy ? {} : { onPress: o.onConfirm })
    }
  }
}

/** The losses, when there are any to list. */
export const lossesOf = ({ losses }: Pick<ConfirmDialogOptions<unknown>, "losses">): ReadonlyArray<string> =>
  losses ?? []
