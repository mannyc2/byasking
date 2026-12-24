import { Icon, ScreenReaderOnly, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { webKit } from "../kit/kit.web.ts"
import type { PassageNoteOptions } from "./passage-note.logic.ts"
import * as views from "./passage-note.view.ts"

export const PassageNote = <M>(h: Html.H<M>, o: PassageNoteOptions<M>) =>
  views.PassageNote(webKit(h), o, (text) =>
    h.div
      .class("c-passage-note")
      .attr("role", "note")
      .children(
        Icon(h, { name: "studio", tone: "quiet" }),
        ScreenReaderOnly(h).children(`Your note on ${o.ref}: `),
        Text(h).children(text)
      )
  )
