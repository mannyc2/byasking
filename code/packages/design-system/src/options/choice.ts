/** Picking from a few things that are all in view, and turning one thing on or off. */
import type { IconName } from "./icon.ts"
import type { FieldOptions } from "./action.ts"

export interface Choice<V extends string> {
  readonly value: V
  readonly label: string
  /** What picking it means: "Anyone with the link can learn from it". */
  readonly detail?: string
  /** Stands before the label, which still says it all. */
  readonly icon?: IconName
  readonly disabled?: boolean
}

/** One of a few. The picked one has the same 2 px ink ring as everything a learner picks. */
export interface ChoiceGroupOptions<M, V extends string> extends FieldOptions {
  readonly value: V | null
  readonly choices: ReadonlyArray<Choice<V>>
  /**
   * `segmented` is one line of short labels, with no details. `grid` puts the choices side by side wherever two fit,
   * which is never on a phone.
   */
  readonly layout?: "list" | "grid" | "segmented"
  readonly onPick: (value: V) => M
}

/** On or off, and it takes effect at once. Use `Checkbox` when something else saves it. */
export interface SwitchOptions<M> {
  readonly label: string
  readonly detail?: string
  readonly checked: boolean
  readonly disabled?: boolean
  readonly onToggle: (checked: boolean) => M
}

export interface CheckboxOptions<M> extends SwitchOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
}
