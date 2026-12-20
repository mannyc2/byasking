import { Option } from "effect"
import { parseRefRange, type RefRange } from "@tutor/core/ports/CorpusSearch"

/** A citation as it is written, `[[Meno 82b-82c]]`, and where it stands in the words around it. */
export interface Citation {
  readonly written: string
  readonly at: number
  /** What it names, or null when that isn't a work and a place. */
  readonly names: ({ readonly work: string } & RefRange) | null
}

/** Words given as someone else's, and where they stand. */
export interface Quotation {
  readonly words: string
  readonly at: number
}

/** A part of a text that has its own citations: a paragraph, by its place in the text. */
interface Paragraph {
  readonly text: string
  readonly at: number
}

// An opening with no end is one too, so a citation that was cut short isn't passed over.
const CITATION = /\[\[([^[\]\n]*)(?:\]\])?/g

export const citationsIn = (text: string): ReadonlyArray<Citation> =>
  Array.from(text.matchAll(CITATION), ({ 0: written, 1: inside = "", index: at }) => {
    const [, work, place] = /^(\S.*?)\s+([\w.-]+(?:\s*[-–]\s*[\w.]+)?)$/.exec(inside.trim()) ?? []
    const range = parseRefRange(place ?? "")
    const whole = work !== undefined && written.endsWith("]]") && Option.isSome(range)
    return { written, at, names: whole ? { work, ...range.value } : null }
  })

export const paragraphsIn = (text: string): ReadonlyArray<Paragraph> =>
  Array.from(text.matchAll(/\S(?:.|\n(?!\s*\n))*/g), ({ 0: words, index: at }) => ({ text: words, at }))

// An apostrophe looks like a closing mark, so a single mark opens only before a word and closes only after one.
const QUOTED =
  /“[^”]*(?:”|$)|"[^"]*"|«[^»]*»|„[^“”]*[“”]|(?<![\p{L}\p{N}])[‘'](?:[^‘’']|[’'](?=\p{L}))+[’'](?![\p{L}\p{N}])/gu

/** Everything in quotation marks in a paragraph, or all of a Markdown block quote that has none. */
export const quotationsIn = ({ at, text }: Paragraph): ReadonlyArray<Quotation> => {
  const marked = Array.from(text.matchAll(QUOTED), ({ 0: quoted, index }) => {
    return { words: quoted.replace(/^.|[”"»“’']$/gu, ""), at: at + index }
  })
  if (marked.length > 0 || !text.startsWith(">")) return withWords(marked)
  // The line under a block quote that starts with a dash says who wrote it.
  const words = text.replace(/^>[ \t]?/gm, "").replace(/^\s*(?:[-–—]|--).*$/gm, "")
  return withWords([{ words, at }])
}

const withWords = (found: ReadonlyArray<Quotation>): ReadonlyArray<Quotation> =>
  found
    .map(({ at, words }) => ({ at, words: words.replace(CITATION, " ").trim() }))
    .filter(({ words }) => comparable(words) !== "")

/** A text as its words alone. Capitals, spacing and punctuation differ between a source and whoever quotes it. */
export const comparable = (text: string): string =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim()

/** Fewer words than this on their own side of a "…" could be found almost anywhere. */
const PART_WORDS = 3

/**
 * Whether a passage has these words, whole and in this order. "…" may leave some out between stretches long enough to
 * be the author's and not the quoter's.
 */
export const isQuotedFrom = (words: string, passage: string): boolean => {
  const parts = words
    .split(/\[?(?:…|\.(?:\s?\.){2,})\]?/)
    .map(comparable)
    .filter((part) => part !== "")
  if (parts.length > 1 && parts.some((part) => part.split(" ").length < PART_WORDS)) return false
  const text = ` ${comparable(passage)} `
  let from = 0
  return parts.every((part) => {
    const found = text.indexOf(` ${part} `, from)
    from = found + part.length + 1
    return found !== -1
  })
}

/** In a paragraph that cites nothing, shorter quotations are a word being named, not someone being quoted. */
const LONE_WORDS = 4

/**
 * The citations a quotation may be from: the nearest one before it and the nearest after, in its own paragraph. With none
 * there it is held to the nearest in the whole text, so moving a citation away from its words doesn't get them past.
 */
export const citedFor = (
  quotation: Quotation,
  paragraph: Paragraph,
  citations: ReadonlyArray<Citation>
): ReadonlyArray<Citation> => {
  const end = paragraph.at + paragraph.text.length
  const here = citations.filter(({ at }) => at >= paragraph.at && at < end)
  if (here.length === 0 && comparable(quotation.words).split(" ").length < LONE_WORDS) return []
  const near = here.length === 0 ? citations : here
  const [before, after] = [near.findLast(({ at }) => at < quotation.at), near.find(({ at }) => at >= quotation.at)]
  return [before, after].filter((citation) => citation !== undefined)
}
