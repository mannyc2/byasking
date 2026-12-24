/**
 * What adding a text works out before anything is sent: how it's marked, how it splits, what would make its citations
 * go wrong, and the text as the catalogue stores it. Euclid and Markdown are stored under the
 * heading scheme, written so that scheme finds exactly the places the preview showed.
 */
import { MAX_OPENING, type TextDescription } from "@tutor/core/capabilities/authoring"
import { type Marking, markingOf, type NamedUnit, splitMarked } from "@tutor/core/corpus/markings"
import { Schema } from "effect"

/** Each way of citing a text, for the few times the guess is wrong. */
export const splitterChoices: ReadonlyArray<{ readonly value: Marking; readonly label: string }> = [
  { value: "stephanus", label: "Stephanus pages, as in Plato" },
  { value: "bekker", label: "Bekker lines, as in Aristotle" },
  { value: "euclid", label: "Definitions and propositions, as in Euclid" },
  { value: "markdown", label: "Headings, keeping code whole" },
  { value: "heading", label: "Headings and paragraphs" }
]

export interface Preview {
  readonly units: ReadonlyArray<NamedUnit>
  /** What would make citations go wrong, in sentences. Empty when the text is ready to add. */
  readonly warnings: ReadonlyArray<string>
}

/** A unit longer than this is still taken, but is hard to quote from and ranks loosely. */
export const LONG_UNIT = 6_000

const NAMES: Record<Marking, string> = {
  stephanus: "Stephanus",
  bekker: "Bekker",
  euclid: "Euclid",
  markdown: "heading",
  heading: "heading"
}

/** How a text splits, before anything is stored: the units, their places, and what's wrong. */
export const previewSplit = (splitter: Marking, text: string): Preview => {
  if (text.trim() === "") return { units: [], warnings: [] }
  const { problems, units } = splitMarked(splitter, text)
  const none =
    units.length === 0 ? [`No ${NAMES[splitter]} references were found, so nothing in it could be cited.`] : []
  const long = units
    .filter(({ text: words }) => words.length > LONG_UNIT)
    .map(({ label }) => `${label} is very long, so it is hard to quote from.`)
  return { units, warnings: [...none, ...problems, ...long] }
}

/** The way of marking a text that most likely fits it, from the marks in it. */
export const guessSplitter = (text: string): Marking =>
  markingOf(text) ?? (/^ {0,3}(?:```|~~~)/m.test(text) ? "markdown" : "heading")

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

/** What a text is, as the course keeps it. */
export const TextDetails = Schema.Struct({
  title: Schema.String,
  translator: Schema.String,
  edition: Schema.String,
  licence: Schema.String
})
export type TextDetails = typeof TextDetails.Type

/** As much of a text as the model reads to say what it is, or `null` when there's nothing in it. */
export const openingOf = (text: string): string | null => {
  const opening = text.trimStart().slice(0, MAX_OPENING)
  return opening === "" ? null : opening
}

/** A title without the square brackets that would end a citation naming it. */
const citable = (title: string): string => title.replace(/[[\]]/g, "").trim()

/** What the model read in the opening, and the file's name where it found no title. */
export const detailsFrom = (read: TextDescription | null, file: string | null): TextDetails => ({
  title: citable(read?.title ?? "") || citable(file === null ? "" : titleFromFile(file)),
  translator: read?.translator ?? "",
  edition: read?.edition ?? "",
  licence: read?.licence ?? ""
})

/** Why the course may use a text that doesn't say itself. What's picked is stored as its licence. */
export const rightsChoices = [
  { value: "Public domain", label: "It's in the public domain" },
  { value: "Written by the course's author", label: "I wrote it" },
  { value: "Used with permission", label: "I have permission to use it" }
] as const
export type Rights = (typeof rightsChoices)[number]["value"]

const citedBy: Record<Marking, string> = {
  stephanus: "cited by Stephanus page",
  bekker: "cited by Bekker line",
  euclid: "cited by definition and proposition",
  markdown: "cited by section",
  heading: "cited by section"
}

/** How the course will cite it: "142 passages, cited by Stephanus page". */
export const splitWords = (splitter: Marking, { units }: Preview): string =>
  `${units.length === 1 ? "1 passage" : `${units.length.toLocaleString("en")} passages`}, ${citedBy[splitter]}`

/** Why the text can't be added as it is, or `null` when it can. */
export const textProblem = (
  text: string,
  { licence, title }: TextDetails,
  preview: Preview,
  problems: ReadonlyArray<string>
): string | null => {
  if (text.trim() === "") return "Paste a text first."
  if (preview.units.length === 0) return "Nothing in it could be cited. Change how it's cited."
  if (problems.length > 0) return `${problems.join(" ")} Fix the numbering so citations point at the right place.`
  if (title.trim() === "") return "Give it a title. Citations name it."
  if (/[[\]]/.test(title)) return "A title can't have square brackets. They'd end the citation that names it."
  return licence.trim() === "" ? "Say why this course can use it." : null
}
