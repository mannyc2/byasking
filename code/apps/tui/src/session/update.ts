/** What each thing that happens on the session screen changes. */
import { readAgain } from "@tutor/client/readAgain"
import {
  ALL_OUT,
  arrived,
  changedReading,
  contentOf,
  freshBeat,
  heardCourse,
  isAnswer,
  notSent,
  pickedAction,
  removeReplaced,
  sessionUpdates,
  steer,
  wentTo,
  whyNotSent,
  whyNotText
} from "@tutor/client/session"
import { isHere } from "@tutor/client/hostedTurn"
import { Panel } from "@tutor/client/sessionModel"
import { runOf } from "@tutor/client/sessionRun"
import { type LiveCourse, SendAnswer, SessionLive } from "@tutor/client/stage"
import { reviewAsked } from "@tutor/core/hosted/review"
import { focusField } from "@tutor/design-system/tui"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { askForFinal, done } from "./closing.ts"
import { SessionDefinition, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { liveNow, showing, shownIn, talksHere } from "./showing.ts"
import { BEGIN, inWords, isGoing, lessonOf, saying, sayingAgain, steerWords, told } from "./talk.ts"

/** The field the learner answers in. The shell's answer bar names it. */
export const ANSWER = "answer"

/** What a new beat clears away, if one came. `still` shows it whole. */
const caughtUp = (model: SessionModel, live: LiveCourse, still: boolean) => {
  const latest = lessonOf(model, live).ids.at(-1) ?? null
  return latest === model.beatId ? undefined : freshBeat(model, latest, live, still)
}

const ConnectAgain = readAgain("ConnectAgain", SessionLive)

const heard = SessionDefinition.update("Heard", ($) => {
  const { live } = $.queries
  const { model } = $
  if (!AsyncResult.isSuccess(live)) return model
  const beat = caughtUp(model, live.value, $.props.still)
  return $.evolve({
    ...beat,
    run: runOf(model.run, model.levels, live.value),
    ...heardCourse(model, live.value, beat !== undefined)
  })
})

/**
 * Begins with the review the learner pressed. While an agent of theirs teaches the course the screen follows that, and
 * one that isn't due any more leaves the screen as it is before any lesson.
 */
const openedReview = SessionDefinition.update(($) => {
  const { model } = $
  const live = liveNow($.queries.live)
  if (model.opening === null || live === undefined) return model
  const { course } = live
  const asked = isHere(course.activeAgent) ? reviewAsked(course, model.opening, $.props.now) : undefined
  return $.evolve({ opening: null, ...(asked === undefined ? {} : saying(model, live, asked.message)) })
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
  if (on.source === undefined || turn !== undefined || talksHere(shown)) {
    return $.evolve(saying(model, live, inWords(model.draft, on)))
  }
  const { beatId, sessionId } = on.source
  const content = contentOf(model.draft)
  const text: string = content.text ?? ""
  const wrong = whyNotText(text)
  if (wrong !== undefined) return $.evolve({ error: wrong })
  return $.evolve({ sending: true, error: null }).run(
    SendAnswer.make({ sessionId, beatId, content, again: model.again }).pipe(
      Command.match({
        onSuccess: () => Message.AnswerArrived({ sessionId, beatId, text }),
        onFailure: ({ eventId, status }) => Message.AnswerFailed({ eventId, status })
      })
    )
  )
})

export const update = SessionDefinition.update({
  ...sessionUpdates(
    shownIn,
    SessionDefinition.update(($) => $.evolve({}))
  ),
  Heard: ($, message) => $.combine(($$) => heard($$, message), openedReview),
  ShowedAll: ($) => $.evolve({ revealed: ALL_OUT, paused: false }),
  WentTo: ($, { index }) => {
    const live = liveNow($.queries.live)
    if (live === undefined) return $.model
    return $.evolve(wentTo(lessonOf($.model, live).ids, index))
  },
  PressedAnswer: ($) => $.run(focusField(ANSWER)),
  PressedSend: send,
  AnswerArrived: ($, message) => $.evolve(arrived($.model, message)).run(...removeReplaced($.model, message)),
  AnswerFailed: ($, { eventId, status }) => $.evolve(notSent(eventId, whyNotSent(status))),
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
  ChangedReading: ($, { value }) => {
    const change = changedReading($.model, shownIn($.model, $.queries.live)?.on, value)
    return change === undefined ? $.model : $.combine(($$) => $$.evolve(change), send)
  },
  PickedAction: ($, message) => {
    const on = shownIn($.model, $.queries.live)?.on
    if (on === undefined) return $.model
    if (message.action === "why") return $.evolve({ panel: Panel.Why({ part: message.part }) })
    const { change, run } = pickedAction($.model, on, message)
    return $.evolve(change).run(...run)
  },
  Steered: ($, { signal }) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined) return $.model
    const { source } = shown.on
    return source === undefined || talksHere(shown)
      ? $.evolve({ ...saying($.model, shown.live, steerWords[signal]), panel: null })
      : $.evolve({ panel: null, notice: null }).run(steer(source.sessionId, signal))
  },
  PressedRetry: ($) => $.run(ConnectAgain.make()),
  PressedDone: done,
  PressedFinal: askForFinal
})
