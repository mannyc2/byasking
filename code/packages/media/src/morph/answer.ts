/** Checks what a learner put in a blank. */
import { Schema } from "effect"
import { type CodeMorphSpec, type MorphLanguage, type MorphSlot, slotsOf } from "./schema.ts"
import { lex } from "./tokenize.ts"

/**
 * - `correct` and `incorrect`: it was checked.
 * - `empty`: nothing was written, so there's nothing to say about it.
 * - `ungraded`: the blank has no one answer. The tutor reads what the learner wrote.
 * - `unknown`: that step has no such blank.
 */
export const SlotVerdict = Schema.Literals(["correct", "incorrect", "empty", "ungraded", "unknown"])
export type SlotVerdict = typeof SlotVerdict.Type

export const SlotResult = Schema.Struct({
  slotId: Schema.String,
  /** What was checked, so a later change to the blank can be told from the answer this is about. */
  value: Schema.String,
  verdict: SlotVerdict,
  /** The blank's own hint, after a try that isn't right. */
  hint: Schema.optionalKey(Schema.String)
})
export type SlotResult = typeof SlotResult.Type

/** Says whether an answer is right, for a blank that more than one thing can fill. */
export type SlotValidator = (value: string, slot: MorphSlot) => boolean

const SPACE = /^\s+$/

/**
 * Code as the language reads it: `b, a+b` is `b, a + b`, and `returnx` isn't `return x`. Space inside a string counts.
 * SQL doesn't mind how its words are written, so neither does this.
 */
const normalized = (code: string, language: MorphLanguage): string => {
  const runs = lex(code.trim(), language).filter(({ kind, text }) => kind !== "comment" && !SPACE.test(text))
  const said = runs.map(({ kind, text }) =>
    language === "sql" && kind !== "string" && !text.startsWith('"') ? text.toUpperCase() : text
  )
  return JSON.stringify(said)
}

/**
 * What came of an answer. It's compared with the blank's own answer, and how it's spaced doesn't matter. A `validate` of
 * the caller's decides instead when it's given.
 */
export const evaluateSlotAnswer = (
  { language, steps }: Pick<CodeMorphSpec, "language" | "steps">,
  stepIndex: number,
  slotId: string,
  learnerValue: string,
  validate?: SlotValidator
): SlotResult => {
  const slot = steps[stepIndex]?.lines.flatMap(slotsOf).find(({ id }) => id === slotId)
  const result = (verdict: SlotVerdict): SlotResult => ({ slotId, value: learnerValue, verdict })
  if (slot === undefined) return result("unknown")
  if (learnerValue.trim() === "") return result("empty")
  const { answer, hint } = slot
  if (validate === undefined && answer === undefined) return result("ungraded")
  const right =
    validate === undefined
      ? normalized(learnerValue, language) === normalized(answer ?? "", language)
      : validate(learnerValue, slot)
  return right ? result("correct") : { ...result("incorrect"), ...(hint === undefined ? {} : { hint }) }
}
