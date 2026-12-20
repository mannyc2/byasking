/**
 * Settings: the learner's own Anthropic key, for the sessions the tutor runs itself. Once saved, the key is
 * never sent back to the page: only its last four characters are, and the field starts empty again.
 */
import type { PressableOptions, SecretFieldOptions } from "@tutor/design-system/options"
import { Redacted } from "effect"

export type TutorKeyState =
  | { readonly _tag: "None" }
  | { readonly _tag: "Saving" }
  | { readonly _tag: "Saved"; readonly lastFour: string }
  /** Anthropic refused it, in words the learner can act on. */
  | { readonly _tag: "Invalid"; readonly reason: string }

export interface TutorKeyOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly state: TutorKeyState
  /** What's pasted so far. Never the saved key, which the page doesn't have. */
  readonly value: Redacted.Redacted<string>
  readonly onUpdate: (value: Redacted.Redacted<string>) => M
  readonly onSave: M
  /** Empties the field for a new key. The saved one stays until the new one is saved. */
  readonly onReplace: M
  readonly onRemove: M
}

export const tutorKeyIntro =
  "Sessions the tutor runs itself can use your own Anthropic key. It's used for nothing else, and only its last four characters are ever shown."

const empty = Redacted.make("")

export const tutorKeyField = <M>(o: TutorKeyOptions<M>): SecretFieldOptions<M> => ({
  key: `${o.key}:secret`,
  label: "Your Anthropic key",
  placeholder: "Paste your key",
  // Saved, the field shows the ending only, and nothing typed earlier comes back.
  value: o.state._tag === "Saved" ? empty : o.value,
  disabled: o.state._tag === "Saving",
  error: o.state._tag === "Invalid" ? o.state.reason : undefined,
  saved: o.state._tag === "Saved" ? { ending: o.state.lastFour, onReplace: o.onReplace } : undefined,
  onUpdate: o.onUpdate
})

/** Save while there's a key to save, and Remove once one is saved. */
export const tutorKeyAction = <M>(o: TutorKeyOptions<M>): PressableOptions<M> => {
  switch (o.state._tag) {
    case "Saved":
      return { label: "Remove key", onPress: o.onRemove }
    case "Saving":
      return { label: "Checking the key", emphasis: "primary", disabled: true, onPress: o.onSave }
    case "None":
    case "Invalid":
      return {
        label: "Save key",
        emphasis: "primary",
        disabled: Redacted.value(o.value).trim() === "",
        onPress: o.onSave
      }
  }
}

export const tutorKeyStatus = ({ state }: Pick<TutorKeyOptions<unknown>, "state">): string => {
  switch (state._tag) {
    case "Saving":
      return "Checking the key with Anthropic"
    case "Saved":
      return `Key saved. It ends in ${state.lastFour.split("").join(" ")}.`
    case "None":
    case "Invalid":
      return ""
  }
}
