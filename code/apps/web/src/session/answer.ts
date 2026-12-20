/** What the learner is about to send: what's in it, what it's called, and how it reads to our own tutor. */
import { Schema } from "effect"
import type { Confidence } from "@tutor/domain"
import { type AnswerContent, AnswerText, NodeId } from "@tutor/domain/beat"
import type { Board } from "./Board.ts"
import { nameOf } from "./beats.ts"
import type { Draft } from "./definition.ts"
import type { OnStage } from "./beats.ts"

/** The draft as an answer. Nothing in it is `undefined`. */
export const contentOf = ({ choice, picked, span, sure, text }: Draft): AnswerContent => ({
  ...(picked === null ? {} : { pickedNodeId: NodeId.make(picked) }),
  ...(choice === null ? {} : { pickedChoice: choice }),
  ...(span === null ? {} : { selectedSpan: span }),
  ...(text.trim() === "" ? {} : { text: text.trim() }),
  ...(sure === "asking" || sure === "skipped" ? {} : { confidence: sure })
})

/** Confidence alone answers nothing. */
export const isAnswer = ({ choice, moves, picked, span, text }: Draft): boolean =>
  choice !== null || picked !== null || span !== null || moves.length > 0 || text.trim() !== ""

const isText: (text: string) => boolean = Schema.is(AnswerText)

/** Why the words can't go to the stage as they are. */
export const whyNotText = (text: string): string | undefined => {
  if (text === "" || isText(text)) return undefined
  return text.length > 600
    ? "That's more than 600 characters. Shorten it, then send it again."
    : "Links, HTML and hidden characters can't be sent. Take them out, then send it again."
}

export const whyNotSent = (status: number): string => {
  switch (status) {
    case 401:
      return "You're signed out, so it didn't send. Sign in again in another tab, then send it."
    case 403:
      return "This session has all the answers it can hold. Ask your agent to start another."
    case 409:
      return "This session ended before your answer arrived."
    default:
      return "It didn't send. Check your connection, then send it again."
  }
}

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
export const selectionOf = (
  { choice, picked, span }: Draft,
  on: OnStage,
  board: Board | undefined
): string | undefined => {
  if (span !== null) return span.startRef === span.endRef ? span.startRef : `${span.startRef} to ${span.endRef}`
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
