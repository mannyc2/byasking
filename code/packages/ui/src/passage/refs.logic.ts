/**
 * References into a source: what "Meno 82b" names, and whether a quote is
 * really there. It imports no host and draws nothing, so it can move to
 * `@tutor/domain` as it is when the server checks citations too.
 */
import { Result } from "effect"
import type { RefUnit } from "./split.logic.ts"

export { type RefUnit, splitByHeading, splitByStephanus } from "./split.logic.ts"

/** Part of a unit, as offsets into its text. */
export interface RefSpan {
  readonly ref: string
  readonly start: number
  readonly end: number
}

/** The first and last unit of a passage. One unit is both. */
export interface RefRange {
  readonly from: string
  readonly to: string
}

/** A citation as the tutor writes it: `[[Meno 82b-c]]`. */
export interface CitationRef extends RefRange {
  readonly raw: string
  readonly source: string
  /** Where it sits in the words it was found in. */
  readonly start: number
  readonly end: number
}

const PLACE = /^(?:\d{1,4}[a-e]?|\d+(?:\.\d+)+)$/

/** The end of a range may leave out what it shares with the start: "82b-c", "2.3-5". */
const endOf = (from: string, to: string): string => {
  if (/^[a-e]$/.test(to)) return from.replace(/[a-e]?$/, to)
  return /^\d+$/.test(to) && from.includes(".") ? from.replace(/\d+$/, to) : to
}

const citations = (words: string): ReadonlyArray<CitationRef | string> =>
  Array.from(words.matchAll(/\[\[([^[\]]*)\]\]/g), (match) => {
    const [raw, inside = ""] = match
    const [, source, first, second] = /^(\S.*?)\s+([\w.]+)(?:\s*[-–]\s*([\w.]+))?$/.exec(inside.trim()) ?? []
    if (source === undefined || first === undefined) return raw
    const from = first.toLowerCase()
    const to = second === undefined ? from : endOf(from, second.toLowerCase())
    return PLACE.test(from) && PLACE.test(to)
      ? { raw, source, from, to, start: match.index, end: match.index + raw.length }
      : raw
  })

/** Every citation in the tutor's words, in order. */
export const parseCitationRefs = (words: string): ReadonlyArray<CitationRef> =>
  citations(words).filter((found) => typeof found !== "string")

/** What's written as a citation but names no place, such as `[[Meno]]`. A beat with one is refused. */
export const malformedCitations = (words: string): ReadonlyArray<string> =>
  citations(words).filter((found) => typeof found === "string")

/** "82" holds 82a to 82e, and "2" holds 2.1 and what follows. */
const holds = (place: string, ref: string): boolean =>
  ref === place || (ref.startsWith(place) && /^\d+(?:\.\d+)*$/.test(place) && /^[a-e.]/.test(ref.slice(place.length)))

/** The units of a passage, or none when either end isn't in the text. */
export const unitsIn = (units: ReadonlyArray<RefUnit>, { from, to }: RefRange): ReadonlyArray<RefUnit> => {
  const first = units.findIndex((unit) => holds(from, unit.ref))
  const last = units.findLastIndex((unit) => holds(to, unit.ref))
  return first === -1 ? [] : units.slice(first, last + 1)
}

/** The unit a learner means by what they typed: "82B", "Meno 82b", or "82" for the first on that page. */
export const findRef = (units: ReadonlyArray<RefUnit>, typed: string): string | undefined => {
  const place = /\S+$/.exec(typed.trim().toLowerCase())?.[0]
  return place === undefined ? undefined : units.find((unit) => holds(place, unit.ref))?.ref
}

/** A passage in words: "82b", or "82b to 82d". */
export const rangeWords = ({ from, to }: RefRange): string => (from === to ? from : `${from} to ${to}`)

export interface RefSection extends RefRange {
  readonly title: string
  readonly units: ReadonlyArray<RefUnit>
}

/** A text's contents: its headings, or the Stephanus pages of one that has none. */
export const sectionsOf = (units: ReadonlyArray<RefUnit>): ReadonlyArray<RefSection> => {
  const groups = new Map<string, Array<RefUnit>>()
  for (const unit of units) {
    const key = unit.ref.replace(/[a-e]$|\.?\d+$/, "")
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [unit])
    else group.push(unit)
  }
  return Array.from(groups, ([key, group]) => {
    const [from, to] = [group[0]?.ref ?? key, group.at(-1)?.ref ?? key]
    return { title: group[0]?.heading ?? (key === "" ? "Beginning" : `Page ${key}`), from, to, units: group }
  })
}

export interface QuoteProblem {
  readonly reason: "empty" | "no-such-passage" | "not-in-passage"
  /** What's wrong and how to fix it, for the agent that wrote the quote. */
  readonly message: string
}

/** One character of a text as it's compared, and where it stands in which unit. */
interface Letter {
  readonly char: string
  readonly unit: number
  readonly at: number
}

/** Quotes, dashes, capitals and spacing differ between a source and someone quoting it. The words may not. */
const alike = (char: string): string => {
  if (/\s/.test(char)) return " "
  if (/[“”„«»]/.test(char)) return '"'
  if (/[‘’‚]/.test(char)) return "'"
  if (/[‐-―]/.test(char)) return "-"
  const lower = char.toLowerCase()
  return lower.length === char.length ? lower : char
}

/** The units as one run of letters, with one space for any gap. */
const lettersOf = (texts: ReadonlyArray<string>): ReadonlyArray<Letter> => {
  const letters: Array<Letter> = []
  texts.forEach((text, unit) => {
    for (let at = 0; at < text.length; at++) {
      const char = alike(text.charAt(at))
      if (char !== " " || letters.at(-1)?.char !== " ") letters.push({ char, unit, at })
    }
    if (letters.at(-1)?.char !== " ") letters.push({ char: " ", unit, at: text.length })
  })
  return letters
}

const written = (letters: ReadonlyArray<Letter>): string => letters.map(({ char }) => char).join("")

const isWord = (char: string | undefined): boolean => char !== undefined && /[\p{L}\p{N}]/u.test(char)

/** Where `words` stand whole at or after `from`, so "art" isn't found in "part". */
const findWhole = (text: string, words: string, from: number): number => {
  for (let at = text.indexOf(words, from); at !== -1; at = text.indexOf(words, at + 1)) {
    const startsMidWord = isWord(words[0]) && isWord(text[at - 1])
    const endsMidWord = isWord(words.at(-1)) && isWord(text[at + words.length])
    if (!startsMidWord && !endsMidWord) return at
  }
  return -1
}

/** A quote's parts. "…" leaves something out, and the marks and full stop around a quote are the quoter's. */
const partsOf = (quote: string): ReadonlyArray<string> =>
  written(lettersOf([quote]))
    .split(/\[?(?:…|\.\.\.)\]?/)
    .map((part) => part.replace(/^[\s"']+|[\s"'.,;:]+$/g, ""))
    .filter((part) => part !== "")

/** The spans each part covers, in order, or nothing when a part isn't there. */
const find = (units: ReadonlyArray<RefUnit>, quote: string): ReadonlyArray<RefSpan> | undefined => {
  const letters = lettersOf(units.map((unit) => unit.text))
  const text = written(letters)
  const spans: Array<RefSpan> = []
  let from = 0
  for (const part of partsOf(quote)) {
    const at = findWhole(text, part, from)
    if (at === -1) return undefined
    from = at + part.length
    const covered = letters.slice(at, from)
    units.forEach(({ ref }, unit) => {
      const here = covered.filter((letter) => letter.unit === unit && letter.char !== " ")
      const [first, last] = [here[0], here.at(-1)]
      if (first !== undefined && last !== undefined) spans.push({ ref, start: first.at, end: last.at + 1 })
    })
  }
  return spans
}

/** Where `words` stand in a unit, or nothing when they don't. */
export const spanIn = (unit: RefUnit, words: string): RefSpan | undefined => find([unit], words)?.[0]

/** All of a unit, which is what selecting it highlights. */
export const wholeUnit = ({ ref, text }: RefUnit): RefSpan => ({ ref, start: 0, end: text.length })

/**
 * Checks a quote against the passage it's cited from, and says where it stands.
 * Words that aren't there are refused, however likely they sound.
 */
export const validateQuotedExcerpt = (
  units: ReadonlyArray<RefUnit>,
  cited: RefRange,
  quote: string
): Result.Result<ReadonlyArray<RefSpan>, QuoteProblem> => {
  if (partsOf(quote).length === 0) {
    return Result.fail({ reason: "empty", message: "The quote has no words. Quote the passage, or only cite it." })
  }
  const passage = unitsIn(units, cited)
  if (passage.length === 0) {
    const message = `There's no ${rangeWords(cited)} in this text. Look the passage up and cite where it is.`
    return Result.fail({ reason: "no-such-passage", message })
  }
  const spans = find(passage, quote)
  return spans === undefined
    ? Result.fail({
        reason: "not-in-passage",
        message: `These words aren't in ${rangeWords(cited)}. Quote the text exactly, or say it in your own words without quotation marks.`
      })
    : Result.succeed(spans)
}
