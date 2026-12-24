/** What each thing that happens on the session screen changes. */
import {
  arrived,
  changedReading,
  freshBeat,
  heardCourse,
  notSent,
  pickedAction,
  removeReplaced,
  sessionUpdates,
  steer,
  wentTo,
  whyNotSent
} from "@tutor/client/session"
import { AsyncResult } from "effect/reactivity"
import { goBack } from "../../navigation.ts"
import { felt } from "../../services/haptics.ts"
import { HELD, openedReview, send, turnHeard } from "./answer.ts"
import { Panel } from "@tutor/client/sessionModel"
import { freshModel, ranOf, SessionDefinition } from "./model.ts"
import { shownIn } from "./showing.ts"

const heard = SessionDefinition.update("Heard", ($) => {
  const { live } = $.queries
  const { model } = $
  if (!AsyncResult.isSuccess(live)) return model
  const { stage } = live.value
  const latest = stage.beats.at(-1)?.beatId
  const isNew = latest !== undefined && latest !== model.beatId
  const course = heardCourse(model, live.value, isNew)
  const kept = {
    ...course,
    before: model.before ?? course.levels,
    open: model.open || stage.sessionId !== null,
    ran: ranOf(model.ran, stage)
  }
  if (latest === undefined) {
    const { draft, now, opening, turn } = model
    return $.set({ ...freshModel, ...kept, now, opening, turn, draft })
  }
  if (!isNew) return $.evolve(kept)
  // A turn still coming in stays. One that's over gives way to the beat it made.
  const turn = model.turn?.state === "thinking" ? model.turn : null
  return $.evolve({ ...kept, ...freshBeat(model, latest, live.value), held: false, turn })
})

const goTo = SessionDefinition.update(($, message) => {
  const shown = shownIn($.model, $.queries.live)
  if (shown === undefined) return $.model
  const by = message._tag === "Stepped" ? message.by : 0
  // There's nothing later than the latest, so forward there lets the rest of its words out.
  if (by === 1 && shown.index === shown.count - 1) {
    return $.evolve({ revealed: Math.max($.model.revealed, shown.on.words), paused: false })
  }
  const ids = shown.live.stage.beats.map(({ beatId }) => beatId)
  return $.evolve(wentTo(ids, message._tag === "WentTo" ? message.index : shown.index + by))
})

export const update = SessionDefinition.update({
  ...sessionUpdates(
    shownIn,
    SessionDefinition.update(($) => $.evolve({}))
  ),
  Heard: ($, message) => $.combine(($$) => heard($$, message), openedReview),
  Ticked: ($, { now }) => $.combine(($$) => $$.evolve({ now }), openedReview),
  WentTo: goTo,
  Stepped: goTo,
  PressedSend: send,
  // The answer is in, or waits for the network.
  AnswerArrived: ($, message) =>
    $.evolve({ ...arrived($.model, message), held: message.held, notice: message.held ? HELD : null }).run(
      felt(message.held ? "warning" : "success"),
      ...removeReplaced($.model, message)
    ),
  AnswerFailed: ($, { eventId, status }) => $.evolve(notSent(eventId, whyNotSent(status))),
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
    const sessionId = shownIn($.model, $.queries.live)?.on.source.sessionId
    return sessionId === undefined ? $.model : $.evolve({ panel: null, notice: null }).run(steer(sessionId, signal))
  },
  TurnHeard: turnHeard,
  Closed: ($) => $.run(goBack())
})
