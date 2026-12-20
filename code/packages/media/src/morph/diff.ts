/**
 * Plans how one step becomes the next. Lines are matched by their ids, then the longest run of them that kept its order
 * stays put, so only a line that really changed places counts as moved. A line whose code changed is matched again, run
 * by run, so what stayed in it can slide and what's new can stand out.
 */
import { alignSequences, longestRise } from "./align.ts"
import { type PlacedRun, placeRuns } from "./parts.ts"
import { isEditable, type MorphLanguage, type MorphLine, type MorphStep, slotsOf } from "./schema.ts"
import type { GoneToken, LineChange, LineExit, MorphToken, MorphTransition } from "./transition.ts"

export { evaluateSlotAnswer, type SlotValidator } from "./answer.ts"

export interface MorphPlanOptions {
  /** What the code is written in. Left out, it's read as words and punctuation. */
  readonly language?: MorphLanguage
  /** Cut to the new step, for a learner who asked for less motion. */
  readonly reducedMotion?: boolean
}

/** A line and its annotation, which has a row of its own. */
const rowsOf = ({ annotation }: MorphLine): number => (annotation === undefined ? 1 : 2)

/** The row each line starts on. */
const rowStarts = (lines: ReadonlyArray<MorphLine>): ReadonlyArray<number> => {
  let row = 0
  return lines.map((line) => {
    const start = row
    row += rowsOf(line)
    return start
  })
}

/** What a line's blanks are and take. Two alike leave the learner with the same thing to do. */
const slotSignature = (line: MorphLine): string =>
  JSON.stringify([isEditable(line), slotsOf(line).map(({ answer = null, id }) => [id, answer])])
const stepSlots = ({ lines }: MorphStep): string =>
  lines
    .filter((line) => slotsOf(line).length > 0)
    .map((line) => `${line.id}:${slotSignature(line)}`)
    .join("\n")

const sameRun = (a: PlacedRun | undefined, b: PlacedRun | undefined): boolean =>
  a !== undefined && b !== undefined && a.kind === b.kind && a.text === b.text && a.slot?.id === b.slot?.id

/** Space matches space anywhere, so it counts for little. A long name is what a reader follows. */
const runWeight = ({ slot, text }: PlacedRun): number =>
  slot !== undefined ? 12 : text.trim() === "" ? 1 : /[\p{L}\p{N}]/u.test(text) ? 3 + Math.min(text.length, 12) : 2

const tokenOf = ({ kind, slot, text }: PlacedRun, changed: boolean, deltaX: number): MorphToken => ({
  kind,
  text,
  changed,
  deltaX,
  ...(slot === undefined ? {} : { slotId: slot.id })
})

/** Runs side by side that go through the same thing are drawn as one. */
const joined = (tokens: ReadonlyArray<MorphToken>): ReadonlyArray<MorphToken> => {
  const out: Array<MorphToken> = []
  for (const token of tokens) {
    const before = out.at(-1)
    const alike =
      before?.kind === "plain" &&
      token.kind === "plain" &&
      before.slotId === undefined &&
      token.slotId === undefined &&
      before.changed === token.changed &&
      before.deltaX === token.deltaX
    if (alike) out[out.length - 1] = { ...before, text: before.text + token.text }
    else out.push(token)
  }
  return out
}

const still = (runs: ReadonlyArray<PlacedRun>): ReadonlyArray<MorphToken> =>
  joined(runs.map((run) => tokenOf(run, false, 0)))

const diffRuns = (
  before: ReadonlyArray<PlacedRun>,
  after: ReadonlyArray<PlacedRun>
): { readonly tokens: ReadonlyArray<MorphToken>; readonly gone: ReadonlyArray<GoneToken> } => {
  const pairs = alignSequences(before.length, after.length, {
    same: (from, to) => sameRun(before[from], after[to]),
    weight: (to) => {
      const run = after[to]
      return run === undefined ? 0 : runWeight(run)
    }
  })
  const kept = new Set(pairs.values())
  return {
    tokens: joined(
      after.map((run, i) => {
        const was = before[pairs.get(i) ?? -1]
        return tokenOf(run, was === undefined, was === undefined ? 0 : was.column - run.column)
      })
    ),
    gone: before.flatMap(({ column, kind, text }, i) =>
      kept.has(i) || text.trim() === "" ? [] : [{ kind, text, column }]
    )
  }
}

/**
 * What to do to each line to get from one step to the next. With no step before, every line is where it belongs. A
 * plan for reduced motion says the same things changed and gives none of them a distance to cover.
 */
export const planMorphTransition = (
  fromStep: MorphStep | undefined,
  toStep: MorphStep,
  { language = "plain", reducedMotion = false }: MorphPlanOptions = {}
): MorphTransition => {
  const before = fromStep?.lines ?? []
  const beforeAt = new Map(before.map(({ id }, i) => [id, i]))
  const beforeRuns = fromStep === undefined ? [] : placeRuns(fromStep, language)
  const afterRuns = placeRuns(toStep, language)
  const beforeRows = rowStarts(before)
  const afterRows = rowStarts(toStep.lines)

  const shared = toStep.lines.flatMap(({ id }) => beforeAt.get(id) ?? [])
  const inOrder = longestRise(shared)
  const stayed = new Set(shared.filter((_, i) => inOrder.has(i)))

  const lines = toStep.lines.map((line, toIndex): LineChange => {
    const fromIndex = beforeAt.get(line.id)
    const was = fromIndex === undefined ? undefined : before[fromIndex]
    const runs = afterRuns[toIndex] ?? []
    if (fromIndex === undefined || was === undefined) {
      const change = fromStep === undefined ? "stay" : "enter"
      const slotChanged = fromStep !== undefined && slotsOf(line).length > 0
      const rest = { moved: false, slotChanged, tokens: still(runs), gone: [] }
      return { id: line.id, change, fromIndex: null, toIndex, deltaY: 0, ...rest }
    }
    const moved = !stayed.has(fromIndex)
    const slotChanged = slotSignature(was) !== slotSignature(line)
    const edited = was.code !== line.code || slotChanged
    const { gone, tokens } = edited ? diffRuns(beforeRuns[fromIndex] ?? [], runs) : { gone: [], tokens: still(runs) }
    return {
      id: line.id,
      change: edited ? "edit" : moved ? "move" : "stay",
      fromIndex,
      toIndex,
      deltaY: reducedMotion ? 0 : (beforeRows[fromIndex] ?? 0) - (afterRows[toIndex] ?? 0),
      moved,
      slotChanged,
      tokens: reducedMotion ? joined(tokens.map((token) => ({ ...token, deltaX: 0 }))) : tokens,
      gone: reducedMotion ? [] : gone
    }
  })

  const after = new Set(toStep.lines.map(({ id }) => id))
  const exits = before.flatMap(({ id }, fromIndex): ReadonlyArray<LineExit> =>
    after.has(id)
      ? []
      : [{ id, fromIndex, row: beforeRows[fromIndex] ?? 0, tokens: still(beforeRuns[fromIndex] ?? []) }]
  )
  const count = (change: LineChange["change"]) => lines.filter((line) => line.change === change).length
  return {
    from: fromStep?.id ?? null,
    to: toStep.id,
    instant: reducedMotion || fromStep === undefined,
    lines,
    exits: reducedMotion ? [] : exits,
    slotChanged: fromStep !== undefined && stepSlots(fromStep) !== stepSlots(toStep),
    counts: {
      enter: count("enter"),
      exit: exits.length,
      stay: count("stay"),
      move: count("move"),
      edit: count("edit")
    }
  }
}
