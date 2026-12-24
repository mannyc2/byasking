import { PassageNoteState } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { PassageNote } from "@tutor/ui/corpus/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const words = "He counts. Nobody told him the number."

export const passageNoteExhibit = defineExhibit({
  id: "passage-note",
  title: "PassageNote",
  group: "Components",
  summary: "The learner's own words about a passage, under the lines they're about.",
  code: ["PassageNote(h, { key, ref, state, onUpdate, onSave, onCancel, menu })"],
  states: {
    saved: ["Saved", "A dashed edge and no fill, since it's theirs."],
    empty: ["New", "Nothing typed yet, so there's nothing to save."],
    editing: ["Editing", "The note's words, ready to change."],
    error: ["Not saved", "What's typed stays."],
    menu: ["Menu open", "Edit and Remove."]
  },
  mcp: false,
  defaultViewport: "phone",
  coversPage: true,
  ...drawn(PassageNote<Sync>, IosCorpus.PassageNote, (ctx) => ({
    key: ctx.key("note"),
    ref: "82d",
    state:
      ctx.state === "empty" || ctx.state === "editing" || ctx.state === "error"
        ? PassageNoteState.Editing({ draft: ctx.state === "empty" ? "" : words })
        : PassageNoteState.Saved({ text: words }),
    ...(ctx.state === "error" ? { error: "Couldn't save your note. Try again." } : {}),
    onUpdate: (draft) => ctx.to(draft === "" ? "empty" : "editing"),
    onSave: ctx.to("saved"),
    onCancel: ctx.to("saved"),
    menu: {
      open: ctx.state === "menu",
      onToggle: (open) => ctx.to(open ? "menu" : "saved"),
      onPick: (action) => ctx.to(action === "edit" ? "editing" : "empty")
    }
  }))
})
