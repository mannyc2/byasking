import type { LinkKit } from "../kit/kit.ts"
import { citation, type CitationOptions, NOT_SHARED } from "./citation.logic.ts"

/** Only the web can put a chip inside a sentence. Elsewhere it goes on a line under the words it backs. */
export const Citation = <M>(Ui: LinkKit<M>, o: CitationOptions<M>) => {
  if (o.passage === undefined) {
    return Ui.Peek(
      citation(o),
      Ui.Row({ gap: 2, align: "start" }).children(
        Ui.Icon({ name: "lock" }),
        Ui.Text({ tone: "quiet" }).children(NOT_SHARED)
      )
    )
  }
  const reader = o.reader !== undefined && Ui.NavLink({ key: `${o.key}:reader`, ...o.reader })
  return Ui.Peek(
    citation(o),
    Ui.Stack({ gap: 3, align: Ui.surface === "web" ? "start" : "stretch" }).children(
      Ui.Text({ role: "reading" }).children(o.passage),
      // On the web the link takes its size from the words around it.
      reader !== false && Ui.surface === "web" ? Ui.Span({ role: "body" }).children(reader) : reader
    )
  )
}
