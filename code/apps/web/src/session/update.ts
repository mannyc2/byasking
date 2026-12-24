/** What each thing that happens on the session page changes. */
import {
  arrived,
  changedReading,
  contentOf,
  freshBeat,
  heardCourse,
  isAnswer,
  notSent,
  pickedAction,
  redraft,
  removeNode,
  removeReplaced,
  sessionUpdates,
  steer,
  wentTo,
  whyNotSent,
  whyNotText
} from "@tutor/client/session"
import { Panel } from "@tutor/client/sessionModel"
import { partsOf } from "@tutor/client/sessionStage"
import { type LiveCourse, SendAnswer } from "@tutor/client/stage"
import type { SteerSignal } from "@tutor/domain/beat"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { messageOf } from "./answer.ts"
import { freshModel, GUESS, SessionDefinition, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { shownIn } from "./showing.ts"
import {
  begin,
  closedSpend,
  openedReview,
  pickedTeacher,
  sentAgain,
  startedLesson,
  stoppedTurn,
  turnLost,
  turnTold,
  withStage
} from "./turns.ts"

const SIGN_IN = "Sign in again in another tab, then send it."

/** Our own tutor reads messages, so it's asked in words. */
const steerWords: Record<SteerSignal, string> = {
  harder: "That's too easy for me. Make it harder.",
  easier: "That's too hard for me. Make it easier.",
  just_tell_me: "Just tell me the answer."
}

/** The place among what's shown: a turn of our own tutor's goes by its place, and a beat by its id. */
const goTo = (model: SessionModel, { stage }: LiveCourse, index: number, count: number): Partial<SessionModel> => {
  if (model.teacher === "here") {
    const { viewing, ...rest } = wentTo([...Array(count).keys()], index)
    return { ...rest, hosted: { ...model.hosted, viewing } }
  }
  return wentTo(
    stage.beats.map(({ beatId }) => beatId),
    index
  )
}

const heard = SessionDefinition.update("Heard", ($) => {
  const { live } = $.queries
  const { model } = $
  if (!AsyncResult.isSuccess(live)) return model
  // An agent's beat waits on its own side of the page. Only one our tutor showed joins the lesson here.
  if (model.teacher === "here") {
    const here = $.evolve({ ...heardCourse(model, live.value, false), ...withStage(model, live.value) })
    return $.combine(() => here, openedReview)
  }
  const latest = live.value.stage.beats.at(-1)?.beatId
  const isNew = latest !== undefined && latest !== model.beatId
  const kept = heardCourse(model, live.value, isNew)
  if (latest === undefined) {
    const { hosted, inspector, inspectorTab, now, onControl, teacher, wide } = model
    return $.set({ ...freshModel, ...kept, hosted, inspector, inspectorTab, now, onControl, teacher, wide })
  }
  return $.evolve(isNew ? { ...kept, ...freshBeat(model, latest, live.value), exploring: false } : kept)
})

/** Someone with no agent has nobody to watch, so our own tutor is the one to start with. */
const heardAgents = SessionDefinition.update("HeardAgents", ($) => {
  const { agents } = $.queries
  const alone = AsyncResult.isSuccess(agents) && agents.value.agents.length === 0
  return $.model.teacher === null && alone ? $.evolve({ teacher: "here" }) : $.model
})

/**
 * An answer to a beat the server keeps goes there, where its agent reads it. Our own tutor is told in words besides,
 * once it's in, and a picture only this page has is answered in words alone.
 */
const send = SessionDefinition.update(($) => {
  const { model } = $
  const here = model.teacher === "here"
  const { draft } = model
  const shown = shownIn(model, $.queries.live)
  if (model.sending || !isAnswer(draft) || shown?.streaming === true) return model
  const text = draft.text.trim()
  const next = here ? messageOf(draft, shown?.on, Option.getOrUndefined(AsyncResult.value($.queries.board))) : null
  const source = shown?.on.source
  if (source === undefined) return next === null ? model : $.combine(begin(next, text))
  const error = whyNotText(text)
  if (error !== undefined) return $.evolve({ error })
  const { beatId, sessionId } = source
  const content = contentOf(draft)
  return $.evolve({ sending: true, error: null }).run(
    SendAnswer.make({ sessionId, beatId, content, again: model.again }).pipe(
      Command.match({
        onSuccess: () => Message.AnswerArrived({ sessionId, beatId, text, next }),
        onFailure: ({ eventId, status }) => Message.AnswerFailed({ eventId, status, next })
      })
    )
  )
})

const picked = SessionDefinition.update("PickedAction", ($, message) => {
  const { model } = $
  const { action, part } = message
  const on = shownIn(model, $.queries.live)?.on
  if (on === undefined) return model
  const given = part === GUESS || partsOf(on.beat.scene).some(({ id, why }) => id === part && why !== undefined)
  // A part without a reason has one all the same, and our own tutor can be asked for it.
  if (action === "why" && (given || model.teacher !== "here")) return $.evolve({ panel: Panel.Why({ part }) })
  // The tutor's guess is about a part, and what's said of the guess goes with it.
  const about = part === GUESS ? (on.source?.guess?.under ?? part) : part
  const { change, run } = pickedAction(model, on, message, about)
  return $.evolve(change).run(...run)
})

const steered = SessionDefinition.update("Steered", ($, { signal }) => {
  const shown = shownIn($.model, $.queries.live)
  if (shown === undefined || shown.streaming) return $.model
  if ($.model.teacher === "here") return $.combine(begin(steerWords[signal], ""))
  const sessionId = shown.on.source?.sessionId
  if (sessionId === undefined) return $.model
  return $.evolve({ panel: null, notice: null }).run(steer(sessionId, signal))
})

const shared = sessionUpdates(
  shownIn,
  SessionDefinition.update(($) => $.evolve({}))
)

export const update = SessionDefinition.update({
  ...shared,
  Heard: heard,
  HeardAgents: heardAgents,
  Ticked: ($, { now }) => $.combine(($$) => $$.evolve({ now }), openedReview),
  Resized: ($, { wide }) => $.evolve({ wide }),
  MovedFocus: ($, { onControl }) => $.evolve({ onControl }),
  // Words that are still coming in have no pace to keep.
  PressedPlay: ($) => (shownIn($.model, $.queries.live)?.streaming === true ? $.model : shared.PressedPlay($)),
  WentTo: ($, { index }) => {
    const shown = shownIn($.model, $.queries.live)
    return shown === undefined ? $.model : $.evolve(goTo($.model, shown.live, index, shown.count))
  },
  Stepped: ($, { by }) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined) return $.model
    // There's nothing later than the latest, so forward there lets the rest of its words out.
    return by === 1 && shown.index === shown.count - 1
      ? $.evolve({ revealed: Math.max($.model.revealed, shown.on.words), paused: false })
      : $.evolve(goTo($.model, shown.live, shown.index + by, shown.count))
  },
  Returned: ($) => $.evolve({ viewing: null, hosted: { ...$.model.hosted, viewing: null }, panel: null }),
  PressedSend: send,
  AnswerArrived: ($, message) => {
    const { next, sessionId, text } = message
    if (next === null) return $.evolve(arrived($.model, message)).run(...removeReplaced($.model, message))
    const { replaces } = $.model.draft
    const going = $.combine(begin(next, text))
    return replaces === null ? going : going.run(removeNode(sessionId, replaces))
  },
  // Our own tutor still hears an answer its stage had no place for.
  AnswerFailed: ($, { eventId, next, status }) =>
    next !== null && (status === 403 || status === 404 || status === 409)
      ? $.combine(begin(next, $.model.draft.text.trim()))
      : $.evolve(notSent(eventId, whyNotSent(status, SIGN_IN))),
  ChangedReading: ($, { value }) => {
    const shown = shownIn($.model, $.queries.live)
    const change = shown?.streaming === true ? undefined : changedReading($.model, shown?.on, value)
    return change === undefined ? $.model : $.combine(($$) => $$.evolve(change), send)
  },
  PickedAction: picked,
  Steered: steered,
  ToggledBoard: ($, { open }) => $.evolve({ exploring: open }),
  ToggledInspector: ($, { open }) => $.evolve({ inspector: open }),
  PickedInspectorTab: ($, { tab }) => $.evolve({ inspectorTab: tab }),
  MovedPart: ($, { words }) => $.evolve(redraft($.model, { moves: [...$.model.draft.moves, words].slice(-8) })),
  PickedTeacher: pickedTeacher,
  StartedLesson: startedLesson,
  TurnTold: turnTold,
  TurnLost: turnLost,
  StoppedTurn: stoppedTurn,
  SentAgain: sentAgain,
  ClosedSpend: closedSpend
})
