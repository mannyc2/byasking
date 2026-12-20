/** A step's lines as runs of code, with its blanks among them. */
import type { TokenKind } from "@tutor/design-system/options"
import {
  isEditable,
  MAX_LINES,
  type MorphLanguage,
  type MorphLine,
  type MorphSlot,
  type MorphStep,
  slotMarker,
  slotsOf
} from "./schema.ts"
import { lexLines } from "./tokenize.ts"

/** One run, and the column it starts at. A blank is a run of its own, with no text. */
export interface PlacedRun {
  readonly kind: TokenKind
  readonly text: string
  readonly column: number
  readonly columns: number
  readonly slot?: MorphSlot
}

const TAB = 4
const SLOT = { least: 6, most: 40 }

/** How many characters wide a blank is drawn. It fits its answer, and says nothing about a short one's length. */
export const slotColumns = ({ answer = "", placeholder = "" }: MorphSlot): number =>
  Math.min(Math.max(answer.length, placeholder.length, SLOT.least), SLOT.most)

/** Code is drawn in a face whose characters are all as wide, so a run's column says where it is. */
const columnsOf = (text: string, from: number): number => {
  let column = from
  for (const char of text) column += char === "\t" ? TAB - (column % TAB) : 1
  return column - from
}

/** Stands in for a slot while its line is read. No code can hold one, since the schema refuses private-use characters. */
const FIRST_STAND_IN = 0xe000
const STAND_IN = /([\uE000-\uF8FF])/u

const filledIn = (line: MorphLine): string =>
  slotsOf(line).reduce((code, { answer = "", id }) => code.replace(slotMarker(id), () => answer), line.code)

/**
 * Each line's smallest runs. The step is read whole, so a comment or string that spans lines stays one. A blank the
 * learner doesn't fill is drawn as its answer.
 */
export const placeRuns = (
  { lines }: Pick<MorphStep, "lines">,
  language: MorphLanguage
): ReadonlyArray<ReadonlyArray<PlacedRun>> => {
  const blanks = lines.slice(0, MAX_LINES).flatMap((line) => (isEditable(line) ? slotsOf(line) : []))
  const standIn = (slot: MorphSlot) => String.fromCodePoint(FIRST_STAND_IN + blanks.indexOf(slot))
  const read = lines.map((line) =>
    isEditable(line)
      ? slotsOf(line).reduce((code, slot) => code.replace(slotMarker(slot.id), () => standIn(slot)), line.code)
      : filledIn(line)
  )
  return lexLines(read, language).map((tokens) => {
    const runs: Array<PlacedRun> = []
    let column = 0
    for (const { kind, text } of tokens) {
      // A blank inside a string cuts the string in two.
      for (const piece of text.split(STAND_IN)) {
        if (piece === "") continue
        const slot = blanks[(piece.codePointAt(0) ?? 0) - FIRST_STAND_IN]
        const columns = slot === undefined ? columnsOf(piece, column) : slotColumns(slot)
        runs.push(
          slot === undefined
            ? { kind, text: piece, column, columns }
            : { kind: "plain", text: "", column, columns, slot }
        )
        column += columns
      }
    }
    return runs
  })
}
