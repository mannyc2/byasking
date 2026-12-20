import type { DueReviews } from "@tutor/core/views"
import type { CourseList } from "@tutor/core/capabilities/courses"
import { daysAway } from "@tutor/design-system/options"
import { CourseId } from "@tutor/domain"
import {
  type ConnectAgentOptions,
  connectText,
  ConnectWay,
  type TodayReviews,
  type TodayScreenOptions
} from "@tutor/ui/logic"
import { ConnectAgent, TodayScreen } from "@tutor/ui/web"
import { DateTime, Effect, Layer, Schedule, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Account, type Agents } from "../services/Account.ts"
import { GetAgents } from "../services/GetAgents.ts"
import { GetDueReviews, ListCourses, MOST_DUE, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Page } from "./parts.ts"

const TodayMessage = UiSchema.TaggedEnum({
  Ticked: { now: Schema.DateTimeZoned },
  PressedStart: {},
  PressedConnect: {},
  PickedWay: { way: ConnectWay },
  PressedCopy: {},
  Copied: {},
  FailedCopy: {},
  CopyFaded: {},
  ClosedConnect: {}
})

const TodayModel = Schema.Struct({
  /** The learner's time, in this browser's zone. `null` until the first tick, right after the page opens. */
  now: Schema.NullOr(Schema.DateTimeZoned),
  connecting: Schema.Boolean,
  way: ConnectWay,
  copied: Schema.Boolean
})
type TodayModel = typeof TodayModel.Type

const eachMinute = Stream.fromEffectSchedule(DateTime.nowInCurrentZone, Schedule.spaced("1 minute")).pipe(
  Stream.map((now) => TodayMessage.Ticked({ now }))
)

const Copy = Command.make("Copy", { args: { text: Schema.String } }, ({ text }) =>
  Effect.tryPromise(() => globalThis.navigator.clipboard.writeText(text)).pipe(
    Effect.match({ onSuccess: () => TodayMessage.Copied(), onFailure: () => TodayMessage.FailedCopy() })
  )
)

const Fade = Command.make("FadeCopied", {}, () => Effect.as(Effect.sleep("2 seconds"), TodayMessage.CopyFaded()))

const sessionOf = (courseId: CourseId) => AppRoute.Session({ params: { courseId } })

/** The course the main button opens: the one with the oldest review due, or the last one taught. */
const startsOn = ({ courses }: CourseList, { dueNow }: DueReviews): CourseId | undefined =>
  dueNow[0]?.courseId ?? courses[0]?.courseId

/** One answer holds up to 100 due reviews, and the courses count them all. */
const reviewsOf = ({ courses }: CourseList, { dueNow, nextDueAt }: DueReviews, now: DateTime.Zoned): TodayReviews => {
  const titles = new Map(courses.map(({ courseId, title }) => [courseId, title]))
  const overdue = dueNow.filter(({ dueAt }) => daysAway({ at: dueAt, now }) < 0).length
  return {
    due: dueNow.length < MOST_DUE ? dueNow.length : courses.reduce((sum, { due }) => sum + due, 0),
    // With all 100 overdue there may be more, so it gives no number.
    overdue: overdue < MOST_DUE ? overdue : 0,
    oldest: dueNow.map(({ courseId, dueAt, level, name, skillId }) => ({
      key: `${courseId}:${skillId}`,
      skill: name,
      course: titles.get(courseId) ?? "",
      level,
      at: dueAt
    })),
    next: nextDueAt
  }
}

/** How an agent gets in, and what to do once it has. Someone with no course yet goes back to the agent to make one. */
const connectOptions = (
  { copied, connecting, way }: TodayModel,
  { address, agents }: Agents,
  hasCourse: boolean
): ConnectAgentOptions<typeof TodayMessage.Type> => ({
  key: "connect",
  open: connecting,
  way,
  address,
  copied,
  agent: agents[0],
  next: hasCourse
    ? {
        words: "Open the session, then ask your agent to begin. The page follows along.",
        action: { label: "Open the session", emphasis: "primary", onPress: TodayMessage.PressedStart() }
      }
    : { words: "Tell it what you want to learn. The course shows here once it's made." },
  onPick: (picked) => TodayMessage.PickedWay({ way: picked }),
  onCopy: TodayMessage.PressedCopy(),
  onClose: TodayMessage.ClosedConnect()
})

const screenOptions = (
  now: DateTime.Zoned,
  list: CourseList,
  due: DueReviews,
  agents: Agents | undefined
): TodayScreenOptions<typeof TodayMessage.Type> => ({
  now,
  teaching: list.courses.flatMap(({ activeAgent, courseId, title }) =>
    activeAgent === null
      ? []
      : [{ agent: activeAgent, course: title, href: AppRoute.Session.href({ params: { courseId } }) }]
  ),
  reviews: reviewsOf(list, due, now),
  courses: list.courses.map(({ courseId, nextSkill, title }) => ({
    key: courseId,
    title,
    href: AppRoute.Course.href({ params: { courseId } }),
    nextSkill: nextSkill?.name ?? null
  })),
  agent: agents === undefined ? undefined : (agents.agents[0] ?? null),
  onStart: TodayMessage.PressedStart(),
  onConnect: TodayMessage.PressedConnect()
})

/** What's due, the one thing to press, and the learner's courses. */
export const Today = Html.component({
  name: "Today",
  model: TodayModel,
  message: TodayMessage,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    due: { query: GetDueReviews, args: () => ({}) },
    agents: { query: GetAgents, args: () => ({}) }
  }
})
  .make({
    init: () => ({ now: null, connecting: false, way: "claude_code", copied: false }),
    update: {
      Ticked: ($, { now }) => $.evolve({ now }),
      PressedStart: ($) => {
        const { agents, courses, due } = $.queries
        if (AsyncResult.isSuccess(agents) && agents.value.agents.length === 0) return $.evolve({ connecting: true })
        if (!AsyncResult.isSuccess(courses) || !AsyncResult.isSuccess(due)) return $.model
        const courseId = startsOn(courses.value, due.value)
        return courseId === undefined
          ? $.model
          : $.evolve({ connecting: false }).run(Router.push(AppRoute, sessionOf(courseId)).pipe(Command.asNoop))
      },
      PressedConnect: ($) => $.evolve({ connecting: true }),
      PickedWay: ($, { way }) => $.evolve({ way, copied: false }),
      PressedCopy: ($) => {
        const { agents } = $.queries
        return AsyncResult.isSuccess(agents)
          ? $.run(Copy.make({ text: connectText({ way: $.model.way, address: agents.value.address }) }))
          : $.model
      },
      Copied: ($) => $.evolve({ copied: true }).run(Fade.make()),
      // The text stays there to select by hand.
      FailedCopy: ($) => $.model,
      CopyFaded: ($) => $.evolve({ copied: false }),
      ClosedConnect: ($) => $.evolve({ connecting: false })
    },
    subscriptions: () => [Subscription.make("now", eachMinute)],
    head: () => [Head.title("Today")],
    view: (h, model) => {
      const { agents: asked, courses, due } = h.queries
      const loading = () => Page(h, "Today")(Loading(h, "Loading your courses."))
      return AsyncResult.match(AsyncResult.all({ courses, due }), {
        onInitial: loading,
        onFailure: ({ cause }) => Page(h, "Today")(Failure(h, cause, "/")),
        onSuccess: ({ value }) => {
          if (model.now === null) return loading()
          const agents = AsyncResult.isSuccess(asked) ? asked.value : undefined
          return h.div.children(
            TodayScreen(h, screenOptions(model.now, value.courses, value.due, agents)),
            agents !== undefined && ConnectAgent(h, connectOptions(model, agents, value.courses.courses.length > 0))
          )
        }
      })
    }
  })
  .pipe(Component.provide(Layer.mergeAll(ReadsLive, GetAgents.layer.pipe(Layer.provide(Account.layerHttp)))))
