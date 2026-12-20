import { PassageNoteState, type PassageNoteOptions } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { PassageNote } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const words = "He counts. Nobody told him the number."

const note = <M>(ctx: RenderContext<M>): PassageNoteOptions<M> => ({
  key: `note:${ctx.instance}`,
  ref: "82d",
  state:
    ctx.state === "empty" || ctx.state === "editing" || ctx.state === "error"
      ? PassageNoteState.Editing({ draft: ctx.state === "empty" ? "" : words })
      : PassageNoteState.Saved({ text: words }),
  ...(ctx.state === "error" ? { error: "Couldn't save your note. Try again." } : {}),
  onUpdate: (draft) => ctx.onSync({ state: draft === "" ? "empty" : "editing" }),
  onSave: ctx.onSync({ state: "saved" }),
  onCancel: ctx.onSync({ state: "saved" }),
  menu: {
    open: ctx.state === "menu",
    onToggle: (open) => ctx.onSync({ state: open ? "menu" : "saved" }),
    onPick: (action) => ctx.onSync({ state: action === "edit" ? "editing" : "empty" })
  }
})

export const passageNoteExhibit = defineExhibit({
  id: "passage-note",
  title: "PassageNote",
  group: "Components",
  kind: "component",
  summary: "The learner's own words about a passage, under the lines they're about.",
  code: ["PassageNote(h, { key, ref, state, onUpdate, onSave, onCancel, menu })"],
  variants: [],
  states: [
    { id: "saved", label: "Saved", description: "A dashed edge and no fill, since it's theirs." },
    { id: "empty", label: "New", description: "Nothing typed yet, so there's nothing to save." },
    { id: "editing", label: "Editing", description: "The note's words, ready to change." },
    { id: "error", label: "Not saved", description: "What's typed stays." },
    { id: "menu", label: "Menu open", description: "Edit and Remove." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => PassageNote(h, note(ctx)),
  renderNative: (h, ctx) => IosCorpus.PassageNote(h, note(ctx))
})
