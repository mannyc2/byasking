import type { ReferenceScheme } from "../ports/CorpusSearch.ts"

/**
 * How a text is cut into the parts a citation can name. The server cuts what it stores with these, and the studio's
 * preview cuts what it shows, so a citation written against the preview finds the same words once the text is added.
 */

/** The smallest part of a text that can be cited. A line break inside it starts a new paragraph. */
export interface Unit {
  readonly ref: string
  readonly text: string
}

interface Mark {
  readonly ref: string
  /** Where the mark starts, and where the words after it do. */
  readonly at: number
  readonly from: number
}

/** The marks a splitter used, and how many full marks it read as text because they came out of order. */
export interface Split {
  readonly units: ReadonlyArray<Unit>
  readonly dropped: number
}

export const tidy = (text: string): string =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph !== "")
    .join("\n")

/** Each mark names the words up to the next one. What comes before the first can't be cited, and is left out. */
const cutAt = (text: string, marks: ReadonlyArray<Mark>): ReadonlyArray<Unit> =>
  marks
    .map(({ from, ref }, i) => ({ ref, text: tidy(text.slice(from, marks[i + 1]?.at)) }))
    .filter((part) => part.text !== "")

/**
 * Plato, by Stephanus page and section: `[80d]`, or `[80]` and then `[d]`. A bracketed number that isn't next in order
 * is a footnote, and stays in the text.
 */
export const splitStephanus = (text: string): Split => {
  const marks: Array<Mark> = []
  let page: number | undefined
  let last = -1
  let dropped = 0
  for (const match of text.matchAll(/\[(\d{1,3})?([a-e])?\]/gi)) {
    const [whole, digits, given] = match
    if (digits === undefined && (given === undefined || page === undefined)) continue
    const onPage = digits === undefined ? (page ?? 0) : Number(digits)
    const letter = given?.toLowerCase() ?? "a"
    const place = onPage * 5 + "abcde".indexOf(letter)
    const bareAndFar = given === undefined && page !== undefined && onPage !== page + 1
    if (place <= last || bareAndFar) {
      if (digits !== undefined && given !== undefined) dropped += 1
      continue
    }
    page = onPage
    last = place
    marks.push({ ref: `${onPage}${letter}`, at: match.index, from: match.index + whole.length })
  }
  return { units: cutAt(text, marks), dropped }
}

/** No column of Bekker's edition is longer. */
const LINES = 50

/** Aristotle, by Bekker page, column and line: `[1094a1]` or `[1094b]`, then `[5]`, `[10]` down the column. */
export const splitBekker = (text: string): Split => {
  const marks: Array<Mark> = []
  let column = ""
  let last = -1
  let dropped = 0
  for (const match of text.matchAll(/\[(?:(\d{1,4})([ab]))?(\d{1,2})?\]/gi)) {
    const [whole, page, side, digits] = match
    const line = digits === undefined ? 0 : Number(digits)
    const full = page !== undefined && side !== undefined
    // Editions number every fifth line. Any other bare number is a footnote.
    if (!full && (column === "" || line === 0 || line % 5 !== 0 || line >= LINES)) continue
    const inColumn = full ? `${page}${side.toLowerCase()}` : column
    const start = Number.parseInt(inColumn, 10) * 2 + (inColumn.endsWith("b") ? 1 : 0)
    const place = start * LINES + line
    if (place <= last) {
      if (full) dropped += 1
      continue
    }
    column = inColumn
    last = place
    marks.push({ ref: `${column}${line === 0 ? "" : line}`, at: match.index, from: match.index + whole.length })
  }
  return { units: cutAt(text, marks), dropped }
}

const HEADING = /^(#{1,6})[ \t]+(.+?)[ \t]*#*$/

/**
 * A text with no scheme of its own: `sec-2.3` is the third paragraph under the second heading, whatever its level.
 * What stands before the first heading is `sec-0`, and a text without headings is all `sec-1`. A heading opens its
 * first paragraph.
 */
export const splitByHeading = (markdown: string): ReadonlyArray<Unit> => {
  // A heading may have its text right under it, with no blank line between.
  const blocks = markdown.replace(/^(#{1,6}[ \t].*)$/gm, "\n$1\n").split(/\n\s*\n/)
  const parts: Array<Unit> = []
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

/** The splitter of each scheme the catalogue stores. A text cited by its headings has no marks to drop. */
export const splitters: Readonly<Record<ReferenceScheme, (text: string) => Split>> = {
  stephanus: splitStephanus,
  bekker: splitBekker,
  heading: (text) => ({ units: splitByHeading(text), dropped: 0 })
}
