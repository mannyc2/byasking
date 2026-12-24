import { SessionFeedLive } from "../session/SessionFeed.ts"
import "@tutor/ui/session-stage.css"
import "@tutor/ui/corpus.css"
import { GetAgents, GetPlan } from "@tutor/client/reads"
import { tookLong, wordClock } from "@tutor/client/sessionModel"
import { ApiClient } from "@tutor/core/client"
import { NavLink, Row, shortcuts, Span, Stack, Text } from "@tutor/design-system/web"
import type { Agent } from "@tutor/domain"
import { agentInside, agentNames } from "@tutor/ui/logic"
import { DateTime, Layer, Schedule, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, Subscription } from "effect/ui"
import { type Html, HtmlSubscription } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { HostedTurns, RunTurn } from "../session/agentStream.ts"
import { DrawBoard } from "../session/Board.ts"
import { freshModel, SessionDefinition, SessionMessage, type SessionModel } from "../session/definition.ts"
import { HostedView } from "../session/hostedView.ts"
import { connectHref, Lobby, SessionFrame, type Standing, standingOf } from "../session/lobby.ts"
import { showing } from "../session/showing.ts"
import { update } from "../session/update.ts"
import { keysFor, LessonView } from "../session/view.ts"
import { Failure, Loading, Page } from "./parts.ts"
import { RemoveOwnNode, SendAnswer, SendSteer, type LiveCourse, SessionLive } from "@tutor/client/stage"

/** Where the session stands, and what to do about it when nobody teaches. */
const whoTeaches = (teaching: Agent | null, course: string, agents: Standing["agents"] = []) => {
  if (teaching !== null) return `${agentNames[teaching]} is teaching this course.`
  const [agent] = agents
  return agent === undefined
    ? "An agent you already use, such as Claude Code, can teach you for free. Connect it once, ask it to teach you this course, and the lesson shows here."
    : `Ask ${agentInside(agent)}: "Teach me the next step of ${course}." The lesson shows here.`
}

/** Whether the page follows the lesson yet. */
const Connection = (h: Html.H<SessionMessage>, connecting: boolean) =>
  Span(h, { role: "small", tone: "quiet" }).children(connecting ? "Connecting" : "Live")

/** Waiting for an agent of the learner's, or for the first thing it shows. */
const waitingRoom = (
  h: Html.H<SessionMessage>,
  model: SessionModel,
  live: LiveCourse,
  waiting: boolean,
  agents: Standing["agents"]
) => {
  const { connected, course, stage } = live
  return Lobby(
    h,
    model,
    live,
    Stack(h, { gap: 2 }).children(
      // With nobody teaching there is nothing live to show, but a socket on its way back still says so.
      (waiting || !connected || course.activeAgent !== null) && Connection(h, waiting || !connected),
      Text(h, { tone: "quiet" })
        .attr("role", "status")
        .children(whoTeaches(course.activeAgent, course.title, agents)),
      // Not known to have one, so the way to it is here.
      course.activeAgent === null &&
        (agents === undefined || agents.length === 0) &&
        Row(h).children(NavLink(h, { label: "Connect an agent", href: connectHref, emphasis: "primary" })),
      stage.sessionId !== null &&
        course.activeAgent !== null &&
        Text(h, { tone: "quiet" }).children("What it shows you comes up here. Until then, this is how far you've got.")
    )
  )
}

const eachMinute = Stream.fromEffectSchedule(DateTime.nowInCurrentZone, Schedule.spaced("1 minute")).pipe(
  Stream.map((now) => SessionMessage.Ticked({ now }))
)

/** Room for the stage, the captions and the list of keys under each other. */
const WIDE = "(min-width: 720px)"

/**
 * One course while its session goes on, taught by an agent the learner connected or by our own tutor right here. While
 * the tutor has something on the stage, that's the page: the learner answers on it and looks back through it.
 * Otherwise it's the course's skills, which move as the tutor records checks.
 */
export const SessionPageNoDeps = SessionDefinition.make({
  init: ({ props: { review } }) =>
    review === undefined ? freshModel : { ...freshModel, teacher: "here", opening: review },
  update,
  subscriptions: ({ model, queries: { live } }) => {
    const shown = AsyncResult.isSuccess(live) ? showing(model, live.value) : undefined
    const clock = Subscription.make("now", eachMinute)
    // A turn keeps the time it began, so the clock is on before the first one.
    if (shown === undefined) return model.teacher === "here" ? [clock] : []
    return [
      HtmlSubscription.onMediaQuery(WIDE, (wide) => SessionMessage.Resized({ wide })),
      clock,
      shown.standing === "Playing" && shown.revealed !== undefined && Subscription.make("words", wordClock),
      shown.standing === "AwaitingTutor" && shown.wait === "waiting" && Subscription.make("slow", tookLong),
      shortcuts(keysFor(model, shown))
    ]
  },
  head: ({ queries }) => [
    Head.title(AsyncResult.isSuccess(queries.live) ? queries.live.value.course.title : "Session")
  ],
  view: (h, model) =>
    AsyncResult.match(h.queries.live, {
      onInitial: () => Page(h, "Session")(Connection(h, true), Loading(h, "Loading your session.")),
      onFailure: ({ cause }) =>
        Page(
          h,
          "Session"
        )(
          Failure(h, {
            cause,
            what: "this session",
            returnTo: AppRoute.Session.href({
              params: { courseId: h.props.courseId }
            })
          })
        ),
      onSuccess: ({ value, waiting }) => {
        if (model.opening !== null) return Page(h, "Session")(Loading(h, "Starting your review."))
        const shown = showing(model, value)
        const { board } = h.queries
        const standing = standingOf(h.queries)
        // A lesson that's on doesn't wait to hear who is connected or who pays, and neither does one an agent has begun.
        if (!standing.known && shown === undefined && value.course.activeAgent === null) {
          return Page(h, "Session")(Loading(h, "Loading your session."))
        }
        return SessionFrame(
          h,
          model.teacher === "here"
            ? HostedView(h, model, value, shown, board, standing)
            : shown === undefined
              ? waitingRoom(h, model, value, waiting, standing.agents)
              : LessonView(h, model, shown, board)
        )
      }
    })
})

/** What the page runs on, over a feed, our own tutor's turns and a source of ids. */
export const sessionLayer = Layer.mergeAll(
  SessionLive.layer,
  SendAnswer.layer,
  SendSteer.layer,
  RemoveOwnNode.layer,
  DrawBoard.layer,
  RunTurn.layer
)

export const SessionPage = SessionPageNoDeps.pipe(
  Component.provide(
    sessionLayer.pipe(
      Layer.provide([SessionFeedLive, HostedTurns.layerHttp, SecureRandom.layerWebCrypto]),
      Layer.merge(Layer.provide(Layer.merge(GetAgents.layer, GetPlan.layer), ApiClient.layer))
    )
  )
)
