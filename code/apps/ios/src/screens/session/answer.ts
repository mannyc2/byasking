/**
 * Sending what the learner made of the beat. With an agent of their own
 * teaching, it goes to the stage as an answer, and waits in the outbox when
 * there's no network. With nobody else teaching, it's a turn with the hosted
 * tutor, whose reply streams in.
 */
import { beforeTool, isHere, whyNotSaid } from "@tutor/client/hostedTurn"
import { reviewAsked } from "@tutor/core/hosted/review"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { felt } from "../../services/haptics.ts"
import { SendAnswer } from "../../services/stage.ts"
import { chosenWords, contentOf, isAnswer, pointedAt, whyNotText } from "@tutor/client/session"
import { type Draft, emptyDraft } from "@tutor/client/sessionModel"
import { SessionDefinition, SessionMessage as Message, type SessionModel } from "./model.ts"
import { type Showing, shownIn } from "./showing.ts"

export const HELD = "No connection. Your answer will send when you're back."

/** What the learner pressed or picked, in words: a stretch of a passage, a choice's label, or a part's name. */
export const selectionOf = (draft: Draft, { on }: Showing): string | undefined =>
  (draft.span === null ? chosenWords(draft, on) : undefined) ?? pointedAt(draft, on)

/** What the hosted tutor is told: the learner's words, with what they picked on the stage. */
export const turnMessage = (draft: Draft, shown: Showing | undefined) => {
  const pick = shown === undefined ? undefined : selectionOf(draft, shown)
  const words = draft.text.trim()
  if (pick === undefined) return words
  return words === "" ? `I pick ${pick}.` : `${words} (about ${pick})`
}

/** A new turn with the hosted tutor: its stream starts as the model says it's thinking. */
const startTurn = (model: SessionModel, asked: string): Partial<SessionModel> => ({
  turn: { id: (model.turn?.id ?? 0) + 1, asked, reply: "", working: null, state: "thinking", error: null, beat: false },
  draft: emptyDraft,
  again: null,
  error: null,
  slow: false,
  panel: null
})

/** Sends the draft: an answer on the stage, or a turn with the hosted tutor. */
export const send = SessionDefinition.update(($) => {
  const { model } = $
  const { live } = $.queries
  if (!AsyncResult.isSuccess(live) || model.sending || model.turn?.state === "thinking") return model
  const shown = shownIn(model, live)
  if (isHere(live.value.course.activeAgent)) {
    const asked = turnMessage(model.draft, shown)
    if (asked === "") return model
    const error = whyNotSaid(asked)
    if (error !== undefined) return $.evolve({ error })
    return $.evolve(startTurn(model, asked)).run(felt("select"))
  }
  if (shown === undefined || !isAnswer(model.draft)) return model
  const { beatId, sessionId } = shown.on.source
  const content = contentOf(model.draft)
  const text: string = content.text ?? ""
  const wrong = whyNotText(text)
  if (wrong !== undefined) return $.evolve({ error: wrong })
  return $.evolve({ sending: true, error: null }).run(
    SendAnswer.make({ sessionId, beatId, content, again: model.again }).pipe(
      Command.match({
        onSuccess: ({ held }) => Message.AnswerArrived({ sessionId, beatId, text, held }),
        onFailure: ({ eventId, status }) => Message.AnswerFailed({ eventId, status })
      })
    )
  )
})

/**
 * Begins with the review the learner pressed, once the course and the time are known. While an agent of theirs teaches
 * the course the screen follows that, and one that isn't due any more leaves the screen as it is before any lesson.
 */
export const openedReview = SessionDefinition.update(($) => {
  const { model } = $
  const { live } = $.queries
  if (model.opening === null || model.now === null || !AsyncResult.isSuccess(live)) return model
  const { course } = live.value
  const asked = isHere(course.activeAgent) ? reviewAsked(course, model.opening, model.now) : undefined
  return $.evolve({ opening: null, ...(asked === undefined ? {} : startTurn(model, asked.message)) })
})

/** A piece of the hosted tutor's reply. One from a turn that's been replaced is old news. */
export const turnHeard = SessionDefinition.update("TurnHeard", ($, { event, turn: id }) => {
  const { turn } = $.model
  if (turn === null || turn.id !== id || turn.state !== "thinking") return $.model
  const next = (change: Partial<typeof turn>) => $.evolve({ turn: { ...turn, ...change } })
  switch (event._tag) {
    case "TextDelta":
      return next({ reply: turn.reply + event.text })
    case "ToolCall":
      return next({ reply: beforeTool(turn.reply), working: event.name })
    case "ToolResult":
      return next({ working: null })
    case "BeatReady":
      return next({ beat: true })
    // The phone draws no diagrams yet, and the plan's screen shows how much of the budget is left.
    case "DiagramReady":
    case "SpendNotice":
      return $.model
    case "Done":
      return next({ state: "done", working: null }).run(felt("success"))
    case "Failed":
      return $.evolve({
        turn: { ...turn, state: "failed", working: null, error: event.message },
        // The words come back, so the learner can send them again.
        draft: $.model.draft.text === "" ? { ...$.model.draft, text: turn.asked } : $.model.draft
      }).run(felt("error"))
  }
})
