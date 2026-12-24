import { isBroken } from "@tutor/client/failures"
import { TodayLogic, TodayMessage, todayShows } from "@tutor/client/today"
import { Stack } from "@tutor/design-system/web"
import { connectText, ConnectWay } from "@tutor/ui/logic"
import { ConnectAgent, TodayScreen } from "@tutor/ui/web"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head } from "effect/ui"
import { Html } from "effect/ui/html"
import { courseLinks } from "@tutor/client/routes"
import { AppRoute } from "../routes.ts"
import { copyText } from "../services/clipboard.ts"
import { ReadsLive } from "../services/live.ts"
import { Failure, Loading, Screen } from "./parts.ts"

/** A browser that blocks the clipboard leaves the text there to select by hand. */
const Copy = Command.make(
  "Copy",
  { args: { way: ConnectWay, address: Schema.String }, mode: "switch" },
  ({ address, way }) =>
    copyText(connectText({ way, address })).pipe(
      Effect.match({ onSuccess: () => TodayMessage.Copied({ way }), onFailure: () => Component.noop })
    )
)

/** What's due, each with its own way to review it, and the learner's courses. */
export const Today = Html.component(TodayLogic)
  .make({
    update: {
      PressedCopy: ($) =>
        Option.match(AsyncResult.value($.queries.agents), {
          onNone: () => $.model,
          onSome: ({ address }) => $.run(Copy.make({ way: $.model.way, address }))
        })
    },
    head: () => [Head.title("Today")],
    view: (h, model) => {
      const shows = todayShows(courseLinks, model, h.props.now, h.queries, { isBroken, later: true })
      if (shows._tag === "Loading") return Screen(h, "Today")(Loading(h, "Loading your courses."))
      if (shows._tag === "Failed") {
        const { cause, retrying, what } = shows
        const retry = { returnTo: AppRoute.Today.href(), onRetry: TodayMessage.PressedRetry() }
        return Screen(h, "Today")(Failure(h, { ...retry, cause, what, retrying }))
      }
      return Stack(h, { gap: 6 }).children(
        TodayScreen(h, shows.screen),
        shows.connect !== undefined && ConnectAgent(h, shows.connect)
      )
    }
  })
  .pipe(Component.provide(ReadsLive))
