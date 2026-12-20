import type { OpenTui } from "@effect/ui-opentui"
import { Node, Pressable, Row, Stack, TextField } from "@tutor/design-system/tui"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { noteEditor, noteMenu, type PassageNoteOptions, PassageNoteState } from "./passage-note.logic.ts"

/** The learner's note. Saved, it has the dashed outline of everything that's theirs. */
export const PassageNote = <M>(h: OpenTui.Tags<M>, o: PassageNoteOptions<M>) =>
  PassageNoteState.match(o.state, {
    Editing: ({ draft }) => {
      const { actions, field } = noteEditor(o, draft)
      return Stack(h, { gap: 3 })
        .key(o.key)
        .children(
          TextField(h, field),
          Row(h, { gap: 2 }).children(actions.map((action) => Pressable(h, action).key(action.label)))
        )
    },
    Saved: ({ text }) =>
      h.box
        .key(o.key)
        .attr("aria-label", `Your note on ${o.ref}`)
        .children(ItemMenu(h, noteMenu(o), Node(h, { label: text, signal: { state: "own" } })))
  })
