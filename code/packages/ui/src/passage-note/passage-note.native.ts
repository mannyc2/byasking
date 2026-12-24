import type { Native } from "@effect/ui-native"
import { Icon, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/native"
import { hue } from "@tutor/design-system/native/theme"
import { radius, space } from "@tutor/design-system/tokens"
import { withMenu } from "../item-menu/item-menu.native.ts"
import { bind } from "../kit/kit.ts"
import type { PassageNoteOptions } from "./passage-note.logic.ts"
import * as views from "./passage-note.view.ts"

const kit = <M>(h: Native.Tags<M>) =>
  bind<Native.Tags<M>, views.NoteKit<M>, {}, M, never>("native", h, {
    Block: ({ view }) => view,
    Pressable,
    Row,
    Stack,
    TextField,
    withMenu
  })

export const PassageNote = <M>(h: Native.Tags<M>, o: PassageNoteOptions<M>) =>
  views.PassageNote(kit(h), o, (text) =>
    h.view
      .props({ role: "note", accessible: true, accessibilityLabel: `Your note on ${o.ref}: ${text}` })
      .style({
        flexDirection: "row",
        gap: space[2],
        paddingVertical: space[2],
        paddingHorizontal: space[3],
        borderWidth: 2,
        borderStyle: "dashed",
        borderColor: hue.own.line,
        borderRadius: radius[2]
      })
      .children(Icon(h, { name: "studio", tone: "quiet" }), Text(h).style({ flexShrink: 1 }).children(text))
  )
