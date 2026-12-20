import { Pressable, Row, ScreenReaderOnly, Stack, Text, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { noteEditor, noteMenu, type PassageNoteOptions, PassageNoteState } from "./passage-note.logic.ts"

export const PassageNote = <M>(h: Html.H<M>, o: PassageNoteOptions<M>) =>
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
      h.div.key(o.key).children(
        ItemMenu(
          h,
          noteMenu(o),
          h.div
            .class("c-passage-note")
            .attr("role", "note")
            .children(ScreenReaderOnly(h).children(`Your note on ${o.ref}: `), Text(h).children(text))
        )
      )
  })
