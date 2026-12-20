import "@tutor/ui/session-stage.css"
import "@tutor/ui/corpus.css"
import { motion } from "@tutor/design-system/tokens"
import { shortcuts, Text } from "@tutor/design-system/web"
import type { Agent } from "@tutor/domain"
import { agentNames } from "@tutor/ui/logic"
import { LiveDot } from "@tutor/ui/web"
import { DateTime, Duration, Effect, Layer, Schedule, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, Subscription } from "effect/ui"
import { type Html, HtmlSubscription } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { HostedTurns, RunTurn } from "../session/agentStream.ts"
import { DrawBoard } from "../session/Board.ts"
import { RemoveOwnNode, SendAnswer, SendSteer } from "../session/commands.ts"
import { freshModel, SessionDefinition, SessionMessage } from "../session/definition.ts"
import { HostedView, TeacherTabs } from "../session/hostedView.ts"
import { SessionFeed } from "../session/SessionFeed.ts"
import { type LiveCourse, SessionLive } from "../session/SessionLive.ts"
import { showing } from "../session/showing.ts"
import { update } from "../session/update.ts"
import { keysFor, LessonView } from "../session/view.ts"
import { Failure, Loading, Page, SkillList } from "./parts.ts"

/** Where the session stands, in one line. */
const standing = (agent: Agent | null) =>
  agent === null
    ? "No session right now. Ask your agent to teach this course, and it shows here."
    : `${agentNames[agent]} is teaching this course.`

/** Whether the page hears of the session as it goes on. */
const dot = (connecting: boolean) => ({ words: connecting ? "Connecting" : "Live", connecting })

/** How far the learner has got, while there's nothing on the stage. */
const overview = (h: Html.H<SessionMessage>, { connected, course, stage }: LiveCourse, waiting: boolean) =>
  Page(h, course.title)(
    // With nobody teaching there is nothing live to show, but a socket on its way back still says so.
    (waiting || !connected || course.activeAgent !== null) && LiveDot(h, dot(waiting || !connected)),
    Text(h, { tone: "quiet" }).attr("role", "status").children(standing(course.activeAgent)),
    stage.sessionId !== null &&
      course.activeAgent !== null &&
      Text(h, { tone: "quiet" }).children("What it shows you comes up here. Until then, this is how far you've got."),
    SkillList(h, course.skills)
  )

/** The text clock: a word at a time, at the pace people read. */
const words = Stream.fromEffectSchedule(
  Effect.succeed(SessionMessage.SaidWord()),
  Schedule.spaced(Duration.millis(60_000 / motion.readingWpm))
)

/** After this long without a word from the tutor, the page says it's taking a while. */
const tookLong = Stream.fromEffect(Effect.as(Effect.sleep("20 seconds"), SessionMessage.TookLong()))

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
  init: () => freshModel,
  update,
  subscriptions: ({ model, queries: { live } }) => {
    const shown = AsyncResult.isSuccess(live) ? showing(model, live.value) : undefined
    const clock = Subscription.make("now", eachMinute)
    // A turn keeps the time it began, so the clock is on before the first one.
    if (shown === undefined) return model.teacher === "here" ? [clock] : []
    return [
      HtmlSubscription.onMediaQuery(WIDE, (wide) => SessionMessage.Resized({ wide })),
      clock,
      shown.standing === "Playing" && shown.revealed !== undefined && Subscription.make("words", words),
      shown.standing === "AwaitingTutor" && shown.wait === "waiting" && Subscription.make("slow", tookLong),
      shortcuts(keysFor(model, shown))
    ]
  },
  head: ({ queries }) => [
    Head.title(AsyncResult.isSuccess(queries.live) ? queries.live.value.course.title : "Session")
  ],
  view: (h, model) =>
    AsyncResult.match(h.queries.live, {
      onInitial: () => Page(h, "Session")(LiveDot(h, dot(true)), Loading(h, "Loading your session.")),
      onFailure: ({ cause }) =>
        Page(
          h,
          "Session"
        )(
          Failure(h, {
            cause,
            what: "this session",
            returnTo: AppRoute.Session.href({ params: { courseId: h.props.courseId } })
          })
        ),
      onSuccess: ({ value, waiting }) => {
        const shown = showing(model, value)
        const { board } = h.queries
        return TeacherTabs(
          h,
          model,
          model.teacher === "here"
            ? HostedView(h, model, value, shown, board)
            : shown === undefined
              ? overview(h, value, waiting)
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
    sessionLayer.pipe(Layer.provide([SessionFeed.layerHttp, HostedTurns.layerHttp, SecureRandom.layerWebCrypto]))
  )
)
