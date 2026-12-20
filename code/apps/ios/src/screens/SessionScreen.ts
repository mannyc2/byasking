/**
 * One course while its session goes on, presented over the tabs. While the
 * tutor has something on the stage, that's the screen: the learner answers
 * on it, steers the tutor and looks back through it, with the answer bar
 * kept above the keyboard. Otherwise it's how far they've got, and the hosted
 * tutor to ask when nobody else teaches the course. The live socket keeps it
 * current, and closes while the app is behind another.
 */
import type { Native } from "@effect/ui-native"
import { KeyboardAvoidingView, SafeArea } from "@effect/ui-native/kit"
import { Stack } from "@tutor/design-system/native"
import { color, kitHelper } from "@tutor/design-system/native/theme"
import { motion, space } from "@tutor/design-system/tokens"
import { DateTime, Duration, Effect, Layer, Schedule, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Subscription } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { PlayHaptic } from "../services/haptics.ts"
import { hostedTurn } from "../services/hostedTutor.ts"
import { type LiveCourse, SessionLive } from "../services/live.ts"
import { RemoveOwnNode, SendAnswer, SendSteer, SessionFeed } from "../services/stage.ts"
import { Failure, Loading } from "./parts.ts"
import { turnMessageOf } from "./session/answer.ts"
import { freshModel, SessionDefinition, SessionMessage, type SessionModel } from "./session/model.ts"
import { Ended, Overview } from "./session/overview.ts"
import { hasEnded, showing } from "./session/showing.ts"
import { update } from "./session/update.ts"
import { LessonView, TopBar } from "./session/view.ts"

type H = Native.H<SessionMessage>

/** The text clock: a word at a time, at the pace people read. */
const words = Stream.fromEffectSchedule(
  Effect.succeed(SessionMessage.SaidWord()),
  Schedule.spaced(Duration.millis(60_000 / motion.readingWpm))
)

/** After this long without a word from the tutor, the screen says it's taking a while. */
const tookLong = Stream.fromEffect(Effect.as(Effect.sleep("20 seconds"), SessionMessage.TookLong()))

const eachMinute = Stream.fromEffectSchedule(DateTime.nowInCurrentZone, Schedule.spaced("1 minute")).pipe(
  Stream.map((now) => SessionMessage.Ticked({ now }))
)

/** A scroll under the safe area that shrinks above the keyboard, so the answer bar stays in sight. */
const Frame = <R>(h: H, content: Native.NoTextInput<SessionMessage, R>) =>
  KeyboardAvoidingView(h, {
    props: { behavior: "padding" },
    view: (avoiding) =>
      avoiding.root(h.view.style({ flex: 1, backgroundColor: color.ground })).children(
        h.scroll
          .style({ flex: 1 })
          .props({ keyboardShouldPersistTaps: "handled", keyboardDismissMode: "interactive" })
          .children(
            SafeArea(kitHelper(h)).children(
              Stack(h, { gap: 4 })
                .style({ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[8] })
                .children(content)
            )
          )
      )
  })

const content = (h: H, model: SessionModel, live: AsyncResult.AsyncResult<LiveCourse, unknown>) =>
  AsyncResult.match(live, {
    onInitial: () => Stack(h, { gap: 4 }).children(TopBar(h, true), Loading(h, "Loading your session.")),
    onFailure: ({ cause }) =>
      Stack(h, { gap: 4 }).children(
        TopBar(h, false),
        Failure(h, {
          cause,
          what: "this session",
          away: { label: "Your courses", href: IosRoute.Courses.href({ search: {} }) }
        })
      ),
    onSuccess: ({ value }) => {
      if (hasEnded(model, value)) return Ended(h, model, value)
      const shown = showing(model, value)
      return shown === undefined ? Overview(h, model, value) : LessonView(h, model, shown)
    }
  })

export const SessionScreen = SessionDefinition.make({
  init: () => freshModel,
  update,
  subscriptions: ({ model, props, queries: { live } }) => {
    const shown = AsyncResult.isSuccess(live) ? showing(model, live.value) : undefined
    const { turn } = model
    const thinking = turn !== null && turn.state === "thinking"
    const sessionId = AsyncResult.isSuccess(live) ? live.value.stage.sessionId : null
    return [
      Subscription.make("now", eachMinute),
      shown?.standing === "Playing" && shown.revealed !== undefined && Subscription.make("words", words),
      (shown?.standing === "AwaitingTutor" || thinking) && !model.slow && Subscription.make("slow", tookLong),
      thinking &&
        Subscription.make(
          `turn-${turn.id}`,
          hostedTurn({
            courseId: props.courseId,
            ...(sessionId === null ? {} : { sessionId }),
            message: turn.asked
          }).pipe(Stream.map(turnMessageOf(turn.id)))
        )
    ]
  },
  view: (h, model) => Frame(h, content(h, model, h.queries.live))
}).pipe(
  Component.provide(
    Layer.mergeAll(SessionLive.layer, SendAnswer.layer, SendSteer.layer, RemoveOwnNode.layer, PlayHaptic.layer).pipe(
      Layer.provideMerge(SessionFeed.layer)
    )
  )
)
