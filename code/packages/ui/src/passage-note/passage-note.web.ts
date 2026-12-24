import { Icon, Pressable, Row, ScreenReaderOnly, Stack, Text, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { withMenu } from "../item-menu/item-menu.web.ts"
import { bind } from "../kit/kit.ts"
import type { PassageNoteOptions } from "./passage-note.logic.ts"
import * as views from "./passage-note.view.ts"

const kit = <M>(h: Html.H<M>) =>
  bind<Html.H<M>, views.NoteKit<M>, {}, M, never>("web", h, {
    Block: ({ div }) => div,
    Pressable,
    Row,
    Stack,
    TextField,
    withMenu
  })

export const PassageNote = <M>(h: Html.H<M>, o: PassageNoteOptions<M>) =>
  views.PassageNote(kit(h), o, (text) =>
    h.div
      .class("c-passage-note")
      .attr("role", "note")
      .children(
        Icon(h, { name: "studio", tone: "quiet" }),
        ScreenReaderOnly(h).children(`Your note on ${o.ref}: `),
        Text(h).children(text)
      )
  )
