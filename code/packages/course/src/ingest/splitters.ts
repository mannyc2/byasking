import { Schema } from "effect"
import {
  Marking,
  markingOf,
  type NamedUnit,
  splitMarked,
  storedScheme,
  type StoredText,
  storedText
} from "@tutor/core/corpus/markings"
import type { ReferenceScheme } from "@tutor/core/ports/CorpusSearch"
import { htmlToText } from "./html.ts"

export { decodeEntities, htmlToText } from "./html.ts"

/**
 * Every way a text can come in: marked for citing, or as a web page or plain words, which are read here and handed on
 * as one of the marked ones, with the same references the preview showed.
 */
export const IngestFormat = Schema.Literals([...Marking.literals, "html", "plain"])
export type IngestFormat = typeof IngestFormat.Type

/** One unit of a preview: its reference, how a reader would name it, and its text. */
export interface PreviewUnit extends NamedUnit {
  readonly characters: number
}

export interface SplitPreview {
  readonly format: IngestFormat
  readonly scheme: ReferenceScheme
  readonly units: ReadonlyArray<PreviewUnit>
  /** What would make citations go wrong, in words. Empty when the text is ready to add. */
  readonly problems: ReadonlyArray<string>
}

/** A unit longer than this is still taken, but is hard to quote from and ranks loosely: the preview says so. */
export const LONG_UNIT = 6_000

const HTML_TAG = /<(?:p|div|h[1-6]|br|html|body|section|article|pre)\b/gi

/** The format a text most likely is, from the marks in it. Plain text when nothing stands out. */
export const detectFormat = (text: string): IngestFormat => {
  if ((text.match(HTML_TAG)?.length ?? 0) >= 2) return "html"
  return markingOf(text) ?? (/^ {0,3}(?:#{1,6}[ \t]|```|~~~)/m.test(text) ? "markdown" : "plain")
}

/** The marked text inside one that came in as a web page or plain words. */
const markedText = (format: IngestFormat, text: string): { readonly marking: Marking; readonly text: string } =>
  format === "html"
    ? { marking: "markdown", text: htmlToText(text) }
    : { marking: format === "plain" ? "heading" : format, text }

/** Why a text said to be Euclid's has no items, when it has words but none of his numbers. */
const unnumbered = (marking: Marking, text: string, found: boolean): ReadonlyArray<string> =>
  marking === "euclid" && !found && text.trim() !== ""
    ? ["Nothing in it is numbered: start each item on its own line with a mark such as [Def. I.1] or [Prop. I.47]."]
    : []

const sectionLabel = (ref: string) => ref.replace(/^sec-(\d+)\.(\d+)$/, "Section $1, paragraph $2")

/** How a text splits in a format, before anything is stored: the units, their references and what's wrong. */
export const previewSplit = (format: IngestFormat, text: string): SplitPreview => {
  const marked = markedText(format, text)
  const { problems, units } = splitMarked(marked.marking, marked.text)
  const shown = units.map((unit) => ({ ...unit, label: sectionLabel(unit.label), characters: unit.text.length }))
  const none = units.length === 0 ? [`No ${format} references were found, so nothing in it could be cited.`] : []
  const long = shown.filter(({ characters }) => characters > LONG_UNIT).map(({ label }) => `${label} is very long.`)
  return {
    format,
    scheme: storedScheme(marked.marking),
    units: shown,
    problems: [...none, ...problems, ...unnumbered(marked.marking, marked.text, units.length > 0), ...long]
  }
}

/**
 * A text in any format as the catalogue stores it: one of its three schemes, written so that scheme's splitter finds
 * exactly the references the preview showed. Euclid and Markdown become heading-scheme Markdown, HTML becomes text.
 */
export const toStoredText = (format: IngestFormat, text: string): StoredText => {
  if (format === "html") {
    const extracted = htmlToText(text)
    const found = detectFormat(extracted)
    return toStoredText(found === "html" || found === "plain" ? "markdown" : found, extracted)
  }
  const marking = format === "plain" ? "heading" : format
  const stored = storedText(marking, text)
  return { ...stored, problems: [...stored.problems, ...unnumbered(marking, text, stored.text !== "")] }
}
