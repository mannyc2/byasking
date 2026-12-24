import { NOT_SHARED } from "../citation/citation.logic.ts"
import { Citation } from "../citation/citation.view.ts"
import type { ScreenLinkKit } from "../kit/kit.ts"
import { sourceMeta } from "../source-list/source-list.logic.ts"
import { sourcesSheet, type SourcesSheetOptions } from "./sources-sheet.logic.ts"

export const SourcesSheet = <M>(Ui: ScreenLinkKit<M>, o: SourcesSheetOptions<M>) => {
  const { reader, sheet } = sourcesSheet(o)
  if (o.state === "loading") return Ui.Sheet(sheet, Ui.Loading({ role: "reading", lines: 5 }))
  const cited = o.cited ?? []
  return Ui.Sheet(
    sheet,
    Ui.Stack({ gap: 6 }).children(
      Ui.Meta(sourceMeta(o.details)),
      o.passage === undefined
        ? Ui.StatusLine({ words: NOT_SHARED, icon: "lock", silent: true })
        : Ui.Passage({ ...o.passage, extent: "excerpt" }),
      cited.length > 0 &&
        Ui.Stack({ gap: 2 }).children(
          Ui.Text({ role: "label" }).children("Also cited here"),
          Ui.Row({ gap: 2, wrap: true }).children(cited.map((citation) => Citation(Ui, citation)))
        ),
      reader !== undefined && Ui.Row().children(Ui.NavLink({ key: `${o.key}:reader`, ...reader }))
    )
  )
}
