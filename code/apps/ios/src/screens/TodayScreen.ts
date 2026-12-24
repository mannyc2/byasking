/**
 * Today: what's due, each with its own way to review it, the agents teaching
 * now, and the learner's courses. A pull reads it all again; a review coming
 * due while the screen is open does too.
 */
import { Native } from "@effect/ui-native"
import { Share } from "@effect/ui-native/kit"
import { statusOf } from "@tutor/client/failures"
import { ReadsLive } from "@tutor/client/reads"
import { AskForAgents, FadeCopied, ReadTodayAgain, TodayLogic, TodayMessage, todayShows } from "@tutor/client/today"
import { Stack } from "@tutor/design-system/native"
import { connectText } from "@tutor/ui/logic"
import { ConnectAgent, TodayScreen as TodayView } from "@tutor/ui/native"
import { Layer, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { courseLinks } from "@tutor/client/routes"
import { felt, PlayHaptic } from "../services/haptics.ts"
import { Failure, Loading, Screen } from "./parts.ts"

const ScreenMessage = UiSchema.TaggedEnum({ PulledToRefresh: {} })

/** A failure the screen can't show past: nothing came before it. A 401 opens sign-in instead. */
const isBroken = (read: AsyncResult.AsyncResult<unknown, unknown>) =>
  AsyncResult.isFailure(read) && Option.isNone(read.previousSuccess) && statusOf(read.cause) !== 401

export const TodayScreen = Native.component(TodayLogic, {
  message: ScreenMessage,
  model: Schema.Struct({ refreshing: Schema.Boolean })
})
  .make({
    init: () => ({ refreshing: false }),
    update: {
      PulledToRefresh: ($) =>
        $.evolve({ refreshing: true }).run(ReadTodayAgain.make(), AskForAgents.make(), felt("select")),
      // iOS has no clipboard module of ours: the share sheet has Copy, and AirDrop to the computer.
      PressedCopy: ($) =>
        Option.match(AsyncResult.value($.queries.agents), {
          onNone: () => $.model,
          onSome: ({ address }) =>
            $.evolve({ copied: true }).run(
              Share.Share.make({ message: connectText({ way: $.model.way, address }) }).pipe(Command.asNoop),
              FadeCopied.make()
            )
        })
    },
    view: (h, model) => {
      const { courses, due } = h.queries
      const refresh = {
        refreshing: model.refreshing && (courses.waiting || due.waiting),
        onRefresh: ScreenMessage.PulledToRefresh()
      }
      const frame = Screen(h, { header: "Today", refresh })
      const shows = todayShows(courseLinks, model, h.props.now, h.queries, { isBroken, later: false })
      if (shows._tag === "Loading") return frame(Loading(h, "Loading your courses."))
      if (shows._tag === "Failed") {
        const { cause, retrying, what } = shows
        return frame(Failure(h, { cause, what, retrying, onRetry: TodayMessage.PressedRetry() }))
      }
      return frame(
        Stack(h, { gap: 6 }).children(
          TodayView(h, shows.screen),
          shows.connect !== undefined && ConnectAgent(h, shows.connect)
        )
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(ReadsLive, PlayHaptic.layer)))
