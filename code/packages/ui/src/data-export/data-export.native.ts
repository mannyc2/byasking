import type { Native } from "@effect/ui-native"
import { NavLink, Pressable, Stack, Text, Time } from "@tutor/design-system/native"
import { exportAction, exportIntro, type DataExportOptions, exportStatus, exportWords } from "./data-export.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

/** When the words end on a time, the time is part of the sentence. */
const until = <M>(h: Native.Tags<M>, o: DataExportOptions<M>) => {
  switch (o.state._tag) {
    case "Ready":
      return [" ", Time(h, { at: o.state.expiresAt, now: o.now }), "."]
    case "Limited":
      return [" ", Time(h, { at: o.state.until, now: o.now }), "."]
    default:
      return []
  }
}

export const DataExport = <M>(h: Native.Tags<M>, o: DataExportOptions<M>) => {
  const words = exportWords(o.state)
  const action = exportAction(o)
  return Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children(exportIntro),
    words !== undefined && Text(h).children(words, ...until(h, o)),
    action._tag === "Download" ? NavLink(h, action.link) : Pressable(h, action.press),
    Status(h, "data-export:status", { text: exportStatus(o.state) })
  )
}
