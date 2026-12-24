import type { Content, ScreenKit } from "../kit/kit.ts"
import { exportButton, exportIntro, type DataExportOptions, exportTitle, exportWords } from "./data-export.logic.ts"

/** A sign-in that's asked for first takes the place of the button and of where the export stands. */
export const DataExport = <M>(
  Ui: ScreenKit<M>,
  o: DataExportOptions<M>,
  signIn?: { readonly notice: Content<M>; readonly action: Content<M> }
) => {
  const words = exportWords(o.state)
  const standing =
    words !== undefined &&
    Ui.StatusLine({
      words,
      tone: o.state._tag === "Failed" ? "problem" : "news",
      ...(o.state._tag === "Preparing" && { icon: "clock" })
    })
  const start = signIn?.action ?? Ui.Pressable(exportButton(o)).key("export")
  return Ui.Wrap(
    "c-settings",
    Ui.Panel(
      { title: exportTitle, detail: exportIntro },
      signIn?.notice ?? (standing === false ? undefined : standing),
      Ui.surface === "web" ? { actions: start } : { lead: Ui.Tile({ icon: "download" }), foot: start }
    )
  )
}
