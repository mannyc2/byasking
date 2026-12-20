import type { ChoiceGroupOptions, PressableOptions } from "@tutor/design-system/options"
import { Confidence } from "@tutor/domain"

export type ConfidenceState = { readonly _tag: "Asking" } | { readonly _tag: "Picked"; readonly confidence: Confidence }

/** How sure the learner is, between picking an answer and sending it. It sends nothing itself. */
export interface ConfidencePickerOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly state: ConfidenceState
  readonly onPick: (confidence: Confidence) => M
  readonly onSkip?: M | undefined
}

export const confidenceWords: Record<Confidence, string> = { low: "Low", medium: "Medium", high: "High" }

export const confidenceChoices = <M>({
  key,
  onPick,
  state
}: ConfidencePickerOptions<M>): ChoiceGroupOptions<M, Confidence> => ({
  key,
  label: "How sure are you?",
  layout: "segmented",
  value: state._tag === "Picked" ? state.confidence : null,
  choices: Confidence.literals.map((value) => ({ value, label: confidenceWords[value] })),
  onPick
})

/** There's nothing to skip once it's answered. */
export const skipButton = <M>({ onSkip, state }: ConfidencePickerOptions<M>): PressableOptions<M> | undefined =>
  onSkip === undefined || state._tag === "Picked"
    ? undefined
    : { label: "Skip", emphasis: "bare", size: "small", onPress: onSkip }
