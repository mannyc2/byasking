/**
 * Sending what the learner made of the beat. With an agent of their own
 * teaching, it goes to the stage as an answer, and waits in the outbox when
 * there's no network. With nobody else teaching, it's a turn with the hosted
 * tutor, whose reply streams in.
 */
import { type AnswerContent, AnswerText } from "@tutor/domain/beat"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { PlayHaptic } from "../../services/haptics.ts"
import { MOST_TURN_CHARACTERS, type TurnEvent } from "../../services/hostedTutor.ts"
import { SendAnswer } from "../../services/stage.ts"
import { nameOf } from "./beats.ts"
import { type Draft, emptyDraft, SessionDefinition, SessionMessage as Message, type SessionModel } from "./model.ts"
import { isHosted, type Showing, shownIn } from "./showing.ts"

/** The draft as an answer. Nothing in it is `undefined`. */
export const contentOf = ({ choice, picked, span, sure, text }: Draft): AnswerContent => ({
  ...(picked === null ? {} : { pickedNodeId: picked }),
  ...(choice === null ? {} : { pickedChoice: choice }),
  ...(span === null ? {} : { selectedSpan: span }),
  ...(text.trim() === "" ? {} : { text: text.trim() }),
  ...(sure === "asking" || sure === "skipped" ? {} : { confidence: sure })
})

/** Confidence alone answers nothing. */
export const isAnswer = ({ choice, picked, span, text }: Draft): boolean =>
  choice !== null || picked !== null || span !== null || text.trim() !== ""

const isText: (text: string) => boolean = Schema.is(AnswerText)
const TOO_LONG = "That's more than 600 characters. Shorten it, then send it again."
const NOT_PLAIN = "Links, HTML and hidden characters can't be sent. Take them out, then send it again."
const TURN_TOO_LONG = "That's more than 4000 characters. Shorten it, then send it again."

export const whyNotSent = (status: number): string => {
  switch (status) {
    case 401:
      return "You're signed out, so it didn't send. Sign in again, then send it."
    case 403:
      return "This session has all the answers it can hold. Ask your agent to start another."
    case 409:
      return "This session ended before your answer arrived."
    default:
      return "It didn't send. Check your connection, then send it again."
  }
}

export const HELD = "No connection. Your answer will send when you're back."

const haptic = (kind: "select" | "success" | "warning" | "error") => PlayHaptic.make({ kind }).pipe(Command.asNoop)

/** What the learner pressed or picked, in words: a part's name, a choice's label, or a stretch of a passage. */
export const selectionOf = ({ choice, picked, span }: Draft, { on }: Showing): string | undefined => {
  if (span !== null) return span.startRef === span.endRef ? span.startRef : `${span.startRef} to ${span.endRef}`
  const { ask, scene } = on.source
  const asked =
    ask?._tag === "Choice" && picked === null ? ask.choices.find(({ value }) => value === choice) : undefined
  if (asked !== undefined) return asked.label
  if (picked === null) return undefined
  const blocks = scene._tag === "ArtifactBlocks" ? scene.blocks : []
  const block = blocks.find(({ id }) => id === picked)
  const label = block?._tag === "Choice" ? block.choices.find(({ value }) => value === choice)?.label : undefined
  return label ?? nameOf(on, picked)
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
    if (asked.length > MOST_TURN_CHARACTERS) return $.evolve({ error: TURN_TOO_LONG })
    return $.evolve(startTurn(model, asked)).run(haptic("select"))
  }
  if (shown === undefined || !isAnswer(model.draft)) return model
  const { beatId, sessionId } = shown.on.source
  const content = contentOf(model.draft)
  const text: string = content.text ?? ""
  if (text !== "" && !isText(text)) return $.evolve({ error: text.length > 600 ? TOO_LONG : NOT_PLAIN })
  return $.evolve({ sending: true, error: null }).run(
    SendAnswer.make({ courseId: $.props.courseId, sessionId, beatId, content, again: model.again }).pipe(
      Command.match({
        onSuccess: ({ held }) => Message.AnswerArrived({ beatId, text, held }),
        onFailure: ({ eventId, status }) => Message.AnswerFailed({ eventId, status })
      })
    )
  )
})

/** The answer is in, or waits for the network. Only what was written since is still to send. */
export const arrived = SessionDefinition.update("AnswerArrived", ($, { beatId, held, text }) => {
  const { beatId: current, draft } = $.model
  const done = { sending: false, again: null, held, notice: held ? HELD : null }
  const feel = haptic(held ? "warning" : "success")
  if (beatId !== current) {
    return $.evolve({ ...done, draft: draft.text.trim() === text ? { ...draft, text: "" } : draft }).run(feel)
  }
  return $.evolve({ ...done, draft: emptyDraft, answered: true, slow: false, panel: null }).run(feel)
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
    case "Done":
      return next({ state: "done", working: null }).run(haptic("success"))
    case "Failed":
      return $.evolve({
        turn: { ...turn, state: "failed", working: null, error: event.message },
        // The words come back, so the learner can send them again.
        draft: $.model.draft.text === "" ? { ...$.model.draft, text: turn.asked } : $.model.draft
      }).run(haptic("error"))
  }
})

/** What a turn's events tell the screen. */
export const turnMessageOf = (id: number) => (event: TurnEvent) => Message.TurnHeard({ turn: id, event })
