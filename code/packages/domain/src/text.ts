import { Schema, SchemaTransformation } from "effect"

// Zero-width characters, bidirectional controls and Unicode tag characters: text a reader can't see.
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/gu
const HTML = /<\/?[a-z][\s\S]*?>/i
const IMAGE = /!\[[^\]]*\]\(/
const URL = /\b(?:https?|ftp|data|javascript):|\bwww\.[a-z0-9-]+\.[a-z]/i
const AGENT_PHRASING =
  /\b(?:ignore|disregard|forget)\b.{0,30}\b(?:previous|prior|above|earlier|all)\b.{0,30}\b(?:instructions?|prompts?|rules?)\b|\bsystem prompt\b|\byou are now\b/i

const lacks = (pattern: RegExp, what: string) =>
  Schema.makeFilter((text: string) => !pattern.test(text) || `it contains ${what}`)

const toPlain = SchemaTransformation.transform({
  decode: (raw: string) => raw.normalize("NFKC").replace(INVISIBLE, "").trim(),
  encode: (text: string) => text
})

/**
 * Stored free text. Decoding applies NFKC, strips invisible characters and trims; then it refuses markup, links and
 * anything over `max` code points, rather than cutting it. The cap holds for the normalized text, since NFKC can
 * lengthen it.
 */
export const PlainText = (max: number) =>
  Schema.String
    .annotate({ description: `Plain text, at most ${max} characters, no links or markup` })
    .pipe(Schema.decodeTo(
      Schema.String.check(
        Schema.isMaxCodePoints(max, { message: `it is longer than ${max} characters` }),
        lacks(HTML, "markup"),
        lacks(IMAGE, "an image"),
        lacks(URL, "a link")
      ),
      toPlain
    ))

/** A course's title or a skill's name. */
export const Name = PlainText(120).check(Schema.isMinLength(1, { message: "it is empty" }))
export type Name = typeof Name.Type

/** What the next session should open with, in a few words. */
export const ShortPlan = PlainText(120)
export type ShortPlan = typeof ShortPlan.Type

// Patterns carry the `u` flag throughout: without it Effect leaves them out of the JSON Schema that agents read.
export const MisconceptionCode = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,39}$/u)).annotate({
  description: "A short snake_case code, such as confuses_area_with_side"
})
export type MisconceptionCode = typeof MisconceptionCode.Type

/** Agent-directed phrasing: worth showing to the learner, not a boundary. */
export const hasAgentPhrasing = (text: string): boolean => AGENT_PHRASING.test(text)
