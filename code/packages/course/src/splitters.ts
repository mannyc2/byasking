import type { ReferenceScheme } from "@tutor/core/ports/CorpusSearch"

/** The smallest part of a text that can be cited. A line break inside it starts a new paragraph. */
export interface RefUnit {
  readonly ref: string
  readonly text: string
  /** The same part in the language it was written in, when the course carries it. */
  readonly original: string | null
}

/** The original language of a translation, marked with the same references. It is kept only when the owner asks. */
export interface Parallel {
  readonly includeOriginal?: boolean | undefined
  readonly original?: string | null | undefined
}

type Part = Omit<RefUnit, "original">
interface Mark {
  readonly ref: string
  /** Where the mark starts, and where the words after it do. */
  readonly at: number
  readonly from: number
}

const tidy = (text: string): string =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph !== "")
    .join("\n")

/** Each mark names the words up to the next one. What comes before the first can't be cited, and is left out. */
const cutAt = (text: string, marks: ReadonlyArray<Mark>): ReadonlyArray<Part> =>
  marks
    .map(({ from, ref }, i) => ({ ref, text: tidy(text.slice(from, marks[i + 1]?.at)) }))
    .filter((part) => part.text !== "")

/** Puts the original beside its translation, part by part. A part the original doesn't have stands alone. */
const beside = (
  split: (text: string) => ReadonlyArray<Part>,
  text: string,
  { includeOriginal = false, original }: Parallel
): ReadonlyArray<RefUnit> => {
  const theirs = new Map(includeOriginal && original ? split(original).map((part) => [part.ref, part.text]) : [])
  return split(text).map((part) => ({ ...part, original: theirs.get(part.ref) ?? null }))
}

const stephanusMarks = (text: string): ReadonlyArray<Mark> => {
  const marks: Array<Mark> = []
  let page: number | undefined
  let last = -1
  for (const match of text.matchAll(/\[(\d{1,3})?([a-e])?\]/gi)) {
    const [whole, digits, given] = match
    if (digits === undefined && (given === undefined || page === undefined)) continue
    const onPage = digits === undefined ? (page ?? 0) : Number(digits)
    const letter = given?.toLowerCase() ?? "a"
    const place = onPage * 5 + "abcde".indexOf(letter)
    const bareAndFar = given === undefined && page !== undefined && onPage !== page + 1
    if (place <= last || bareAndFar) continue
    page = onPage
    last = place
    marks.push({ ref: `${onPage}${letter}`, at: match.index, from: match.index + whole.length })
  }
  return marks
}

/**
 * Plato, by Stephanus page and section: `[80d]`, or `[80]` and then `[d]`. A bracketed number that isn't next in order is
 * a footnote, and stays in the text.
 */
export const splitStephanus = (text: string, parallel: Parallel = {}): ReadonlyArray<RefUnit> =>
  beside((one) => cutAt(one, stephanusMarks(one)), text, parallel)

/** No column of Bekker's edition is longer. */
const LINES = 50

const bekkerMarks = (text: string): ReadonlyArray<Mark> => {
  const marks: Array<Mark> = []
  let column = ""
  let last = -1
  for (const match of text.matchAll(/\[(?:(\d{1,4})([ab]))?(\d{1,2})?\]/gi)) {
    const [whole, page, side, digits] = match
    const line = digits === undefined ? 0 : Number(digits)
    if (page === undefined || side === undefined) {
      // Editions number every fifth line. Any other bare number is a footnote.
      if (column === "" || line === 0 || line % 5 !== 0 || line >= LINES) continue
    }
    const inColumn = page === undefined || side === undefined ? column : `${page}${side.toLowerCase()}`
    const start = Number.parseInt(inColumn, 10) * 2 + (inColumn.endsWith("b") ? 1 : 0)
    const place = start * LINES + line
    if (place <= last) continue
    column = inColumn
    last = place
    marks.push({ ref: `${column}${line === 0 ? "" : line}`, at: match.index, from: match.index + whole.length })
  }
  return marks
}

/** Aristotle, by Bekker page, column and line: `[1094a1]` or `[1094b]`, then `[5]`, `[10]` down the column. */
export const splitBekker = (text: string, parallel: Parallel = {}): ReadonlyArray<RefUnit> =>
  beside((one) => cutAt(one, bekkerMarks(one)), text, parallel)

const HEADING = /^(#{1,6})[ \t]+(.+?)[ \t]*#*$/

const sections = (markdown: string): ReadonlyArray<Part> => {
  // A heading may have its text right under it, with no blank line between.
  const blocks = markdown.replace(/^(#{1,6}[ \t].*)$/gm, "\n$1\n").split(/\n\s*\n/)
  const parts: Array<Part> = []
  let section = blocks.some((block) => HEADING.test(block.trim())) ? 0 : 1
  let paragraph = 0
  let heading = ""
  const add = (text: string) => {
    paragraph += 1
    parts.push({ ref: `sec-${section}.${paragraph}`, text })
    heading = ""
  }
  for (const block of blocks) {
    const title = HEADING.exec(block.trim())?.[2]
    const text = tidy(block)
    if (title !== undefined) {
      if (heading !== "") add(heading)
      section += 1
      paragraph = 0
      heading = title
    } else if (text !== "") {
      add(heading === "" ? text : `${heading}\n${text}`)
    }
  }
  if (heading !== "") add(heading)
  return parts
}

/**
 * A text with no scheme of its own: `sec-2.3` is the third paragraph under the second heading, whatever its level. What
 * stands before the first heading is `sec-0`, and a text without headings is all `sec-1`. A heading opens its first
 * paragraph.
 */
export const splitByHeading = (text: string, parallel: Parallel = {}): ReadonlyArray<RefUnit> =>
  beside(sections, text, parallel)

const splitters = { stephanus: splitStephanus, bekker: splitBekker, heading: splitByHeading } as const

export const splitSource = (scheme: ReferenceScheme, text: string, parallel: Parallel = {}): ReadonlyArray<RefUnit> =>
  splitters[scheme](text, parallel)
