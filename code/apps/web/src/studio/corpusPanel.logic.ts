/**
 * What the texts panel works out before anything is sent: how a pasted text splits in each way of marking it, what
 * would make its citations go wrong, and the text as the catalogue stores it. Euclid and Markdown are stored under the
 * heading scheme, written so that scheme finds exactly the places the preview showed.
 */
import type { ReferenceScheme } from "@tutor/core/ports/CorpusSearch"
import { Schema } from "effect"
import { EUCLID_MARK, euclidAsHeadingText, splitEuclid } from "./euclid.logic.ts"
import { markdownAsHeadingText, splitMarkdown } from "./markdown.logic.ts"
import { splitBekker, splitByHeading, splitStephanus } from "./splitters.logic.ts"

export const Splitter = Schema.Literals(["stephanus", "bekker", "euclid", "markdown", "heading"])
export type Splitter = typeof Splitter.Type

export const splitterChoices: ReadonlyArray<{
  readonly value: Splitter
  readonly label: string
  readonly detail: string
}> = [
  { value: "stephanus", label: "Stephanus", detail: "Plato, by page and section: [80d], or [80] and then [d]." },
  { value: "bekker", label: "Bekker", detail: "Aristotle, by page, column and line: [1094a1], then [5], [10]." },
  {
    value: "euclid",
    label: "Euclid",
    detail: "One item per line start: [Def. I.1], [Post. 1], [C.N. 1], [Prop. I.47]."
  },
  { value: "markdown", label: "Markdown", detail: "By its headings. A fenced code block is never cut." },
  { value: "heading", label: "Plain headings", detail: "By its # headings, one paragraph at a time." }
]

/** One unit of the preview: its place, how a reader names it, and its words. */
export interface PreviewUnit {
  readonly ref: string
  readonly label: string
  readonly text: string
  /** Code that keeps its lines. */
  readonly code: boolean
}

export interface Preview {
  readonly units: ReadonlyArray<PreviewUnit>
  /** What would make citations go wrong, in sentences. Empty when the text is ready to add. */
  readonly warnings: ReadonlyArray<string>
}

/** A unit longer than this is still taken, but is hard to quote from and ranks loosely. */
export const LONG_UNIT = 6_000

const plain = (units: ReadonlyArray<{ readonly ref: string; readonly text: string }>): ReadonlyArray<PreviewUnit> =>
  units.map(({ ref, text }) => ({ ref, label: ref, text, code: false }))

const droppedWords = (dropped: number, scheme: string): ReadonlyArray<string> =>
  dropped === 0
    ? []
    : [
        dropped === 1
          ? `One ${scheme} mark is out of order or repeats one before it, and was read as text.`
          : `${dropped} ${scheme} marks are out of order or repeat one before them, and were read as text.`
      ]

const read = (splitter: Splitter, text: string): Preview => {
  switch (splitter) {
    case "stephanus": {
      const { dropped, units } = splitStephanus(text)
      return { units: plain(units), warnings: droppedWords(dropped, "Stephanus") }
    }
    case "bekker": {
      const { dropped, units } = splitBekker(text)
      return { units: plain(units), warnings: droppedWords(dropped, "Bekker") }
    }
    case "euclid": {
      const { problems, units } = splitEuclid(text)
      const gaps = euclidAsHeadingText(units).problems
      const shown = units.map(({ label, ref, text: words }) => ({ ref, label, text: words, code: false }))
      return { units: shown, warnings: [...problems, ...gaps] }
    }
    case "markdown":
      return { units: splitMarkdown(text).map((unit) => ({ ...unit, label: unit.ref })), warnings: [] }
    case "heading":
      return { units: plain(splitByHeading(text)), warnings: [] }
  }
}

const NAMES: Record<Splitter, string> = {
  stephanus: "Stephanus",
  bekker: "Bekker",
  euclid: "Euclid",
  markdown: "heading",
  heading: "heading"
}

/** How a text splits, before anything is stored: the units, their places, and what's wrong. */
export const previewSplit = (splitter: Splitter, text: string): Preview => {
  if (text.trim() === "") return { units: [], warnings: [] }
  const { units, warnings } = read(splitter, text)
  const none =
    units.length === 0 ? [`No ${NAMES[splitter]} references were found, so nothing in it could be cited.`] : []
  const long = units
    .filter(({ text: words }) => words.length > LONG_UNIT)
    .map(({ label }) => `${label} is very long, so it is hard to quote from.`)
  return { units, warnings: [...none, ...warnings, ...long] }
}

/** The way of marking a text that most likely fits it, from the marks in it. */
export const guessSplitter = (text: string): Splitter => {
  const count = (pattern: RegExp) => text.match(pattern)?.length ?? 0
  if (count(EUCLID_MARK) >= 2) return "euclid"
  if (count(/\[\d{4}[ab]\d{0,2}\]/g) >= 2) return "bekker"
  if (count(/\[\d{1,3}[a-e]\]/g) >= 2) return "stephanus"
  if (/^ {0,3}(?:```|~~~)/m.test(text)) return "markdown"
  return "heading"
}

/** The text as the catalogue stores it: one of its three schemes, giving back the places the preview showed. */
export const storedText = (
  splitter: Splitter,
  text: string
): { readonly referenceScheme: ReferenceScheme; readonly text: string; readonly problems: ReadonlyArray<string> } => {
  switch (splitter) {
    case "stephanus":
    case "bekker":
    case "heading":
      return { referenceScheme: splitter, text, problems: [] }
    case "markdown":
      return { referenceScheme: "heading", text: markdownAsHeadingText(text), problems: [] }
    case "euclid": {
      const split = splitEuclid(text)
      const stored = euclidAsHeadingText(split.units)
      return { referenceScheme: "heading", text: stored.text, problems: [...split.problems, ...stored.problems] }
    }
  }
}

/** The opening words of a unit, for the preview's list. */
export const firstWords = (text: string, count = 8): string => {
  const words = text.replace(/\s+/g, " ").trim().split(" ")
  return words.length <= count ? words.join(" ") : `${words.slice(0, count).join(" ")}…`
}

/** A unit's length, in words a reader takes in at a glance. */
export const lengthWords = (text: string): string => {
  const n = text.length
  return n === 1 ? "1 character" : `${n.toLocaleString("en")} characters`
}

/** The most a file may weigh for the studio to read it: a long book in plain text is well under. */
export const MOST_FILE_BYTES = 2 * 1024 * 1024

/** The kinds of file read as text, by name, for a browser that gives no type. */
export const TEXT_EXTENSIONS: ReadonlyArray<string> = [".txt", ".md", ".json"]

/** A web page's markup would be stored as passage text, so these are refused. */
const PAGE_EXTENSIONS: ReadonlyArray<string> = [".html", ".htm", ".xhtml"]
const PAGE_TYPES: ReadonlyArray<string> = ["text/html", "application/xhtml+xml"]

/** What the picker offers. */
export const fileAccept: ReadonlyArray<string> = [...TEXT_EXTENSIONS, "text/plain", "text/markdown", "application/json"]

const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? "" : name.slice(dot).toLowerCase()
}

/** Why a dropped web page isn't taken. */
export const pageRefusal = (name: string | null): string =>
  `${name === null ? "That" : `"${name}"`} is a web page. Open it in a browser and copy its words in, or save it as plain text.`

/** Why a file can't be read into the text box, in a sentence, or null when it can. */
export const fileRefusal = (file: { readonly name: string; readonly type: string; readonly size: number }) => {
  const extension = extensionOf(file.name)
  if (PAGE_EXTENSIONS.includes(extension) || PAGE_TYPES.includes(file.type.toLowerCase())) return pageRefusal(file.name)
  if (!file.type.startsWith("text/") && !TEXT_EXTENSIONS.includes(extension)) {
    return `"${file.name}" isn't a text file. Add a .txt, .md or .json file, or paste the text.`
  }
  if (file.size > MOST_FILE_BYTES) {
    return `"${file.name}" is larger than 2 MB, the most the studio reads at once. Paste a part of it instead.`
  }
  return null
}

/** A title from a file's name: `meno.txt` gives `meno`. */
export const titleFromFile = (name: string): string => {
  const dot = name.lastIndexOf(".")
  return (dot <= 0 ? name : name.slice(0, dot)).trim()
}

/** Text dropped on the box: the whole of it when empty, else after what is there. */
export const withDropped = (existing: string, dropped: string): string =>
  existing.trim() === "" ? dropped : `${existing.trimEnd()}\n\n${dropped}`
