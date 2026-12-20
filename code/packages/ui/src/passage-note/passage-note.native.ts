import type { Native } from "@effect/ui-native"
import { Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/native"
import { hue } from "@tutor/design-system/native/theme"
import { radius, space } from "@tutor/design-system/tokens"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { noteEditor, noteMenu, type PassageNoteOptions, PassageNoteState } from "./passage-note.logic.ts"

export const PassageNote = <M>(h: Native.Tags<M>, o: PassageNoteOptions<M>) =>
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
      h.view.key(o.key).children(
        ItemMenu(
          h,
          noteMenu(o),
          h.view
            .props({ role: "note", accessible: true, accessibilityLabel: `Your note on ${o.ref}: ${text}` })
            .style({
              paddingVertical: space[2],
              paddingHorizontal: space[3],
              borderWidth: 2,
              borderStyle: "dashed",
              borderColor: hue.own.line,
              borderRadius: radius[2]
            })
            .children(Text(h).children(text))
        )
      )
  })
