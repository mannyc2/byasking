/** What each thing that happens on the session page changes. */
import { Equal, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import type { CourseId } from "@tutor/domain"
import { NodeId, type SteerSignal } from "@tutor/domain/beat"
import type { CourseView } from "@tutor/core/views"
import { type PassageState, pressUnit } from "@tutor/ui/corpus/logic"
import { contentOf, isAnswer, messageOf, whyNotSent, whyNotText } from "./answer.ts"
import { partsOf } from "./beats.ts"
import { RemoveOwnNode, SendAnswer, SendSteer } from "./commands.ts"
import {
  type Draft,
  emptyDraft,
  freshModel,
  GUESS,
  Panel,
  SessionDefinition,
  SessionMessage as Message,
  type SessionModel
} from "./definition.ts"
import type { LiveCourse } from "./SessionLive.ts"
import { shownIn } from "./showing.ts"
import {
  aged,
  ALL_OUT,
  begin,
  closedSpend,
  pickedTeacher,
  sentAgain,
  startedLesson,
  stoppedTurn,
  turnLost,
  turnTold,
  untouched,
  withStage
} from "./turns.ts"

const callFailed = {
  steer: "The tutor didn't get that. Try again.",
  remove: "That's still on the map. Try again."
}

/** Our own tutor reads messages, so it's asked in words. */
const steerWords: Record<SteerSignal, string> = {
  harder: "That's too easy for me. Make it harder.",
  easier: "That's too hard for me. Make it easier.",
  just_tell_me: "Just tell me the answer."
}

/** The level that moved since the page last looked, if one did. */
const movedLevel = (levels: SessionModel["levels"], { skills }: CourseView): SessionModel["news"] => {
  for (const { level, name, skillId } of skills) {
    const from = levels[skillId]
    if (from !== undefined && from !== level) return { skill: name, from, to: level, settled: false }
  }
  return null
}

/** A change to what's being sent makes it another answer, so a try that failed no longer counts for it. */
const redraft = (model: SessionModel, draft: Partial<Draft>): Partial<SessionModel> => ({
  draft: { ...model.draft, ...draft },
  again: null,
  error: null
})

const goTo = (model: SessionModel, { stage }: LiveCourse, index: number, count: number): Partial<SessionModel> => {
  const at = Math.max(0, Math.min(index, count - 1))
  const viewing = at === count - 1 ? null : at
  return model.teacher === "here"
    ? { hosted: { ...model.hosted, viewing }, panel: null }
    : { viewing: viewing === null ? null : (stage.beats[viewing]?.beatId ?? null), panel: null }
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
  // An agent's beat waits on its own side of the page. Only one our tutor showed joins the lesson here.
  if (model.teacher === "here") return $.evolve({ ...kept, ...withStage(model, live.value) })
  if (latest === undefined) {
    const { hosted, inspector, inspectorTab, now, onControl, wide } = model
    return $.set({ ...freshModel, ...kept, hosted, inspector, inspectorTab, now, onControl, wide })
  }
  if (latest.beatId === model.beatId) return $.evolve(kept)
  // A beat that's answered already has been heard, so a page opened again doesn't say it from the start.
  const heardIt = stage.pendingAnswer?.beatId === latest.beatId
  return $.evolve({
    ...kept,
    ...untouched,
    news: news ?? aged(model.news),
    beatId: latest.beatId,
    // Someone looking back stays there. The beat starts once they return.
    viewing: model.beatId === null ? null : model.viewing,
    revealed: heardIt ? ALL_OUT : 0,
    // What they were writing is still theirs. What they pressed was on the last beat.
    draft: { ...emptyDraft, text: model.draft.text }
  })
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
    SendAnswer.make({ courseId: $.props.courseId, sessionId, beatId, content, again: model.again }).pipe(
      Command.match({
        onSuccess: () => Message.AnswerArrived({ beatId, text, next }),
        onFailure: ({ eventId, status }) => Message.AnswerFailed({ eventId, status, next })
      })
    )
  )
})

const pickedAction = SessionDefinition.update("PickedAction", ($, { action, part }) => {
  const { model } = $
  const shown = shownIn(model, $.queries.live)
  if (shown === undefined) return model
  const { on } = shown
  // The tutor's guess is about a part, and what's said of the guess goes with it.
  const about = part === GUESS ? (on.source?.guess?.under ?? part) : part
  const given = part === GUESS || partsOf(on.beat.scene).some(({ id, why }) => id === part && why !== undefined)
  // A part without a reason has one all the same, and our own tutor can be asked for it.
  if (action === "why" && (given || model.teacher === "watch")) return $.evolve({ panel: Panel.Why({ part }) })
  const own = on.ownNodes.find(({ nodeId }) => nodeId === part)
  const closed = { panel: null }
  if (own !== undefined) {
    return action === "remove"
      ? $.evolve(closed).run(remove($.props.courseId, own.nodeId))
      : $.evolve({ ...closed, ...redraft(model, { text: own.text, picked: own.under, replaces: own.nodeId }) })
  }
  // What the tutor put there only the tutor can take off, so this starts the words that ask for it.
  const asks =
    action === "remove" ? "Please take this off." : action === "why" ? "Why is this here?" : "That's not what I meant."
  const text = model.draft.text.trim() === "" ? asks : model.draft.text
  return $.evolve({ ...closed, ...redraft(model, { text, picked: about }) })
})

const steered = SessionDefinition.update("Steered", ($, { signal }) => {
  const shown = shownIn($.model, $.queries.live)
  if (shown === undefined || shown.streaming) return $.model
  if ($.model.teacher === "here") return $.combine(begin(steerWords[signal], ""))
  const sessionId = shown.on.source?.sessionId
  if (sessionId === undefined) return $.model
  return $.evolve({ panel: null, notice: null }).run(
    SendSteer.make({ courseId: $.props.courseId, sessionId, signal }).pipe(
      Command.match({
        onSuccess: () => Message.CallArrived(),
        onFailure: () => Message.CallFailed({ doing: "steer" })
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
    if (shown === undefined || shown.streaming || shown.standing === "Replaying") return $.model
    return shown.revealed === undefined
      ? $.evolve({ revealed: 0, paused: false })
      : $.evolve({ paused: !$.model.paused })
  },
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
  PressedPart: ($, { part }) => $.evolve(redraft($.model, { picked: part })),
  PressedUnit: ($, { ref }) => {
    const scene = shownIn($.model, $.queries.live)?.on.source?.scene
    if (scene?._tag !== "Passage") return $.model
    const next = pressUnit(passageState($.model.draft), ref, scene.units)
    const span =
      next._tag === "Selected" ? { startRef: NodeId.make(next.startRef), endRef: NodeId.make(next.endRef) } : null
    return $.evolve(redraft($.model, { span }))
  },
  PickedChoice: ($, { block, value }) => $.evolve(redraft($.model, { picked: block, choice: value })),
  PickedSure: ($, { sure }) => $.evolve(redraft($.model, { sure })),
  Typed: ($, { text }) => $.evolve(redraft($.model, { text })),
  ClearedPick: ($) => $.evolve(redraft($.model, { picked: null, choice: null, span: null, replaces: null })),
  PressedSend: send,
  AnswerArrived: ($, { beatId, next, text }) => {
    const { beatId: current, draft } = $.model
    const { replaces } = draft
    if (next !== null) {
      const going = $.combine(begin(next, text))
      return replaces === null ? going : going.run(remove($.props.courseId, replaces))
    }
    const arrived = { sending: false, again: null }
    // The tutor went on while it was on its way. Only what they wrote since is still to send.
    if (beatId !== current) {
      return $.evolve({ ...arrived, draft: draft.text.trim() === text ? { ...draft, text: "" } : draft })
    }
    const done = $.evolve({ ...arrived, draft: emptyDraft, answered: true, slow: false, panel: null })
    return replaces === null ? done : done.run(remove($.props.courseId, replaces))
  },
  // The words stay, so the learner can send them again. Our own tutor still hears an answer its stage had no place for.
  AnswerFailed: ($, { eventId, next, status }) =>
    next !== null && (status === 403 || status === 404 || status === 409)
      ? $.combine(begin(next, $.model.draft.text.trim()))
      : $.evolve({ sending: false, again: eventId, error: whyNotSent(status), reading: null }),
  ChangedReading: ($, message) => {
    const shown = shownIn($.model, $.queries.live)
    const guess = shown?.on.source?.guess
    if (guess === undefined || $.model.sending || shown?.streaming === true) return $.model
    const draft = { ...$.model.draft, picked: guess.under, choice: message.value }
    return $.combine(($$) => $$.evolve({ ...redraft($$.model, draft), reading: message.value }), send)
  },
  PickedAction: pickedAction,
  Steered: steered,
  CallArrived: ($) => $.evolve({ notice: null }),
  CallFailed: ($, { doing }) => $.evolve({ notice: callFailed[doing] }),
  // A panel that closes as another opens says so after it, and that mustn't close the new one.
  Toggled: ($, { open, panel }) =>
    open ? $.evolve({ panel }) : Equal.equals($.model.panel, panel) ? $.evolve({ panel: null }) : $.model,
  ToggledOutline: ($, { open }) => $.evolve({ outline: open }),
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

const remove = (courseId: CourseId, nodeId: NodeId) =>
  RemoveOwnNode.make({ courseId, nodeId }).pipe(
    Command.match({
      onSuccess: () => Message.CallArrived(),
      onFailure: () => Message.CallFailed({ doing: "remove" })
    })
  )
