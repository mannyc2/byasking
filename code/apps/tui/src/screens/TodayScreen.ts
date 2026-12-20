import { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { TodayScreen as TodayView } from "@tutor/ui/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { GetAgents, GetDueReviews, ListCourses } from "../queries.ts"
import { TuiRoute } from "../routes.ts"
import { screenOptions, startsOn } from "../views/today.ts"
import { ConnectDialog } from "./ConnectDialog.ts"
import { Failure, isBroken, Loading, Screen } from "./parts.ts"

const Message = UiSchema.TaggedEnum({
  MinutePassed: {},
  PressedStart: {},
  PressedConnect: {},
  ClosedConnect: {},
  PressedRetry: {}
})

/** Reads everything again. The last answers stay up meanwhile. */
const ReadAgain = Command.make("ReadTodayAgain", {}, () =>
  Effect.as(Effect.all([ListCourses.invalidate(), GetDueReviews.invalidate(), GetAgents.invalidate()]), Component.noop)
)

/** What's due, the one thing to press, and the learner's courses. Enter starts. */
export const TodayScreen = OpenTui.component({
  name: "TodayScreen",
  props: Schema.Struct({ now: Schema.DateTimeZoned, covered: Schema.Boolean }),
  model: Schema.Struct({ connecting: Schema.Boolean }),
  message: Message,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    due: { query: GetDueReviews, args: () => ({}) },
    agents: { query: GetAgents, args: () => ({}) }
  }
}).make({
  init: () => ({ connecting: false }),
  onPropsChange: ({ now }, before) => (now === before.now ? undefined : Message.MinutePassed()),
  update: {
    // An agent may have begun to teach, or a review come due. A screen under another one waits for its turn.
    MinutePassed: ($) => ($.props.covered ? $.model : $.run(ReadAgain.make())),
    PressedStart: ($) => {
      const { courses, due } = $.queries
      const courseId = Option.all([AsyncResult.value(courses), AsyncResult.value(due)]).pipe(
        Option.flatMapNullishOr(([list, reviews]) => startsOn(list, reviews))
      )
      return Option.isNone(courseId)
        ? $.model
        : $.run(Router.push(TuiRoute, TuiRoute.Session({ params: { courseId: courseId.value } })).pipe(Command.asNoop))
    },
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
          { ...read.value, now: h.props.now, agents: Option.getOrUndefined(AsyncResult.value(agents)) },
          { onStart: Message.PressedStart(), onConnect: Message.PressedConnect() }
        )
      ),
      ConnectDialog(h, {
        key: "connect",
        props: {
          open: model.connecting,
          next:
            read.value.courses.courses.length === 0
              ? "Tell it what you want to learn. The course shows here once it's made."
              : "Open the session, then ask your agent to begin. This screen follows along."
        },
        onEmit: { Closed: () => Message.ClosedConnect() }
      })
    )
  }
})
