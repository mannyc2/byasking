/**
 * The citation check run here, against the text being previewed, for a server that can't check one yet. It reads
 * citations and quotations the way the course's `BeatCheck` does: each `[[Title place]]` must name the text and a
 * place in it, and each quotation must be word for word in the passage cited nearest to it.
 */
import { Option } from "effect"
import { parseRefRange, rangeText, type RefRange, unitsIn } from "@tutor/core/ports/CorpusSearch"

export type ProblemKind = "malformed" | "unknown-work" | "unknown-passage" | "misquoted"

export interface Problem {
  readonly kind: ProblemKind
  readonly written: string
  readonly message: string
}

export type LocalCheck =
  | { readonly _tag: "Passed"; readonly refs: ReadonlyArray<string> }
  | { readonly _tag: "Refused"; readonly problems: ReadonlyArray<Problem> }

interface Citation {
  readonly written: string
  readonly at: number
  readonly names: ({ readonly work: string } & RefRange) | null
}

interface Paragraph {
  readonly text: string
  readonly at: number
}

// An opening with no end is one too, so a citation that was cut short isn't passed over.
const CITATION = /\[\[([^[\]\n]*)(?:\]\])?/g

const citationsIn = (text: string): ReadonlyArray<Citation> =>
  Array.from(text.matchAll(CITATION), ({ 0: written, 1: inside = "", index: at }) => {
    const [, work, place] = /^(\S.*?)\s+([\w.-]+(?:\s*[-–]\s*[\w.]+)?)$/.exec(inside.trim()) ?? []
    const range = parseRefRange(place ?? "")
    const whole = work !== undefined && written.endsWith("]]") && Option.isSome(range)
    return { written, at, names: whole ? { work, ...range.value } : null }
  })

const paragraphsIn = (text: string): ReadonlyArray<Paragraph> =>
  Array.from(text.matchAll(/\S(?:.|\n(?!\s*\n))*/g), ({ 0: words, index: at }) => ({ text: words, at }))

// An apostrophe looks like a closing mark, so a single mark opens only before a word and closes only after one.
const QUOTED =
  /“[^”]*(?:”|$)|"[^"]*"|«[^»]*»|„[^“”]*[“”]|(?<![\p{L}\p{N}])[‘'](?:[^‘’']|[’'](?=\p{L}))+[’'](?![\p{L}\p{N}])/gu

/** A text as its words alone. Capitals, spacing and punctuation differ between a source and whoever quotes it. */
export const comparable = (text: string): string =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim()

const quotationsIn = ({ at, text }: Paragraph): ReadonlyArray<{ readonly words: string; readonly at: number }> =>
  Array.from(text.matchAll(QUOTED), ({ 0: quoted, index }) => ({
    words: quoted
      .replace(/^.|[”"»“’']$/gu, "")
      .replace(CITATION, " ")
      .trim(),
    at: at + index
  })).filter(({ words }) => comparable(words) !== "")

/** Fewer words than this on their own side of a "…" could be found almost anywhere. */
const PART_WORDS = 3

/** Whether a passage has these words, whole and in this order. "…" may leave some out between long stretches. */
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

const citedFor = (
  quoted: { readonly words: string; readonly at: number },
  paragraph: Paragraph,
  all: ReadonlyArray<Citation>
) => {
  const end = paragraph.at + paragraph.text.length
  const here = all.filter(({ at }) => at >= paragraph.at && at < end)
  if (here.length === 0 && comparable(quoted.words).split(" ").length < LONE_WORDS) return []
  const near = here.length === 0 ? all : here
  return [near.findLast(({ at }) => at < quoted.at), near.find(({ at }) => at >= quoted.at)].filter(
    (citation) => citation !== undefined
  )
}

/**
 * Checks a beat against one text: its title, and its units as the preview cut them. An empty title stands for any
 * work named, since the text has no name yet.
 */
export const checkLocally = (
  beat: string,
  title: string,
  units: ReadonlyArray<{ readonly ref: string; readonly text: string }>
): LocalCheck => {
  const citations = citationsIn(beat)
  const named = comparable(title)
  const passages = new Map<Citation, string>()
  const problems: Array<Problem> = []
  const refs: Array<string> = []
  for (const citation of citations) {
    const { names, written } = citation
    if (names === null) {
      problems.push({
        kind: "malformed",
        written,
        message: `${written} doesn't name a work and a place, as [[Meno 80d]] does.`
      })
    } else if (named !== "" && comparable(names.work) !== named) {
      problems.push({ kind: "unknown-work", written, message: `The text here is "${title}", not "${names.work}".` })
    } else {
      const found = unitsIn(units, names)
      if (found.length === 0) {
        const message = `There is no ${rangeText(names)} in "${title === "" ? names.work : title}".`
        problems.push({ kind: "unknown-passage", written, message })
      } else {
        passages.set(citation, found.map(({ text }) => text).join(" "))
        refs.push(`${title === "" ? names.work : title} ${rangeText(names)}`)
      }
    }
  }
  for (const paragraph of paragraphsIn(beat)) {
    for (const quoted of quotationsIn(paragraph)) {
      const cited = citedFor(quoted, paragraph, citations).flatMap((one) => passages.get(one) ?? [])
      if (cited.length === 0 || cited.some((passage) => isQuotedFrom(quoted.words, passage))) continue
      problems.push({
        kind: "misquoted",
        written: quoted.words,
        message: `"${quoted.words}" isn't in the passage cited.`
      })
    }
  }
  return problems.length > 0 ? { _tag: "Refused", problems } : { _tag: "Passed", refs: Array.from(new Set(refs)) }
}
