import { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { TodayScreen as TodayView } from "@tutor/ui/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { screenOptions } from "@tutor/client/today"
import { courseLinks } from "../routes.ts"
import { ConnectDialog } from "./ConnectDialog.ts"
import { isBroken } from "@tutor/client/failures"
import { Failure, Loading, Screen } from "./parts.ts"
import { GetAgents, GetDueReviews, ListCourses } from "@tutor/client/reads"

const Message = UiSchema.TaggedEnum({
  MinutePassed: {},
  ShowedAll: {},
  PressedConnect: {},
  ClosedConnect: {},
  PressedRetry: {}
})

/** Reads everything again. The last answers stay up meanwhile. */
const ReadAgain = Command.make("ReadTodayAgain", {}, () =>
  Effect.as(Effect.all([ListCourses.invalidate(), GetDueReviews.invalidate(), GetAgents.invalidate()]), Component.noop)
)

/** What's due, each with its own way to review it, and the learner's courses. Enter reviews the oldest. */
export const TodayScreen = OpenTui.component({
  name: "TodayScreen",
  props: Schema.Struct({ now: Schema.DateTimeZoned, covered: Schema.Boolean }),
  model: Schema.Struct({
    /** Every review is listed, and not only the first few. */
    all: Schema.Boolean,
    connecting: Schema.Boolean
  }),
  message: Message,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    due: { query: GetDueReviews, args: () => ({}) },
    agents: { query: GetAgents, args: () => ({}) }
  }
}).make({
  init: () => ({ all: false, connecting: false }),
  onPropsChange: ({ now }, before) => (now === before.now ? undefined : Message.MinutePassed()),
  update: {
    // An agent may have begun to teach, or a review come due. A screen under another one waits for its turn.
    MinutePassed: ($) => ($.props.covered ? $.model : $.run(ReadAgain.make())),
    ShowedAll: ($) => $.evolve({ all: true }),
    PressedConnect: ($) => $.evolve({ connecting: true }),
    ClosedConnect: ($) => $.evolve({ connecting: false }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) => {
    const { agents, courses, due } = h.queries
    const broken = isBroken(courses) ? courses : isBroken(due) ? due : undefined
    if (broken !== undefined) {
      const { cause, waiting } = broken
      const retry = { onRetry: Message.PressedRetry(), retrying: waiting }
      return Screen(h, "Today", Failure(h, { ...retry, cause, what: "your courses" }))
    }
    const read = Option.all({ courses: AsyncResult.value(courses), due: AsyncResult.value(due) })
    if (Option.isNone(read)) return Screen(h, "Today", Loading(h, "Loading your courses."))
    return Stack(h).children(
      TodayView(
        h,
        screenOptions<typeof Message.Type>(
          courseLinks,
          { ...read.value, now: h.props.now, agents: Option.getOrUndefined(AsyncResult.value(agents)) },
          { all: model.all, onShowAll: Message.ShowedAll(), onConnect: Message.PressedConnect() }
        )
      ),
      ConnectDialog(h, {
        key: "connect",
        props: {
          open: model.connecting,
          next: "Tell it what you want to learn. The course shows here once it's made."
        },
        onEmit: { Closed: () => Message.ClosedConnect() }
      })
    )
  }
})
