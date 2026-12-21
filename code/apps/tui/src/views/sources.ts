/** Where the sources sheet opens: at what's cited, else the passage closest to what the learner is on, else a start. */
import type { FoundPassages } from "@tutor/core/capabilities/corpus"
import type { SourceView } from "@tutor/core/ports/CorpusSearch"
import { passageFor } from "./reader.ts"

/** A text, the place in it, and the passage to read for that place. No passage when the text has no start to give. */
export interface Place {
  readonly source: SourceView
  readonly ref: string | undefined
  readonly read: string | undefined
}

const at = (source: SourceView, ref: string | undefined): Place => ({ source, ref, read: passageFor(source, ref) })

/** A reference as the tutor writes it, as the server reads it: "82B to 82C" is the range 82b to 82c. */
const refOf = (written: string) =>
  written
    .trim()
    .toLowerCase()
    .replace(/\s+to\s+/u, "-")
    .replace(/\s+/gu, "")

/** "Meno 80d" is Meno at 80d. The longest title that starts it wins, so "Meno" doesn't take "Meno II 4". */
export const citedIn = (sources: ReadonlyArray<SourceView>, cited: string): Place | undefined => {
  const source = sources
    .filter(({ title }) => cited === title || cited.startsWith(`${title} `))
    .reduce<SourceView | undefined>(
      (best, each) => (best === undefined || each.title.length > best.title.length ? each : best),
      undefined
    )
  if (source === undefined) return undefined
  const rest = refOf(cited.slice(source.title.length))
  return at(source, rest === "" ? undefined : rest)
}

/** Where to open, given what's cited and what a search for the learner's place found. */
export const placeOf = (
  sources: ReadonlyArray<SourceView>,
  o: { readonly cited: string | null; readonly found: typeof FoundPassages.Type | undefined }
): Place | undefined => {
  const cited = o.cited === null ? undefined : citedIn(sources, o.cited)
  if (cited !== undefined) return cited
  for (const { ref, sourceId } of o.found?.passages ?? []) {
    const source = sources.find((each) => each.sourceId === sourceId)
    if (source !== undefined) return at(source, ref)
  }
  const first = sources.find(({ status }) => status === "ready") ?? sources[0]
  return first === undefined ? undefined : at(first, undefined)
}

/** The sheet's title: the citation as written, or the text and the place in it. */
export const placeTitle = ({ ref, source }: Place, cited: string | null) =>
  cited ?? (ref === undefined ? source.title : `${source.title} ${ref}`)
