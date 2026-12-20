/** Splitting a source into the parts of it that can be cited. Every edition needs its marks read right, or its citations point at the wrong words. */

/** A part of a source that can be cited, such as Meno 82b. */
export interface RefUnit {
  /** "82b", or for a text with headings the numbers of its headings and paragraph: "2.3". */
  readonly ref: string
  /** A line break inside it starts a new paragraph. */
  readonly text: string
  /** The heading it sits under, in a text that has them. */
  readonly heading?: string
}

const tidy = (text: string): string =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph !== "")
    .join("\n")

/** Where a place comes in a Stephanus text, so marks can be told from other bracketed numbers. */
const placeOf = (page: number, letter: string): number => page * 5 + letter.charCodeAt(0) - "a".charCodeAt(0)

/**
 * Splits a text that carries its Stephanus marks: `[82b]`, or `[82]` and then
 * `[b]`. A bracketed number that isn't next in order is a footnote, and stays
 * in the text. What comes before the first mark can't be cited and is left out.
 */
export const splitByStephanus = (text: string): ReadonlyArray<RefUnit> => {
  const marks: Array<{ readonly ref: string; readonly at: number; readonly from: number }> = []
  let page: number | undefined
  let last = -1
  for (const match of text.matchAll(/\[(\d{1,3})?([a-e])?\]/gi)) {
    const [whole, digits, given] = match
    if (digits === undefined && (given === undefined || page === undefined)) continue
    const onPage = digits === undefined ? (page ?? 0) : Number(digits)
    const letter = given?.toLowerCase() ?? "a"
    const place = placeOf(onPage, letter)
    const bareAndFar = given === undefined && page !== undefined && onPage !== page + 1
    if (place <= last || bareAndFar) continue
    page = onPage
    last = place
    marks.push({ ref: `${onPage}${letter}`, at: match.index, from: match.index + whole.length })
  }
  return marks
    .map(({ from, ref }, i) => ({ ref, text: tidy(text.slice(from, marks[i + 1]?.at)) }))
    .filter((unit) => unit.text !== "")
}

/**
 * Splits a Markdown text with no scheme of its own: the numbers of the headings
 * above a paragraph, then the paragraph's own. "2.3" is the third paragraph
 * under the second heading.
 */
export const splitByHeading = (markdown: string): ReadonlyArray<RefUnit> => {
  const units: Array<RefUnit> = []
  const path: Array<{ readonly level: number; readonly number: number }> = []
  let heading: string | undefined
  let paragraph = 0
  // A heading may have its text right under it, with no blank line between.
  for (const block of markdown.replace(/^(#{1,6}[ \t].*)$/gm, "\n$1\n").split(/\n\s*\n/)) {
    const title = /^(#{1,6})[ \t]+(.+?)[ \t]*#*$/.exec(block.trim())
    if (title === null) {
      const text = tidy(block)
      if (text === "") continue
      paragraph += 1
      const ref = [...path.map(({ number }) => number), paragraph].join(".")
      units.push({ ref, text, ...(heading === undefined ? {} : { heading }) })
      continue
    }
    const level = title[1]?.length ?? 1
    let number = 1
    for (let top = path.at(-1); top !== undefined && top.level >= level; top = path.at(-1)) {
      number = top.number + 1
      path.pop()
    }
    path.push({ level, number })
    heading = title[2]
    paragraph = 0
  }
  return units
}
