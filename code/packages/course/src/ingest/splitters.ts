import { Schema } from "effect"
import type { ReferenceScheme } from "@tutor/core/ports/CorpusSearch"
import { type RefUnit, splitBekker, splitByHeading, splitStephanus } from "../splitters.ts"
import { euclidAsHeadingText, splitEuclid } from "./euclid.ts"
import { htmlToText } from "./html.ts"
import { markdownAsHeadingText, splitMarkdown } from "./markdown.ts"

export { bookNumber, euclidAsHeadingText, euclidLabel, euclidRef, euclidSection, splitEuclid } from "./euclid.ts"
export type { EuclidItem, EuclidKind, EuclidSplit, EuclidUnit } from "./euclid.ts"
export { decodeEntities, htmlToText } from "./html.ts"
export { markdownAsHeadingText, markdownBlocks, splitMarkdown, type MarkdownUnit } from "./markdown.ts"

/**
 * Every way a text can come in. The catalogue stores three schemes (`stephanus`, `bekker`, `heading`); the rest are
 * read here and handed on as one of those, with the same references the preview showed.
 */
export const IngestFormat = Schema.Literals(["stephanus", "bekker", "heading", "euclid", "markdown", "html", "plain"])
export type IngestFormat = typeof IngestFormat.Type

/** One unit of a preview: its reference, how a reader would name it, and its text. */
export interface PreviewUnit extends RefUnit {
  readonly label: string
  readonly characters: number
  /** Code that keeps its lines. */
  readonly code: boolean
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

const STEPHANUS_MARK = /\[\d{1,3}[a-e]\]/g
const BEKKER_MARK = /\[\d{4}[ab]\d{0,2}\]/g
const EUCLID_MARK =
  /^[ \t]{0,8}\[?(?:Def(?:inition)?|Post(?:ulate)?|C\.[ ]?N\.|Common Notion|Prop(?:osition)?)\.?[ \t]{0,4}(?:[IVXL]{1,6}\.|\d{1,2}\.)?[ ]?\d{1,3}/gim
const HTML_TAG = /<(?:p|div|h[1-6]|br|html|body|section|article|pre)\b/gi

const count = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0

/** The format a text most likely is, from the marks in it. Plain text when nothing stands out. */
export const detectFormat = (text: string): IngestFormat => {
  if (count(text, HTML_TAG) >= 2) return "html"
  if (count(text, EUCLID_MARK) >= 2) return "euclid"
  if (count(text, BEKKER_MARK) >= 2) return "bekker"
  if (count(text, STEPHANUS_MARK) >= 2) return "stephanus"
  if (/^ {0,3}(?:#{1,6}[ \t]|```|~~~)/m.test(text)) return "markdown"
  return "plain"
}

const plainUnit = (unit: RefUnit, label: string, code = false): PreviewUnit => ({
  ...unit,
  label,
  characters: unit.text.length,
  code
})

/** Marks a splitter dropped: one out of order, or a bare number that isn't the next. */
const dropped = (
  text: string,
  pattern: RegExp,
  units: ReadonlyArray<RefUnit>,
  scheme: string
): ReadonlyArray<string> => {
  const marks = count(text, pattern)
  return marks > units.length
    ? [`${marks - units.length} ${scheme} marks are out of order or repeat one before them, and were read as text.`]
    : []
}

const sectionLabel = (ref: string) => ref.replace(/^sec-(\d+)\.(\d+)$/, "Section $1, paragraph $2")

const readUnits = (format: IngestFormat, text: string): Omit<SplitPreview, "format"> => {
  switch (format) {
    case "stephanus": {
      const units = splitStephanus(text)
      const problems = dropped(text, STEPHANUS_MARK, units, "Stephanus")
      return { scheme: "stephanus", units: units.map((unit) => plainUnit(unit, unit.ref)), problems }
    }
    case "bekker": {
      const units = splitBekker(text)
      return { scheme: "bekker", units: units.map((unit) => plainUnit(unit, unit.ref)), problems: [] }
    }
    case "euclid": {
      const { problems, units } = splitEuclid(text)
      const gaps = euclidAsHeadingText(units).problems
      return {
        scheme: "heading",
        units: units.map((unit) => plainUnit(unit, unit.label)),
        problems: [...problems, ...gaps]
      }
    }
    case "html":
      return readUnits("markdown", htmlToText(text))
    case "markdown": {
      const units = splitMarkdown(text).map((unit) => plainUnit(unit, sectionLabel(unit.ref), unit.code))
      return { scheme: "heading", units, problems: [] }
    }
    case "heading":
    case "plain": {
      const units = splitByHeading(text)
      return { scheme: "heading", units: units.map((unit) => plainUnit(unit, sectionLabel(unit.ref))), problems: [] }
    }
  }
}

/** How a text splits in a format, before anything is stored: the units, their references and what's wrong. */
export const previewSplit = (format: IngestFormat, text: string): SplitPreview => {
  const { problems, scheme, units } = readUnits(format, text)
  const none = units.length === 0 ? [`No ${format} references were found, so nothing in it could be cited.`] : []
  const long = units.filter(({ characters }) => characters > LONG_UNIT).map(({ label }) => `${label} is very long.`)
  return { format, scheme, units, problems: [...none, ...problems, ...long] }
}

/**
 * A text in any format as the catalogue stores it: one of its three schemes, written so that scheme's splitter finds
 * exactly the references the preview showed. Euclid and Markdown become heading-scheme Markdown, HTML becomes text.
 */
export const toStoredText = (
  format: IngestFormat,
  text: string
): { readonly referenceScheme: ReferenceScheme; readonly text: string; readonly problems: ReadonlyArray<string> } => {
  switch (format) {
    case "stephanus":
    case "bekker":
    case "heading":
      return { referenceScheme: format, text, problems: [] }
    case "plain":
      return { referenceScheme: "heading", text, problems: [] }
    case "markdown":
      return { referenceScheme: "heading", text: markdownAsHeadingText(text), problems: [] }
    case "euclid": {
      const split = splitEuclid(text)
      const stored = euclidAsHeadingText(split.units)
      return { referenceScheme: "heading", text: stored.text, problems: [...split.problems, ...stored.problems] }
    }
    case "html": {
      const extracted = htmlToText(text)
      const found = detectFormat(extracted)
      return toStoredText(found === "html" || found === "plain" ? "markdown" : found, extracted)
    }
  }
}
