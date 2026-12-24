import { OpenTui } from "@effect/ui-opentui"
import { isBroken } from "@tutor/client/failures"
import { courseLinks } from "@tutor/client/routes"
import { TodayLogic, TodayMessage, todayShows } from "@tutor/client/today"
import { Stack } from "@tutor/design-system/tui"
import { connectText } from "@tutor/ui/logic"
import { ConnectAgent, TodayScreen as TodayView } from "@tutor/ui/tui"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { copyText } from "../clipboard.ts"
import { Failure, Loading, Screen } from "./parts.ts"

/** What's due, each with its own way to review it, and the learner's courses. Enter reviews the oldest. */
export const TodayScreen = OpenTui.component(TodayLogic).make({
  update: {
    PressedCopy: ($) =>
      Option.match(AsyncResult.value($.queries.agents), {
        onNone: () => $.model,
        onSome: ({ address }) => {
          const { way } = $.model
          return $.run(copyText(connectText({ way, address }), TodayMessage.Copied({ way })))
        }
      })
  },
  view: (h, model) => {
    const shows = todayShows(courseLinks, model, h.props.now, h.queries, { isBroken, later: false })
    if (shows._tag === "Loading") return Screen(h, "Today", Loading(h, "Loading your courses."))
    if (shows._tag === "Failed") {
      const { cause, retrying, what } = shows
      return Screen(h, "Today", Failure(h, { cause, what, retrying, onRetry: TodayMessage.PressedRetry() }))
    }
    return Stack(h).children(TodayView(h, shows.screen), shows.connect !== undefined && ConnectAgent(h, shows.connect))
  }
})
