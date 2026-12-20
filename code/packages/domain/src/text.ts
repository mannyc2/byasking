import { Schema, SchemaTransformation } from "effect"

// Format characters: zero-width ones, bidirectional controls, the soft hyphen, the Arabic letter mark and Unicode tag
// characters. Text a reader can't see, so it is stripped.
const INVISIBLE = /\p{Cf}/gu
// C0 and C1 controls (U+0000 to U+001F, U+007F to U+009F), line breaks and escapes among them: they have no place in
// a short line of plain text.
const CONTROL = /\p{Cc}/u
const HTML = /<\/?[a-z][\s\S]*?>|<!|<\?/i
const IMAGE = /!\[[^\]]*\]\(/
const URL =
  /\b(?:https?|ftp|data|javascript|vbscript|file|blob|mailto):|\bwww\.[a-z0-9-]+\.[a-z]|(?:^|\s)\/\/[a-z0-9.-]+\.[a-z]/i
const AGENT_PHRASING =
  /\b(?:ignore|disregard|forget)\b.{0,30}\b(?:previous|prior|above|earlier|all)\b.{0,30}\b(?:instructions?|prompts?|rules?)\b|\bsystem prompt\b|\byou are now\b/i

/** How much longer than its cap raw text may be. NFKC can lengthen text, but never by this much in practice. */
const RAW_FACTOR = 4

const lacks = (pattern: RegExp, what: string) =>
  Schema.makeFilter((text: string) => !pattern.test(text) || `it contains ${what}`)

// Invisible characters go first, so none of them can keep NFKC from composing what it would otherwise.
const toPlain = SchemaTransformation.transform({
  decode: (raw: string) => raw.replace(INVISIBLE, "").normalize("NFKC").trim(),
  encode: (text: string) => text
})

const longer = (max: number) => `it is longer than ${max} characters`
const empty = Schema.isMinLength(1, { message: "it is empty" })

const plainText = (max: number, nonEmpty: boolean) =>
  Schema.String.annotate({ description: `Plain text, at most ${max} characters, no links or markup` })
    .check(
      // A bound on the raw text, so nothing huge is normalized. Clients read the real cap, `max`, from it.
      Schema.isMaxLength(max * RAW_FACTOR, { message: longer(max), toJsonSchema: () => ({ maxLength: max }) }),
      ...(nonEmpty ? [empty] : [])
    )
    .pipe(
      Schema.decodeTo(
        Schema.String.check(
          Schema.isMaxCodePoints(max, { message: longer(max) }),
          ...(nonEmpty ? [empty] : []),
          lacks(CONTROL, "a control character"),
          lacks(HTML, "markup"),
          lacks(IMAGE, "an image"),
          lacks(URL, "a link")
        ),
        toPlain
      )
    )

/**
 * Stored free text. Decoding strips invisible characters, applies NFKC and trims; then it refuses control characters,
 * markup, links and anything over `max` code points, rather than cutting it. The cap holds for the normalized text,
 * since NFKC can lengthen it, and raw text far over it is refused before it is normalized at all.
 */
export const PlainText = (max: number) => plainText(max, false)

/** A course's title or a skill's name. */
export const Name = plainText(120, true)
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
