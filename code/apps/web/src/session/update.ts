/** What each thing that happens on the session page changes. */
import { Equal, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import type { CourseId } from "@tutor/domain"
import { type AnswerContent, AnswerText, NodeId } from "@tutor/domain/beat"
import type { CourseView } from "@tutor/core/views"
import { type PassageState, pressUnit } from "@tutor/ui/corpus/logic"
import { RemoveOwnNode, SendAnswer, SendSteer } from "./commands.ts"
import {
  type Draft,
  emptyDraft,
  freshModel,
  Panel,
  SessionDefinition,
  SessionMessage as Message,
  type SessionModel
} from "./definition.ts"
import { type Showing, showing } from "./showing.ts"
import type { LiveCourse } from "./SessionLive.ts"

const shownIn = (model: SessionModel, live: AsyncResult.AsyncResult<LiveCourse, unknown>): Showing | undefined =>
  Option.getOrUndefined(Option.map(AsyncResult.value(live), (now) => showing(model, now)))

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

const whyNotSent = (status: number): string => {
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

const callFailed = {
  steer: "The tutor didn't get that. Try again.",
  remove: "That's still on the map. Try again."
}

/** The level that moved since the page last looked, if one did. */
const movedLevel = (levels: SessionModel["levels"], { skills }: CourseView): SessionModel["news"] => {
  for (const { level, name, skillId } of skills) {
    const from = levels[skillId]
    if (from !== undefined && from !== level) return { skill: name, from, to: level, settled: false }
  }
  return null
}

/** News is said in full until the next beat, in a line for that one, and then it's old. */
const aged = (news: SessionModel["news"]) => (news === null || news.settled ? null : { ...news, settled: true })

/** A change to what's being sent makes it another answer, so a try that failed no longer counts for it. */
const redraft = (model: SessionModel, draft: Partial<Draft>): Partial<SessionModel> => ({
  draft: { ...model.draft, ...draft },
  again: null,
  error: null
})

const goTo = (model: SessionModel, live: LiveCourse, index: number): Partial<SessionModel> => {
  const { beats } = live.stage
  const last = beats.length - 1
  const at = Math.max(0, Math.min(index, last))
  return { viewing: at === last ? null : (beats[at]?.beatId ?? null), panel: null }
}

const passageState = ({ span }: Draft): PassageState =>
  span === null ? { _tag: "Selecting" } : { _tag: "Selected", ...span }

const heard = SessionDefinition.update("Heard", ($) => {
  const { live } = $.queries
  const { model } = $
  if (!AsyncResult.isSuccess(live)) return model
  const { connected, course, stage } = live.value
  const latest = stage.beats.at(-1)
  const news = movedLevel(model.levels, course)
  const levels = Object.fromEntries(course.skills.map(({ level, skillId }) => [skillId, level]))
  const kept = { levels, reached: model.reached || connected, news: news ?? model.news }
  if (latest === undefined) {
    const { now, onControl, wide } = model
    return $.set({ ...freshModel, ...kept, now, onControl, wide })
  }
  if (latest.beatId === model.beatId) return $.evolve(kept)
  // A beat that's answered already has been heard, so a page opened again doesn't say it from the start.
  const heardIt = stage.pendingAnswer?.beatId === latest.beatId
  return $.evolve({
    ...kept,
    news: news ?? aged(model.news),
    beatId: latest.beatId,
    // Someone looking back stays there. The beat starts once they return.
    viewing: model.beatId === null ? null : model.viewing,
    revealed: heardIt ? Number.MAX_SAFE_INTEGER : 0,
    paused: false,
    // What they were writing is still theirs. What they pressed was on the last beat.
    draft: { ...emptyDraft, text: model.draft.text },
    again: null,
    error: null,
    notice: null,
    answered: false,
    slow: false,
    reading: null,
    panel: null,
    outline: false
  })
})

const send = SessionDefinition.update(($) => {
  const { model } = $
  const shown = shownIn(model, $.queries.live)
  if (shown === undefined || model.sending || !isAnswer(model.draft)) return model
  const { beatId, sessionId } = shown.on.source
  const content = contentOf(model.draft)
  const text: string = content.text ?? ""
  if (text !== "" && !isText(text)) return $.evolve({ error: text.length > 600 ? TOO_LONG : NOT_PLAIN })
  return $.evolve({ sending: true, error: null }).run(
    SendAnswer.make({ courseId: $.props.courseId, sessionId, beatId, content, again: model.again }).pipe(
      Command.match({
        onSuccess: () => Message.AnswerArrived({ beatId, text }),
        onFailure: ({ eventId, status }) => Message.AnswerFailed({ eventId, status })
      })
    )
  )
})

export const update = SessionDefinition.update({
  Heard: heard,
  SaidWord: ($) => $.evolve({ revealed: $.model.revealed + 1 }),
  TookLong: ($) => $.evolve({ slow: true }),
  Ticked: ($, { now }) => $.evolve({ now }),
  Resized: ($, { wide }) => $.evolve({ wide }),
  MovedFocus: ($, { onControl }) => $.evolve({ onControl }),
  PressedPlay: ($) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined || shown.standing === "Replaying") return $.model
    return shown.revealed === undefined
      ? $.evolve({ revealed: 0, paused: false })
      : $.evolve({ paused: !$.model.paused })
  },
  WentTo: ($, { index }) => {
    const { live } = $.queries
    return AsyncResult.isSuccess(live) ? $.evolve(goTo($.model, live.value, index)) : $.model
  },
  Stepped: ($, { by }) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined) return $.model
    // There's nothing later than the latest, so forward there lets the rest of its words out.
    return by === 1 && shown.index === shown.count - 1
      ? $.evolve({ revealed: Math.max($.model.revealed, shown.on.words), paused: false })
      : $.evolve(goTo($.model, shown.live, shown.index + by))
  },
  Returned: ($) => $.evolve({ viewing: null, panel: null }),
  PressedPart: ($, { part }) => $.evolve(redraft($.model, { picked: part === null ? null : NodeId.make(part) })),
  PressedUnit: ($, { ref }) => {
    const scene = shownIn($.model, $.queries.live)?.on.source.scene
    if (scene?._tag !== "Passage") return $.model
    const next = pressUnit(passageState($.model.draft), ref, scene.units)
    const span =
      next._tag === "Selected" ? { startRef: NodeId.make(next.startRef), endRef: NodeId.make(next.endRef) } : null
    return $.evolve(redraft($.model, { span }))
  },
  PickedChoice: ($, { block, value }) =>
    $.evolve(redraft($.model, { picked: block === null ? null : NodeId.make(block), choice: value })),
  PickedSure: ($, { sure }) => $.evolve(redraft($.model, { sure })),
  Typed: ($, { text }) => $.evolve(redraft($.model, { text })),
  ClearedPick: ($) => $.evolve(redraft($.model, { picked: null, choice: null, span: null, replaces: null })),
  PressedSend: send,
  AnswerArrived: ($, { beatId, text }) => {
    const { beatId: current, draft } = $.model
    const arrived = { sending: false, again: null }
    // The tutor went on while it was on its way. Only what they wrote since is still to send.
    if (beatId !== current) {
      return $.evolve({ ...arrived, draft: draft.text.trim() === text ? { ...draft, text: "" } : draft })
    }
    const done = $.evolve({ ...arrived, draft: emptyDraft, answered: true, slow: false, panel: null })
    return draft.replaces === null ? done : done.run(remove($.props.courseId, draft.replaces))
  },
  // The words stay, so the learner can send them again.
  AnswerFailed: ($, { eventId, status }) =>
    $.evolve({ sending: false, again: eventId, error: whyNotSent(status), reading: null }),
  ChangedReading: ($, message) => {
    const guess = shownIn($.model, $.queries.live)?.on.source.guess
    if (guess === undefined || $.model.sending) return $.model
    const draft = { ...$.model.draft, picked: guess.under, choice: message.value }
    return $.combine(($$) => $$.evolve({ ...redraft($$.model, draft), reading: message.value }), send)
  },
  PickedAction: ($, { action, part }) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined) return $.model
    if (action === "why") return $.evolve({ panel: Panel.Why({ part }) })
    const own = shown.on.ownNodes.find(({ nodeId }) => nodeId === part)
    const closed = { panel: null }
    if (own !== undefined) {
      return action === "remove"
        ? $.evolve(closed).run(remove($.props.courseId, own.nodeId))
        : $.evolve({ ...closed, ...redraft($.model, { text: own.text, picked: own.under, replaces: own.nodeId }) })
    }
    // What the tutor put there only the tutor can take off, so this starts the words that ask for it.
    const asks = action === "remove" ? "Please take this off." : "That's not what I meant."
    const text = $.model.draft.text.trim() === "" ? asks : $.model.draft.text
    return $.evolve({ ...closed, ...redraft($.model, { text, picked: NodeId.make(part) }) })
  },
  Steered: ($, { signal }) => {
    const sessionId = shownIn($.model, $.queries.live)?.on.source.sessionId
    if (sessionId === undefined) return $.model
    return $.evolve({ panel: null, notice: null }).run(
      SendSteer.make({ courseId: $.props.courseId, sessionId, signal }).pipe(
        Command.match({
          onSuccess: () => Message.CallArrived(),
          onFailure: () => Message.CallFailed({ doing: "steer" })
        })
      )
    )
  },
  CallArrived: ($) => $.evolve({ notice: null }),
  CallFailed: ($, { doing }) => $.evolve({ notice: callFailed[doing] }),
  // A panel that closes as another opens says so after it, and that mustn't close the new one.
  Toggled: ($, { open, panel }) =>
    open ? $.evolve({ panel }) : Equal.equals($.model.panel, panel) ? $.evolve({ panel: null }) : $.model,
  ToggledOutline: ($, { open }) => $.evolve({ outline: open })
})

const remove = (courseId: CourseId, nodeId: NodeId) =>
  RemoveOwnNode.make({ courseId, nodeId }).pipe(
    Command.match({
      onSuccess: () => Message.CallArrived(),
      onFailure: () => Message.CallFailed({ doing: "remove" })
    })
  )
