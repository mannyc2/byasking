/** What each thing that happens on the session screen changes. */
import type { CourseView } from "@tutor/core/views"
import type { CourseId } from "@tutor/domain"
import { NodeId } from "@tutor/domain/beat"
import { type PassageState, pressUnit } from "@tutor/ui/corpus/logic"
import { Equal } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { goBack } from "../../navigation.ts"
import type { LiveCourse } from "../../services/live.ts"
import { RemoveOwnNode, SendSteer } from "../../services/stage.ts"
import { arrived, send, turnHeard, whyNotSent } from "./answer.ts"
import {
  type Draft,
  emptyDraft,
  freshModel,
  Panel,
  ranOf,
  SessionDefinition,
  SessionMessage as Message,
  type SessionModel
} from "./model.ts"
import { shownIn } from "./showing.ts"

const callFailed = {
  steer: "The tutor didn't get that. Try again.",
  remove: "That's still on the map. Try again."
}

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

const goTo = (live: LiveCourse, index: number): Partial<SessionModel> => {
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
  const kept = {
    levels,
    before: model.before ?? levels,
    reached: model.reached || connected,
    open: model.open || stage.sessionId !== null,
    ran: ranOf(model.ran, stage),
    news: news ?? model.news
  }
  // A turn still coming in stays. One that's over gives way to the beat it made.
  const turn = model.turn?.state === "thinking" ? model.turn : null
  if (latest === undefined) {
    const { now } = model
    return $.set({ ...freshModel, ...kept, now, turn: model.turn, draft: model.draft })
  }
  if (latest.beatId === model.beatId) return $.evolve(kept)
  // A beat that's answered already has been heard, so a screen opened again doesn't say it from the start.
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
    held: false,
    slow: false,
    reading: null,
    panel: null,
    outline: false,
    turn
  })
})

const remove = (courseId: CourseId, nodeId: NodeId) =>
  RemoveOwnNode.make({ courseId, nodeId }).pipe(
    Command.match({
      onSuccess: () => Message.CallArrived(),
      onFailure: () => Message.CallFailed({ doing: "remove" })
    })
  )

export const update = SessionDefinition.update({
  Heard: heard,
  SaidWord: ($) => $.evolve({ revealed: $.model.revealed + 1 }),
  TookLong: ($) => $.evolve({ slow: true }),
  Ticked: ($, { now }) => $.evolve({ now }),
  PressedPlay: ($) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined || shown.standing === "Replaying") return $.model
    return shown.revealed === undefined
      ? $.evolve({ revealed: 0, paused: false })
      : $.evolve({ paused: !$.model.paused })
  },
  WentTo: ($, { index }) => {
    const { live } = $.queries
    return AsyncResult.isSuccess(live) ? $.evolve(goTo(live.value, index)) : $.model
  },
  Stepped: ($, { by }) => {
    const shown = shownIn($.model, $.queries.live)
    if (shown === undefined) return $.model
    // There's nothing later than the latest, so forward there lets the rest of its words out.
    return by === 1 && shown.index === shown.count - 1
      ? $.evolve({ revealed: Math.max($.model.revealed, shown.on.words), paused: false })
      : $.evolve(goTo(shown.live, shown.index + by))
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
  AnswerArrived: ($, message) => {
    const replaces = $.model.draft.replaces
    const next = arrived($, message)
    return replaces === null || message.beatId !== $.model.beatId ? next : next.run(remove($.props.courseId, replaces))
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
  ToggledOutline: ($, { open }) => $.evolve({ outline: open }),
  TurnHeard: turnHeard,
  Closed: ($) => $.run(goBack())
})
