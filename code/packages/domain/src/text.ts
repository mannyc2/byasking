import { Result, Schema } from "effect"

// Caps count code points (settled 2026-12-16, question 6), the unit JSON Schema maxLength gives agents.
export const Summary = Schema.String.check(Schema.isMaxCodePoints(200)).annotate({
  description: "One line, at most 200 characters, no links"
})
export const MisconceptionText = Schema.String.check(Schema.isMaxCodePoints(280)).annotate({
  description: "At most 280 characters, no links"
})
export const SessionSummary = Schema.String.check(Schema.isMaxCodePoints(1500)).annotate({
  description: "At most 1,500 characters, no links"
})
export const Name = Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120)).annotate({
  description: "A short name, at most 120 characters"
})
export const MisconceptionCode = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,39}$/)).annotate({
  description: "A short snake_case code, such as confuses_area_with_side"
})

export interface TextRule {
  readonly field: string
  readonly max: number
}

export type TextProblem =
  | { readonly _tag: "TooLong"; readonly max: number }
  | { readonly _tag: "Markup"; readonly what: "html" | "image" | "url" }

// Zero-width, bidirectional controls, and Unicode tag characters.
const invisible = /[​-‏‪-‮⁠-⁤⁦-⁩﻿]|[\u{E0000}-\u{E007F}]/gu
const html = /<\/?[a-z][\s\S]*?>/i
const image = /!\[[^\]]*\]\(/
const url = /\b(?:https?|ftp|data|javascript):|\bwww\.[a-z0-9-]+\.[a-z]/i
const agentPhrasing = /\b(?:ignore|disregard|forget)\b.{0,30}\b(?:previous|prior|above|earlier|all)\b.{0,30}\b(?:instructions?|prompts?|rules?)\b|\bsystem prompt\b|\byou are now\b/i

export interface Normalized {
  readonly text: string
  /** Agent-directed phrasing: shown to the learner, not a boundary. */
  readonly flagged: boolean
}

/**
 * Normalize stored free text: NFKC, strip invisible characters, refuse markup and links.
 * Refuses rather than truncates, and re-checks the cap after NFKC, which can lengthen text.
 */
export const normalize = (input: string, rule: TextRule): Result.Result<Normalized, TextProblem> => {
  const text = input.normalize("NFKC").replace(invisible, "").trim()
  if ([...text].length > rule.max) return Result.fail({ _tag: "TooLong", max: rule.max })
  if (html.test(text)) return Result.fail({ _tag: "Markup", what: "html" })
  if (image.test(text)) return Result.fail({ _tag: "Markup", what: "image" })
  if (url.test(text)) return Result.fail({ _tag: "Markup", what: "url" })
  return Result.succeed({ text, flagged: agentPhrasing.test(text) })
}
