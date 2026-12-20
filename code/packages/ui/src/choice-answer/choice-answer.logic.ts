import type { Choice, ChoiceGroupOptions, NodeOptions, PressableOptions } from "@tutor/design-system/options"

export type ChoiceAnswerState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Picked"; readonly value: string }
  /** It's the learner's answer now, so it's drawn as their own. */
  | { readonly _tag: "Submitted"; readonly value: string }

/** A question with a few answers to pick from. */
export interface ChoiceAnswerOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What's asked. Screen readers hear it as the choices' name. */
  readonly label: string
  /** Leaves the question to screen readers, when the caption asks it. */
  readonly hideLabel?: boolean
  readonly choices: ReadonlyArray<Choice<string>>
  /** `onStage` makes each choice a part of the stage. `list` is for longer ones, with what each means. */
  readonly form: "onStage" | "list"
  readonly state: ChoiceAnswerState
  readonly onPick: (value: string) => M
  /** Sends what's picked. Left out when the answer bar sends it. */
  readonly onSubmit?: M | undefined
}

const valueOf = (state: ChoiceAnswerState) => (state._tag === "Idle" ? null : state.value)

/** The choices as parts of the stage, which is also how either form shows the answer once it's sent. */
export const choiceNodes = <M>({
  choices,
  onPick,
  state
}: ChoiceAnswerOptions<M>): ReadonlyArray<NodeOptions<M> & { readonly value: string }> => {
  const picked = valueOf(state)
  return choices.map(({ disabled, label, value }) => {
    const mine = value === picked
    if (state._tag === "Submitted") {
      return { value, label, ...(mine ? { signal: { state: "own" } } : { dimmed: true }) }
    }
    return disabled === true ? { value, label, dimmed: true } : { value, label, selected: mine, onPress: onPick(value) }
  })
}

export const choiceList = <M>(o: ChoiceAnswerOptions<M>): ChoiceGroupOptions<M, string> => ({
  key: `${o.key}:list`,
  label: o.label,
  hideLabel: o.hideLabel ?? false,
  value: valueOf(o.state),
  choices: o.choices,
  onPick: o.onPick
})

/** Ink once there's something to send, as in the answer bar. Gone once it's sent. */
export const choiceButton = <M>({ onSubmit, state }: ChoiceAnswerOptions<M>): PressableOptions<M> | undefined => {
  if (onSubmit === undefined || state._tag === "Submitted") return undefined
  return state._tag === "Picked"
    ? { label: "Send", emphasis: "primary", onPress: onSubmit }
    : { label: "Send", disabled: true }
}

/** What a screen reader hears once it's sent. */
export const choiceNews = <M>({ choices, state }: ChoiceAnswerOptions<M>): string =>
  state._tag === "Submitted"
    ? `Your answer: ${choices.find(({ value }) => value === state.value)?.label ?? state.value}`
    : ""
