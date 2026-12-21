/** What each thing that happens on the session screen changes. */
import { focusField } from "@tutor/design-system/tui"
import type { CourseId } from "@tutor/domain"
import { type AnswerContent, AnswerText, NodeId } from "@tutor/domain/beat"
import type { CourseView } from "@tutor/core/views"
import { type PassageState, pressUnit } from "@tutor/ui/corpus/logic"
import { Effect, Equal, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component } from "effect/ui"
import { type LiveCourse, SessionLive } from "../live.ts"
import { RemoveOwnNode, SendAnswer, SendSteer } from "./commands.ts"
import {
  type Draft,
  emptyDraft,
  Panel,
  SessionDefinition,
  SessionMessage as Message,
  type SessionModel
} from "./definition.ts"
import { askForFinal, done } from "./closing.ts"
import { runOf } from "./run.ts"
import { liveNow, type Showing, showing, talksHere } from "./showing.ts"
import { BEGIN, inWords, isGoing, isHere, lessonOf, saying, sayingAgain, steerWords, told } from "./talk.ts"

type Live = AsyncResult.AsyncResult<LiveCourse, unknown>

const shownIn = (model: SessionModel, live: Live): Showing | undefined => {
  const now = liveNow(live)
  return now === undefined ? undefined : showing(model, now)
}

/** The field the learner answers in. The shell's answer bar names it. */
export const ANSWER = "answer"

/** The draft as an answer. Nothing in it is `undefined`. */
const contentOf = ({ choice, picked, span, sure, text }: Draft): AnswerContent => ({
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
      return "You're signed out, so it didn't send. Sign in again, then send it."
    case 403:
      return "This session has all the answers it can hold. Ask your agent to start another."
    case 409:
      return "This session ended before your answer arrived."
    default:
      return "It didn't send. Check your connection, then send it again."
  }
}

const callFailed = { steer: "The tutor didn't get that. Try again.", remove: "That's still on the map. Try again." }

/** The level that moved since the screen last looked, if one did. */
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

/** What a new beat clears away. `still` shows it whole. */
const caughtUp = (model: SessionModel, live: LiveCourse, still: boolean): Partial<SessionModel> => {
  const latest = lessonOf(model, live).ids.at(-1) ?? null
  if (latest === model.beatId) return {}
  // A beat that's answered already has been heard, so a screen opened again doesn't say it from the start.
  const heardIt = live.stage.pendingAnswer?.beatId === latest
  return {
    beatId: latest,
    // Someone looking back stays there. The beat starts once they return.
    viewing: model.beatId === null ? null : model.viewing,
    revealed: still || heardIt ? Number.MAX_SAFE_INTEGER : 0,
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
  }
}

const passageState = ({ span }: Draft): PassageState =>
  span === null ? { _tag: "Selecting" } : { _tag: "Selected", ...span }

const remove = (courseId: CourseId, nodeId: NodeId) =>
  RemoveOwnNode.make({ courseId, nodeId }).pipe(
    Command.match({
      onSuccess: () => Message.CallArrived(),
      onFailure: () => Message.CallFailed({ doing: "remove" })
    })
  )

const ConnectAgain = Command.make("ConnectAgain", {}, () => Effect.as(SessionLive.invalidate(), Component.noop))

const heard = SessionDefinition.update("Heard", ($) => {
  const { live } = $.queries
  const { model } = $
  if (!AsyncResult.isSuccess(live)) return model
  const { connected, course } = live.value
  const news = movedLevel(model.levels, course)
  const beat = caughtUp(model, live.value, $.props.still)
  return $.evolve({
    ...beat,
    run: runOf(model.run, model.levels, live.value),
    levels: Object.fromEntries(course.skills.map(({ level, skillId }) => [skillId, level])),
    reached: model.reached || connected,
    news: news ?? ("beatId" in beat ? aged(model.news) : model.news)
  })
})

const send = SessionDefinition.update(($) => {
  const { model } = $
  const live = liveNow($.queries.live)
  if (live === undefined || model.sending || isGoing(model)) return model
  const shown = showing(model, live)
  if (shown === undefined) {
    return isHere(live.course.activeAgent) ? $.evolve(saying(model, live, model.draft.text)) : model
  }
  const { on, turn } = shown
  if (!isAnswer(model.draft)) return model
  if (on.session === undefined || turn !== undefined || talksHere(shown)) {
    return $.evolve(saying(model, live, inWords(model.draft, on)))
  }
  const { beatId, sessionId } = on.session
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
  PressedPlay: ($) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined || shown.standing === "Replaying") return $.model
    return shown.revealed === undefined
      ? $.evolve({ revealed: 0, paused: false })
      : $.evolve({ paused: !$.model.paused })
  },
  ShowedAll: ($) => $.evolve({ revealed: Number.MAX_SAFE_INTEGER, paused: false }),
  WentTo: ($, { index }) => {
    const live = liveNow($.queries.live)
    if (live === undefined) return $.model
    const { ids } = lessonOf($.model, live)
    const at = Math.max(0, Math.min(index, ids.length - 1))
    return $.evolve({ viewing: at === ids.length - 1 ? null : (ids[at] ?? null), panel: null })
  },
  Returned: ($) => $.evolve({ viewing: null, panel: null }),
  PressedPart: ($, { part }) => $.evolve(redraft($.model, { picked: part === null ? null : NodeId.make(part) })),
  PressedUnit: ($, { ref }) => {
    const passage = shownIn($.model, $.queries.live)?.on.passage
    if (passage === undefined) return $.model
    const next = pressUnit(passageState($.model.draft), ref, passage.units)
    const span =
      next._tag === "Selected" ? { startRef: NodeId.make(next.startRef), endRef: NodeId.make(next.endRef) } : null
    return $.evolve(redraft($.model, { span }))
  },
  PickedChoice: ($, { block, value }) =>
    $.evolve(redraft($.model, { picked: block === null ? null : NodeId.make(block), choice: value })),
  PickedSure: ($, { sure }) => $.evolve(redraft($.model, { sure })),
  PressedAnswer: ($) => $.run(focusField(ANSWER)),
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
  PressedBegin: ($) => {
    const live = liveNow($.queries.live)
    return live === undefined ? $.model : $.evolve({ ...saying($.model, live, BEGIN), draft: $.model.draft })
  },
  TurnMoved: ($, { event }) => {
    const { model } = $
    const live = liveNow($.queries.live)
    const last = model.talk.at(-1)
    if (live === undefined || last === undefined || last.state !== "going") return model
    const moved = { ...model, slow: false, talk: [...model.talk.slice(0, -1), told(last, event)] }
    const next = { ...moved, ...caughtUp(moved, live, $.props.still) }
    return $.set(event._tag === "Failed" ? { ...next, error: event.message } : next)
  },
  PressedAgain: ($) => {
    const live = liveNow($.queries.live)
    return live === undefined ? $.model : $.evolve(sayingAgain($.model, live))
  },
  ChangedReading: ($, message) => {
    const guess = shownIn($.model, $.queries.live)?.on.guess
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
    const live = liveNow($.queries.live)
    const shown = shownIn($.model, $.queries.live)
    if (live === undefined || shown === undefined) return $.model
    const { session } = shown.on
    if (session === undefined || talksHere(shown)) {
      return $.evolve({ ...saying($.model, live, steerWords[signal]), panel: null })
    }
    return $.evolve({ panel: null, notice: null }).run(
      SendSteer.make({ courseId: $.props.courseId, sessionId: session.sessionId, signal }).pipe(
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
  ToggledOutline: ($, { open }) => $.evolve({ outline: open }),
  PressedRetry: ($) => $.run(ConnectAgain.make()),
  PressedDone: done,
  PressedFinal: askForFinal
})
