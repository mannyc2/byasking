import type { PressableOptions, TextFieldOptions } from "@tutor/design-system/options"

/**
 * Where the learner types. It only waits: what's sent joins the stage, and
 * no conversation builds up around it.
 */
export interface AnswerBarOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What's being asked for: "Your answer". */
  readonly label: string
  readonly placeholder: string
  readonly value: string
  /** What the learner pressed on the stage, which goes along with the words. */
  readonly selection?: { readonly text: string; readonly onClear: M } | undefined
  readonly sending?: boolean
  /** Calls back what's on its way, where that can be done: the button stops it while it's `sending`. */
  readonly onStop?: M | undefined
  /** Why it didn't send. The words stay, so the learner can try again. */
  readonly error?: string | undefined
  readonly onUpdate: (value: string) => M
  readonly onSubmit: M
}

/** There's something to send, and it isn't on its way yet. Pressing a part of the stage is an answer by itself. */
export const canSend = (o: Pick<AnswerBarOptions<unknown>, "value" | "selection" | "sending">): boolean =>
  o.sending !== true && (o.value.trim() !== "" || o.selection !== undefined)

/** The field and its buttons, for a surface to place. Send can't be pressed until there's something to send. */
export const answerBar = <M>(
  o: AnswerBarOptions<M>
): {
  readonly field: TextFieldOptions<M>
  readonly send: PressableOptions<M>
  readonly clear: PressableOptions<M> | undefined
} => {
  const ready = canSend(o)
  return {
    field: {
      key: o.key,
      label: o.label,
      hideLabel: true,
      placeholder: o.placeholder,
      value: o.value,
      error: o.error,
      grows: true,
      onUpdate: o.onUpdate,
      onSubmit: () => (ready ? o.onSubmit : undefined)
    },
    send:
      o.sending === true && o.onStop !== undefined
        ? { label: "Stop", icon: "stop", emphasis: "plain", onPress: o.onStop }
        : {
            label: o.sending === true ? "Sending" : "Send",
            icon: "send",
            emphasis: ready ? "primary" : "plain",
            disabled: !ready,
            ...(ready ? { onPress: o.onSubmit } : {})
          },
    // What was pressed goes along with the words, so it stays while they're on their way.
    clear:
      o.selection === undefined
        ? undefined
        : {
            label: "Leave it out",
            icon: "close",
            iconOnly: true,
            size: "small",
            emphasis: "bare",
            disabled: o.sending === true,
            ...(o.sending === true ? {} : { onPress: o.selection.onClear })
          }
  }
}
