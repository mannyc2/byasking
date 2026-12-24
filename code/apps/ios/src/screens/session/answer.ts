/**
 * Sending what the learner made of the beat. With an agent of their own
 * teaching, it goes to the stage as an answer, and waits in the outbox when
 * there's no network. With nobody else teaching, it's a turn with the hosted
 * tutor, whose reply streams in.
 */
import { MAX_MESSAGE } from "@tutor/core/capabilities/hosted"
import { reviewAsked } from "@tutor/core/hosted/review"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { felt } from "../../services/haptics.ts"
import { SendAnswer } from "../../services/stage.ts"
import { contentOf, isAnswer, pointedAt, whyNotText } from "@tutor/client/session"
import { type Draft, emptyDraft } from "@tutor/client/sessionModel"
import { SessionDefinition, SessionMessage as Message, type SessionModel } from "./model.ts"
import { isHosted, type Showing, shownIn } from "./showing.ts"

const TURN_TOO_LONG = `That's more than ${MAX_MESSAGE} characters. Shorten it, then send it again.`

export const HELD = "No connection. Your answer will send when you're back."

/** What the learner pressed or picked, in words: a part's name, a choice's label, or a stretch of a passage. */
export const selectionOf = (draft: Draft, { on }: Showing): string | undefined => {
  const { choice, picked, span } = draft
  if (span !== null) return pointedAt(draft, on)
  const { ask, scene } = on.source
  const asked =
    ask?._tag === "Choice" && picked === null ? ask.choices.find(({ value }) => value === choice) : undefined
  if (asked !== undefined) return asked.label
  if (picked === null) return undefined
  const blocks = scene._tag === "ArtifactBlocks" ? scene.blocks : []
  const block = blocks.find(({ id }) => id === picked)
  const label = block?._tag === "Choice" ? block.choices.find(({ value }) => value === choice)?.label : undefined
  return label ?? pointedAt(draft, on)
}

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
  if (isHosted(live.value.course)) {
    const asked = turnMessage(model.draft, shown)
    if (asked === "") return model
    if (asked.length > MAX_MESSAGE) return $.evolve({ error: TURN_TOO_LONG })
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
  const asked = isHosted(course) ? reviewAsked(course, model.opening, model.now) : undefined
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
      return next({ working: event.name })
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
