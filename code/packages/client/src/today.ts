/** What Today shows, from the courses, what's due and who is connected, and the dialog that lets an agent in. */
import type { AgentList } from "@tutor/core/capabilities/agents"
import type { CourseList } from "@tutor/core/capabilities/courses"
import type { DueReview, DueReviews } from "@tutor/core/views"
import { daysAway } from "@tutor/design-system/options"
import {
  type ConnectAgentOptions,
  ConnectWay,
  type TodayReview,
  type TodayReviews,
  type TodayScreenOptions
} from "@tutor/ui/logic"
import { type Cause, DateTime, Effect, Option, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Query, Subscription, UiSchema } from "effect/ui"
import { type CourseLinks, ownRoster } from "./courseCards.ts"
import { GetAgents, GetDueReviews, ListCourses, MOST_DUE } from "./reads.ts"

/** `later` lists the ones that come due later today too. One answer holds up to 100 due reviews, and the courses count them all. */
export const reviewsOf = (
  to: CourseLinks,
  { courses }: CourseList,
  { dueLaterToday, dueNow, nextDueAt }: DueReviews,
  now: DateTime.Zoned,
  later: boolean
): TodayReviews => {
  const titles = new Map(courses.map(({ courseId, title }) => [courseId, title]))
  const review = ({ courseId, dueAt, level, name, skillId }: DueReview): TodayReview => ({
    key: `${courseId}:${skillId}`,
    skill: name,
    course: titles.get(courseId) ?? "",
    level,
    at: dueAt
  })
  const overdue = dueNow.filter(({ dueAt }) => daysAway({ at: dueAt, now }) < 0).length
  // The two answers come apart, so the courses' count can be the older one and miss a review that is listed.
  const due = Math.max(
    dueNow.length,
    courses.reduce((sum, { due }) => sum + due, 0)
  )
  return {
    due,
    // With every listed review overdue, the ones that didn't fit may be too, so it gives no number.
    overdue: overdue === MOST_DUE && due > MOST_DUE ? 0 : overdue,
    oldest: dueNow.map((it) => ({ ...review(it), href: to.session(it.courseId, it.skillId) })),
    next: nextDueAt,
    ...(later ? { laterToday: dueLaterToday.map(review) } : {})
  }
}

interface TodayFacts {
  readonly now: DateTime.Zoned
  readonly courses: CourseList
  readonly due: DueReviews
  readonly agents: AgentList | undefined
}

/** What the screen shows. `agents` is left out while nobody knows who is connected. */
export const screenOptions = <const M>(
  to: CourseLinks,
  { agents, courses: list, due, now }: TodayFacts,
  {
    later = false,
    ...on
  }: Pick<TodayScreenOptions<M>, "all" | "onShowAll" | "onConnect"> & { readonly later?: boolean }
): TodayScreenOptions<M> => ({
  ...on,
  now,
  teaching: list.courses.flatMap(({ activeAgent, courseId, title }) =>
    activeAgent === null ? [] : [{ agent: activeAgent, course: title, href: to.session(courseId) }]
  ),
  reviews: reviewsOf(to, list, due, now, later),
  courses: ownRoster(to, list.courses),
  agent: agents === undefined ? undefined : (agents.agents[0] ?? null)
})

export const TodayMessage = UiSchema.TaggedEnum({
  Ticked: { now: Schema.DateTimeZoned },
  /** Lists the reviews the screen left out. */
  ShowedAll: {},
  PressedConnect: {},
  PressedRetry: {},
  WaitedForAgent: {},
  PickedWay: { way: ConnectWay },
  PressedCopy: {},
  /** It names the way that was copied, so a late one never marks another way's text as copied. */
  Copied: { way: ConnectWay },
  CopyFaded: {},
  ClosedConnect: {}
})
type TodayMessage = typeof TodayMessage.Type

const TodayModel = Schema.Struct({
  /** Every review is listed, and not only the first few. */
  all: Schema.Boolean,
  connecting: Schema.Boolean,
  way: ConnectWay,
  copied: Schema.Boolean
})
type TodayModel = typeof TodayModel.Type

/** `switch`, so a second copy starts its own two seconds instead of losing them to the first one's. */
export const FadeCopied = Command.make("FadeCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2 seconds"), TodayMessage.CopyFaded())
)

/** Reads what's due and the courses again. The last answers stay up meanwhile. */
export const ReadTodayAgain = Command.make("ReadAgain", {}, () =>
  Effect.as(Effect.all([ListCourses.invalidate(), GetDueReviews.invalidate()]), Component.noop)
)

/** Asks who is connected. Out of sight it doesn't: the cache asks by itself once the app is shown again. */
export const AskForAgents = Command.make("AskForAgents", {}, () =>
  Effect.gen(function* () {
    const shown = yield* Query.Visibility
    if (shown.get()) yield* GetAgents.invalidate()
    return Component.noop
  })
)

const everyTenSeconds = Stream.fromEffect(Effect.sleep("10 seconds")).pipe(
  Stream.forever,
  Stream.map(() => TodayMessage.WaitedForAgent())
)

/** Today without its view. The host answers `PressedCopy`, and sends `Copied` once the text is out. */
export const TodayLogic = Component.define({
  name: "TodayScreen",
  /** The learner's time, in their zone. `null` while the app is still opening. */
  props: Schema.Struct({ now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: TodayModel,
  message: TodayMessage,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    due: { query: GetDueReviews, args: () => ({}) },
    agents: { query: GetAgents, args: () => ({}) }
  }
}).logic({
  init: () => ({ all: false, connecting: false, way: "claude_code", copied: false }),
  onPropsChange: ({ now }) => (now === null ? undefined : TodayMessage.Ticked({ now })),
  update: {
    // The next review has come due, so the screen that said nothing was is out of date.
    Ticked: ($, { now }) => {
      const { due } = $.queries
      const next = AsyncResult.isSuccess(due) ? due.value.nextDueAt : null
      return next !== null && DateTime.isLessThanOrEqualTo(next, now) ? $.run(ReadTodayAgain.make()) : $.model
    },
    ShowedAll: ($) => $.evolve({ all: true }),
    PressedConnect: ($) => $.evolve({ connecting: true }).run(AskForAgents.make()),
    PressedRetry: ($) => $.run(ReadTodayAgain.make(), AskForAgents.make()),
    // A slow answer is still on its way, and asking again would start it over.
    WaitedForAgent: ($) => ($.queries.agents.waiting ? $.model : $.run(AskForAgents.make())),
    PickedWay: ($, { way }) => $.evolve({ way, copied: false }),
    PressedCopy: ($) => $.model,
    Copied: ($, { way }) => (way === $.model.way ? $.evolve({ copied: true }).run(FadeCopied.make()) : $.model),
    CopyFaded: ($) => $.evolve({ copied: false }),
    ClosedConnect: ($) => $.evolve({ connecting: false })
  },
  // Only an answer of nobody is worth asking about again. One agent is enough, and a failure waits for the learner.
  subscriptions: ({ model, queries: { agents } }) => [
    model.connecting &&
      AsyncResult.isSuccess(agents) &&
      agents.value.agents.length === 0 &&
      Subscription.make("agents", everyTenSeconds)
  ]
})

type Reads = {
  readonly courses: AsyncResult.AsyncResult<CourseList, unknown>
  readonly due: AsyncResult.AsyncResult<DueReviews, unknown>
  readonly agents: AsyncResult.AsyncResult<AgentList, unknown>
}

/** What Today has to show: what failed, nothing yet, or the screen with its dialog. */
export type TodayShows =
  | { readonly _tag: "Loading" }
  | { readonly _tag: "Failed"; readonly cause: Cause.Cause<unknown>; readonly what: string; readonly retrying: boolean }
  | {
      readonly _tag: "Ready"
      readonly screen: TodayScreenOptions<TodayMessage>
      readonly connect: ConnectAgentOptions<TodayMessage> | undefined
    }

/** `isBroken` is a failure the host can't show past, and `later` whether it lists what comes due later today. */
export const todayShows = (
  to: CourseLinks,
  model: TodayModel,
  now: DateTime.Zoned | null,
  { agents: asked, courses, due }: Reads,
  {
    isBroken,
    later
  }: {
    readonly isBroken: (read: AsyncResult.AsyncResult<unknown, unknown>) => boolean
    readonly later: boolean
  }
): TodayShows => {
  const failed = (read: AsyncResult.AsyncResult<unknown, unknown>, what: string): TodayShows | undefined =>
    AsyncResult.isFailure(read) ? { _tag: "Failed", cause: read.cause, what, retrying: read.waiting } : undefined
  const broken = [courses, due].find(isBroken)
  if (broken !== undefined) return failed(broken, "your courses") ?? { _tag: "Loading" }
  const read = Option.all({ courses: AsyncResult.value(courses), due: AsyncResult.value(due) })
  const agents = Option.getOrUndefined(AsyncResult.value(asked))
  const hasCourse = Option.exists(read, (it) => it.courses.courses.length > 0)
  // With no course yet, what to say rests on whether an agent is connected.
  const unknown = agents === undefined && Option.isSome(read) && !hasCourse ? failed(asked, "your agents") : undefined
  if (unknown !== undefined) return unknown
  if (now === null || Option.isNone(read) || (agents === undefined && !hasCourse)) return { _tag: "Loading" }
  const on = { later, all: model.all, onShowAll: TodayMessage.ShowedAll(), onConnect: TodayMessage.PressedConnect() }
  return {
    _tag: "Ready",
    screen: screenOptions<TodayMessage>(to, { ...read.value, now, agents }, on),
    // How the first agent gets in, and what to do once it has: go back to it and make a course.
    connect: agents && {
      key: "connect",
      open: model.connecting,
      way: model.way,
      address: agents.address,
      copied: model.copied,
      agent: agents.agents[0],
      next: { words: "Tell it what you want to learn. The course shows here once it's made." },
      onPick: (way) => TodayMessage.PickedWay({ way }),
      onCopy: TodayMessage.PressedCopy(),
      onClose: TodayMessage.ClosedConnect()
    }
  }
}
