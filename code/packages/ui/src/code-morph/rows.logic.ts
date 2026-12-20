/** What a step of a code morph shows, worked out once for the web and the phone. */
import type { Signal } from "@tutor/design-system/options"
import {
  type CodeMorphSpec,
  isEditable,
  type LineChange,
  type MorphSlot,
  type MorphTransition,
  slotColumns,
  type SlotResult,
  slotsOf
} from "@tutor/media"
import type { CodeMorphModel } from "./code-morph.logic.ts"

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`

/** "2 lines added, 1 changed." */
export const changeWords = ({ counts }: MorphTransition): string => {
  const changes = [
    [counts.enter, "added"],
    [counts.edit, "changed"],
    [counts.move, "moved"],
    [counts.exit, "removed"]
  ] as const
  const happened = changes.filter(([count]) => count > 0)
  if (happened.length === 0) return "No lines changed."
  return `${happened.map(([count, did], i) => `${i === 0 ? plural(count, "line") : count} ${did}`).join(", ")}.`
}

export const stepLabel = ({ steps }: CodeMorphSpec, index: number): string =>
  `Step ${index + 1} of ${steps.length}: ${steps[index]?.title ?? ""}`

/** What screen readers hear when the learner steps: where they are, and what became of the code. */
export const stepWords = (spec: CodeMorphSpec, index: number, transition: MorphTransition): string =>
  `${stepLabel(spec, index)}. ${changeWords(transition)}`

/** A try that isn't right is told so in words, and nothing is struck out (decision 15). */
export const resultWords = ({ hint, verdict }: SlotResult): string => {
  switch (verdict) {
    case "correct":
      return "That's right."
    case "incorrect":
      return hint === undefined ? "Not quite. Try again." : `Not quite. ${hint}`
    case "ungraded":
      return "Your tutor will read it."
    case "empty":
    case "unknown":
      return ""
  }
}

/** A change as the gutter draws it, in ink: colour is only for signals. */
export interface DiffMark {
  readonly glyph: string
  readonly words: string
}
const markOf = ({ change, deltaY }: LineChange): DiffMark | undefined =>
  change === "enter"
    ? { glyph: "+", words: "added" }
    : change === "edit"
      ? { glyph: "~", words: "changed" }
      : change === "move"
        ? { glyph: deltaY > 0 ? "↑" : "↓", words: deltaY > 0 ? "moved up" : "moved down" }
        : undefined

export interface SlotView {
  readonly slot: MorphSlot
  readonly value: string
  readonly columns: number
  readonly result?: SlotResult
}

export interface MorphRow extends Pick<LineChange, "id" | "change" | "deltaY" | "tokens" | "gone"> {
  readonly number: number
  /** Its name as a button: "Line 3, added: return a". */
  readonly label: string
  readonly annotation?: string
  readonly signal?: Signal
  readonly dimmed: boolean
  readonly selected: boolean
  /** The one line Tab goes to. The arrows go to the rest. */
  readonly isTabStop: boolean
  readonly mark?: DiffMark
  readonly slots: ReadonlyMap<string, SlotView>
}

const slotView = ({ slotResults, slotValues }: CodeMorphModel, slot: MorphSlot): SlotView => {
  const result = slotResults[slot.id]
  return {
    slot,
    value: slotValues[slot.id] ?? "",
    columns: slotColumns(slot),
    ...(result === undefined ? {} : { result })
  }
}

/** The lines of the step on the stage, in order. */
export const morphRows = ({ steps }: CodeMorphSpec, model: CodeMorphModel): ReadonlyArray<MorphRow> => {
  const step = steps[model.stepIndex]
  if (step === undefined) return []
  const { firstLine = 1, focusLineIds = [], lines } = step
  return model.transition.lines.flatMap((row, i) => {
    const line = lines[i]
    if (line === undefined) return []
    const { id, tokens } = row
    const slots = new Map((isEditable(line) ? slotsOf(line) : []).map((slot) => [slot.id, slotView(model, slot)]))
    const number = firstLine + i
    const mark = model.showDiffGutter ? markOf(row) : undefined
    const code = tokens.map(({ slotId, text }) => (slotId === undefined ? text : slots.get(slotId)?.value || "blank"))
    const selected = id === model.selectedLineId
    return [
      {
        ...row,
        number,
        label: `Line ${number}${mark === undefined ? "" : `, ${mark.words}`}: ${code.join("").trim() || "empty"}`,
        dimmed: focusLineIds.length > 0 && !focusLineIds.includes(id) && !selected,
        selected,
        isTabStop: model.selectedLineId === null ? i === 0 : selected,
        slots,
        ...(line.annotation === undefined ? {} : { annotation: line.annotation }),
        ...(line.signal === undefined ? {} : { signal: line.signal }),
        ...(mark === undefined ? {} : { mark })
      }
    ]
  })
}

/** How tall the code is, in rows: an annotation takes one of its own. */
export const rowCount = (rows: ReadonlyArray<MorphRow>): number =>
  rows.reduce((count, { annotation }) => count + (annotation === undefined ? 1 : 2), 0)

/** Every blank there is to fill at this step. */
export const blanksOf = (rows: ReadonlyArray<MorphRow>): ReadonlyArray<SlotView> =>
  rows.flatMap(({ slots }) => [...slots.values()])
