/**
 * Code that changes a step at a time. A line keeps its id from step to step, so the stage can tell a line that moved or
 * changed from one that's new. It's plain data checked against these schemas, so any agent can write one.
 */
import type { TokenKind } from "@tutor/design-system/options"
import { TutorSignal } from "@tutor/domain/beat"
import { Schema } from "effect"

export const MorphLanguage = Schema.Literals(["typescript", "javascript", "python", "rust", "sql", "go", "plain"])
export type MorphLanguage = typeof MorphLanguage.Type

const kinds: ReadonlyArray<TokenKind> = ["keyword", "name", "string", "comment", "plain"]
/** What a run of code is: the design system's token kinds, which the domain's code lines use too. */
export const MorphTokenKind = Schema.Literals(kinds)

const MAX_STEPS = 20
export const MAX_LINES = 60
const MAX_SLOTS_PER_LINE = 4

const opt = Schema.optionalKey
const Words = (max: number) => Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(max))
const Id = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u)).annotate({
  description: "A short id: letters, digits, _ . : or -"
})
// Private-use characters are refused too: the tokenizer stands one in for each slot.
const CodeText = Schema.String.check(
  Schema.isMaxLength(200),
  Schema.isPattern(/^(?:\t|[^\p{Cc}\p{Cf}\p{Co}])*$/u, {
    message: "it contains a line break or an invisible character"
  })
)

/** A blank in a line of code, written in the code as `{{id}}`. */
export const MorphSlot = Schema.Struct({
  id: Id,
  /** What goes there, in words: "the base case". It names the blank for screen readers. */
  label: Words(120),
  /** The code that belongs there. Left out, an answer is for the tutor to read and can't be checked here. */
  answer: opt(CodeText),
  placeholder: opt(CodeText),
  /** What the learner reads after a try that isn't right. */
  hint: opt(Words(240))
})
export type MorphSlot = typeof MorphSlot.Type

export const slotMarker = (id: string): string => `{{${id}}}`

const timesIn = (code: string, marker: string): number => code.split(marker).length - 1
const isUnique = (ids: ReadonlyArray<string>): boolean => new Set(ids).size === ids.length

export const MorphLine = Schema.Struct({
  /** Stable across steps: the same id in two steps is the same line, wherever it is and whatever it says. */
  id: Id,
  code: CodeText,
  slots: opt(Schema.Array(MorphSlot).check(Schema.isMaxLength(MAX_SLOTS_PER_LINE))),
  signal: opt(TutorSignal),
  /** A few words about the line, under it. */
  annotation: opt(Words(120)),
  /** False shows each blank filled with its answer. Left out, the learner fills them. */
  editable: opt(Schema.Boolean)
}).check(
  Schema.makeFilter(
    ({ code, slots = [] }) =>
      slots.every(({ id }) => timesIn(code, slotMarker(id)) === 1) ||
      "each slot has to be in its line's code once, as {{id}}"
  )
)
export type MorphLine = typeof MorphLine.Type

export const slotsOf = ({ slots = [] }: MorphLine): ReadonlyArray<MorphSlot> => slots
/** Whether the line's blanks are the learner's to fill. */
export const isEditable = (line: MorphLine): boolean => line.editable !== false && slotsOf(line).length > 0

export const MorphStep = Schema.Struct({
  id: Id,
  title: Words(80),
  /** What the tutor says about it. */
  caption: Words(400),
  lines: Schema.Array(MorphLine).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_LINES)),
  /** The lines to look at. The others step back. */
  focusLineIds: opt(Schema.Array(Id)),
  /** The number of the first line, so a step can show lines 40 to 46. */
  firstLine: opt(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100_000 })))
}).check(
  Schema.makeFilter(({ lines }) => isUnique(lines.map(({ id }) => id)) || "two lines of a step have the same id"),
  Schema.makeFilter(
    ({ lines }) => isUnique(lines.flatMap(slotsOf).map(({ id }) => id)) || "two slots of a step have the same id"
  ),
  Schema.makeFilter(
    ({ focusLineIds = [], lines }) =>
      focusLineIds.every((id) => lines.some((line) => line.id === id)) || "focusLineIds names a line that isn't there"
  )
)
export type MorphStep = typeof MorphStep.Type

export const CodeMorphSpec = Schema.Struct({
  /** What it shows: "Fibonacci, three ways". */
  label: Words(120),
  language: MorphLanguage,
  steps: Schema.Array(MorphStep)
    .check(Schema.isMinLength(1), Schema.isMaxLength(MAX_STEPS))
    .check(Schema.makeFilter((steps) => isUnique(steps.map(({ id }) => id)) || "two steps have the same id"))
})
export type CodeMorphSpec = typeof CodeMorphSpec.Type

/** The nearest step there is, so a scrub that overshoots still shows one. */
export const clampStep = ({ steps }: Pick<CodeMorphSpec, "steps">, index: number): number =>
  Math.min(Math.max(Math.trunc(index), 0), steps.length - 1)
