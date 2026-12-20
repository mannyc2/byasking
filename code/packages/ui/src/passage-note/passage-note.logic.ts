/** The learner's own words about a passage, kept in the text itself. */
import type { PressableOptions, TextFieldOptions } from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { ItemMenuOptions } from "../item-menu/item-menu.logic.ts"

export const PassageNoteState = UiSchema.TaggedEnum({
  /** `draft` is what's typed so far. A note being changed starts with its words. */
  Editing: { draft: Schema.String },
  Saved: { text: Schema.String }
})
export type PassageNoteState = typeof PassageNoteState.Type

export interface PassageNoteOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** The unit it's about: "82b". It's drawn under that unit. */
  readonly ref: string
  readonly state: PassageNoteState
  /** Why it wasn't saved, in words. */
  readonly error?: string | undefined
  readonly onUpdate: (draft: string) => M
  readonly onSave: M
  readonly onCancel: M
  readonly menu: Pick<ItemMenuOptions<M>, "open" | "onToggle" | "onPick">
}

/** The field and its buttons. Neither button is primary, since a note is never what the view is for. */
export const noteEditor = <M>(
  o: PassageNoteOptions<M>,
  draft: string
): { readonly field: TextFieldOptions<M>; readonly actions: ReadonlyArray<PressableOptions<M>> } => ({
  field: {
    key: `${o.key}:draft`,
    label: `Your note on ${o.ref}`,
    multiline: true,
    value: draft,
    error: o.error,
    onUpdate: o.onUpdate
  },
  actions: [
    { label: "Save note", size: "small", disabled: draft.trim() === "", onPress: o.onSave },
    { label: "Cancel", size: "small", emphasis: "bare", onPress: o.onCancel }
  ]
})

export const noteMenu = <M>(o: PassageNoteOptions<M>): ItemMenuOptions<M> => ({
  key: `${o.key}:menu`,
  name: `your note on ${o.ref}`,
  made: "learner",
  ...o.menu
})
