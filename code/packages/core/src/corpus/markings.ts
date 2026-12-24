import { Schema } from "effect"
import type { ReferenceScheme } from "../ports/CorpusSearch.ts"
import { EUCLID_MARK, euclidAsHeadingText, splitEuclid } from "./euclid.ts"
import { markdownAsHeadingText, splitMarkdown } from "./markdown.ts"
import { splitters, type Unit } from "./splitters.ts"

/**
 * Every way a text can be marked for citing. The catalogue stores three (`stephanus`, `bekker`, `heading`); Euclid and
 * Markdown are stored under the heading scheme, written so that scheme finds exactly the places a preview showed.
 */
export const Marking = Schema.Literals(["stephanus", "bekker", "euclid", "markdown", "heading"])
export type Marking = typeof Marking.Type

/** A part of a text, with how a reader names its place, and whether it is code that keeps its lines. */
export interface NamedUnit extends Unit {
  readonly label: string
  readonly code: boolean
}

const droppedWords = (dropped: number, scheme: string): ReadonlyArray<string> =>
  dropped === 0
    ? []
    : [
        dropped === 1
          ? `One ${scheme} mark is out of order or repeats one before it, and was read as text.`
          : `${dropped} ${scheme} marks are out of order or repeat one before them, and were read as text.`
      ]

/** How a marked text splits, and what would make its citations go wrong, in sentences. */
export const splitMarked = (
  marking: Marking,
  text: string
): { readonly units: ReadonlyArray<NamedUnit>; readonly problems: ReadonlyArray<string> } => {
  switch (marking) {
    case "euclid": {
      const { problems, units } = splitEuclid(text)
      const gaps = euclidAsHeadingText(units).problems
      const named = units.map(({ label, ref, text: words }) => ({ ref, label, text: words, code: false }))
      return { units: named, problems: [...problems, ...gaps] }
    }
    case "markdown":
      return { units: splitMarkdown(text).map((unit) => ({ ...unit, label: unit.ref })), problems: [] }
    default: {
      const { dropped, units } = splitters[marking](text)
      return {
        units: units.map((unit) => ({ ...unit, label: unit.ref, code: false })),
        problems: droppedWords(dropped, marking === "bekker" ? "Bekker" : "Stephanus")
      }
    }
  }
}

/** The numbering a text's own marks show it has, or `null` when none stands out. */
export const markingOf = (text: string): "euclid" | "bekker" | "stephanus" | null => {
  const count = (pattern: RegExp) => text.match(pattern)?.length ?? 0
  if (count(EUCLID_MARK) >= 2) return "euclid"
  if (count(/\[\d{4}[ab]\d{0,2}\]/g) >= 2) return "bekker"
  if (count(/\[\d{1,3}[a-e]\]/g) >= 2) return "stephanus"
  return null
}

/** The scheme a marked text is stored and cited under. */
export const storedScheme = (marking: Marking): ReferenceScheme =>
  marking === "stephanus" || marking === "bekker" ? marking : "heading"

export interface StoredText {
  readonly referenceScheme: ReferenceScheme
  readonly text: string
  readonly problems: ReadonlyArray<string>
}

/** A marked text as the catalogue stores it: one of its three schemes, giving back the places a preview showed. */
export const storedText = (marking: Marking, text: string): StoredText => {
  const referenceScheme = storedScheme(marking)
  switch (marking) {
    case "euclid": {
      const split = splitEuclid(text)
      const stored = euclidAsHeadingText(split.units)
      return { referenceScheme, text: stored.text, problems: [...split.problems, ...stored.problems] }
    }
    case "markdown":
      return { referenceScheme, text: markdownAsHeadingText(text), problems: [] }
    default:
      return { referenceScheme, text, problems: [] }
  }
}
