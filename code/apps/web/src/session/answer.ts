/** What the learner is about to send: what's in it, what it's called, and how it reads to our own tutor. */
import type { Confidence } from "@tutor/domain"
import type { Board } from "./Board.ts"
import { pointedAt } from "@tutor/client/session"
import { type Draft } from "@tutor/client/sessionModel"
import { nameOf, type OnStage } from "@tutor/client/sessionStage"

/** The words of the choice that's picked: the tutor's reading of an answer, or one in a block of the scene or the question. */
const choiceLabel = (
  { beat: { ask, scene }, source }: OnStage,
  block: string | null,
  choice: string
): string | undefined => {
  const guess = source?.guess
  const reading = guess?.under === block ? guess?.readings.find(({ value }) => value === choice) : undefined
  if (reading !== undefined) return reading.words
  const found = scene._tag === "ArtifactBlocks" ? scene.blocks.find(({ id }) => id === block) : undefined
  const choices = found?._tag === "Choice" ? found.choices : ask?._tag === "Choice" ? ask.choices : []
  return choices.find(({ value }) => value === choice)?.label
}

/** What a part is called: by its scene, or by the drawing for a diagram whose parts only the drawing knows. */
const partName = (on: OnStage, board: Board | undefined, id: string): string =>
  (board?.beat === on.beat.id ? board.parts.find((part) => part.id === id)?.text : undefined) ?? nameOf(on, id)

/** What was pressed on the stage, in a few words. */
export const selectionOf = (draft: Draft, on: OnStage, board: Board | undefined): string | undefined => {
  const { choice, picked, span } = draft
  if (span !== null) return pointedAt(draft, on)
  if (picked === null) return undefined
  return (choice === null ? undefined : choiceLabel(on, picked, choice)) ?? partName(on, board, picked)
}

const SURE: Record<Confidence, string> = {
  low: "I'm guessing.",
  medium: "I'm fairly sure.",
  high: "I'm sure of it."
}

/**
 * The same answer in words, for our own tutor: it reads messages, and a picture this page drew is nowhere else. Words
 * alone go as they are.
 */
export const messageOf = (draft: Draft, on: OnStage | undefined, board: Board | undefined): string => {
  const { choice, moves, picked, span, sure, text } = draft
  const pointed = on === undefined || (picked === null && span === null) ? undefined : selectionOf(draft, on, board)
  const chosen = on === undefined || choice === null ? undefined : (choiceLabel(on, picked, choice) ?? choice)
  return [
    ...(chosen !== undefined ? [`I pick “${chosen}”.`] : pointed !== undefined ? [`I point at “${pointed}”.`] : []),
    ...(moves.length === 0 ? [] : [`On the board I did this: ${moves.join("; ")}.`]),
    ...(text.trim() === "" ? [] : [text.trim()]),
    ...(sure === "asking" || sure === "skipped" ? [] : [SURE[sure]])
  ].join("\n")
}
