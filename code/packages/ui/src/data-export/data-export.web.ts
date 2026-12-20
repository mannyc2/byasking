import { Announce, NavLink, Pressable, Stack, Text, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { exportAction, exportIntro, type DataExportOptions, exportStatus, exportWords } from "./data-export.logic.ts"

/** When the words end on a time, the time is part of the sentence. */
const until = <M>(h: Html.H<M>, o: DataExportOptions<M>) => {
  switch (o.state._tag) {
    case "Ready":
      return [" ", Time(h, { at: o.state.expiresAt, now: o.now }), "."]
    case "Limited":
      return [" ", Time(h, { at: o.state.until, now: o.now }), "."]
    default:
      return []
  }
}

export const DataExport = <M>(h: Html.H<M>, o: DataExportOptions<M>) => {
  const words = exportWords(o.state)
  const action = exportAction(o)
  return Stack(h, { gap: 4, align: "start" })
    .class("c-settings")
    .children(
      Text(h, { tone: "quiet" }).class("c-settings-words").children(exportIntro),
      words !== undefined &&
        Text(h)
          .class("c-settings-words")
          .children(words, ...until(h, o)),
      action._tag === "Download" ? NavLink(h, action.link) : Pressable(h, action.press),
      Announce(h, { text: exportStatus(o.state) })
    )
}
