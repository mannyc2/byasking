/**
 * Today: what's due, the one thing to press, the agents teaching now, and the
 * learner's courses. A pull reads it all again; a review coming due while the
 * screen is open does too. Start opens the session over the tabs.
 */
import { Native } from "@effect/ui-native"
import { Share } from "@effect/ui-native/kit"
import type { CourseId } from "@tutor/domain"
import { Stack } from "@tutor/design-system/native"
import { connectText, ConnectWay } from "@tutor/ui/logic"
import { ConnectAgent, TodayScreen as TodayView } from "@tutor/ui/native"
import { DateTime, Effect, Layer, Option, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Query, Subscription, UiSchema } from "effect/ui"
import { go } from "../navigation.ts"
import { IosRoute } from "../routes.ts"
import { PlayHaptic } from "../services/haptics.ts"
import { GetAgents, GetDueReviews, ListCourses, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Screen, statusOf } from "./parts.ts"
import { connectOptions } from "./today/connect.ts"
import { screenOptions, startsOn } from "./today/logic.ts"

export const TodayMessage = UiSchema.TaggedEnum({
  Ticked: { now: Schema.DateTimeZoned },
  PressedStart: {},
  PressedConnect: {},
  PressedRetry: {},
  PulledToRefresh: {},
  HeardOfAgents: {},
  WaitedForAgent: {},
  PickedWay: { way: ConnectWay },
  PressedCopy: {},
  CopyFaded: {},
  ClosedConnect: {}
})
export type TodayMessage = typeof TodayMessage.Type

/** Reads what's due and the courses again. The last answers stay up meanwhile. */
const ReadAgain = Command.make("ReadAgain", {}, () =>
  Effect.as(Effect.all([ListCourses.invalidate(), GetDueReviews.invalidate()]), Component.noop)
)

/** Asks who is connected. In the background it doesn't: the cache asks once the app is back. */
const AskForAgents = Command.make("AskForAgents", {}, () =>
  Effect.gen(function* () {
    const shown = yield* Query.Visibility
    if (shown.get()) yield* GetAgents.invalidate()
    return Component.noop
  })
)

const Fade = Command.make("FadeCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2 seconds"), TodayMessage.CopyFaded())
)

const everyTenSeconds = Stream.fromEffect(Effect.sleep("10 seconds")).pipe(
  Stream.forever,
  Stream.map(() => TodayMessage.WaitedForAgent())
)

const openSession = (courseId: CourseId) => go(IosRoute.Session({ params: { courseId } }))

/** A failure the screen can't show past: nothing came before it. A 401 opens sign-in instead. */
const isBroken = <A, E>(result: AsyncResult.AsyncResult<A, E>): result is AsyncResult.Failure<A, E> =>
  AsyncResult.isFailure(result) && Option.isNone(result.previousSuccess) && statusOf(result.cause) !== 401

const TodayDefinition = Native.component({
  name: "TodayScreen",
  props: Schema.Struct({ now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: Schema.Struct({
    starting: Schema.Boolean,
    connecting: Schema.Boolean,
    way: ConnectWay,
    copied: Schema.Boolean,
    refreshing: Schema.Boolean
  }),
  message: TodayMessage,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    due: { query: GetDueReviews, args: () => ({}) },
    agents: {
      query: GetAgents,
      args: () => ({}),
      onChange: ({ waiting }) => (waiting ? undefined : TodayMessage.HeardOfAgents())
    }
  }
})

/** To the session, by way of the connect sheet when no agent is connected. */
const start = TodayDefinition.update(($) => {
  const { agents, courses, due } = $.queries
  const known = AsyncResult.value(agents)
  if (Option.isNone(known)) {
    const waits = $.evolve({ starting: true })
    return AsyncResult.isFailure(agents) ? waits.run(AskForAgents.make()) : waits
  }
  if (known.value.agents.length === 0) {
    return $.evolve({ starting: false, connecting: true }).run(AskForAgents.make())
  }
  const courseId = Option.all([AsyncResult.value(courses), AsyncResult.value(due)]).pipe(
    Option.flatMapNullishOr(([list, reviews]) => startsOn(list, reviews))
  )
  const ready = $.evolve({ starting: false, connecting: false })
  return Option.isNone(courseId) ? ready : ready.run(openSession(courseId.value))
})

export const TodayScreen = TodayDefinition.make({
  init: () => ({ starting: false, connecting: false, way: "claude_code", copied: false, refreshing: false }),
  onPropsChange: ({ now }) => (now === null ? undefined : TodayMessage.Ticked({ now })),
  update: {
    // The next review has come due, so a screen that said nothing was is out of date.
    Ticked: ($, { now }) => {
      const { due } = $.queries
      const next = AsyncResult.isSuccess(due) ? due.value.nextDueAt : null
      return next !== null && DateTime.isLessThanOrEqualTo(next, now) ? $.run(ReadAgain.make()) : $.model
    },
    PressedStart: start,
    PressedConnect: ($) => $.evolve({ connecting: true }).run(AskForAgents.make()),
    PressedRetry: ($) => $.run(ReadAgain.make(), AskForAgents.make()),
    PulledToRefresh: ($) =>
      $.evolve({ refreshing: true }).run(
        ReadAgain.make(),
        AskForAgents.make(),
        PlayHaptic.make({ kind: "select" }).pipe(Command.asNoop)
      ),
    HeardOfAgents: ($, message) => {
      if (!$.model.starting) return $.model
      return Option.isSome(AsyncResult.value($.queries.agents)) ? start($, message) : $.evolve({ starting: false })
    },
    // A slow answer is still on its way, and asking again would start it over.
    WaitedForAgent: ($) => ($.queries.agents.waiting ? $.model : $.run(AskForAgents.make())),
    PickedWay: ($, { way }) => $.evolve({ way, copied: false }),
    // iOS has no clipboard module of ours: the share sheet has Copy, and AirDrop to the computer.
    PressedCopy: ($) =>
      Option.match(AsyncResult.value($.queries.agents), {
        onNone: () => $.model,
        onSome: ({ address }) =>
          $.evolve({ copied: true }).run(
            Share.Share.make({ message: connectText({ way: $.model.way, address }) }).pipe(Command.asNoop),
            Fade.make()
          )
      }),
    CopyFaded: ($) => $.evolve({ copied: false }),
    ClosedConnect: ($) => $.evolve({ connecting: false })
  },
  // Only an answer of nobody is worth asking about again.
  subscriptions: ({ model, queries: { agents } }) => [
    model.connecting &&
      AsyncResult.isSuccess(agents) &&
      agents.value.agents.length === 0 &&
      Subscription.make("agents", everyTenSeconds)
  ],
  view: (h, model) => {
    const { agents: asked, courses, due } = h.queries
    const refresh = {
      refreshing: model.refreshing && (courses.waiting || due.waiting),
      onRefresh: TodayMessage.PulledToRefresh()
    }
    const frame = Screen(h, { header: "Today", refresh })
    const broken = isBroken(courses) ? courses : isBroken(due) ? due : undefined
    if (broken !== undefined) {
      const { cause, waiting } = broken
      return frame(Failure(h, { cause, what: "your courses", retrying: waiting, onRetry: TodayMessage.PressedRetry() }))
    }
    const { now } = h.props
    const read = Option.all({ courses: AsyncResult.value(courses), due: AsyncResult.value(due) })
    const agents = Option.getOrUndefined(AsyncResult.value(asked))
    const unknown =
      agents === undefined && AsyncResult.isFailure(asked)
        ? Failure(h, {
            cause: asked.cause,
            what: "your agents",
            retrying: asked.waiting,
            onRetry: TodayMessage.PressedRetry()
          })
        : undefined
    const hasCourse = Option.exists(read, (it) => it.courses.courses.length > 0)
    if (unknown !== undefined && Option.isSome(read) && !hasCourse) return frame(unknown)
    if (now === null || Option.isNone(read) || (agents === undefined && !hasCourse)) {
      return frame(Loading(h, "Loading your courses."))
    }
    const on = { onStart: TodayMessage.PressedStart(), onConnect: TodayMessage.PressedConnect() }
    return frame(
      Stack(h, { gap: 6 }).children(
        TodayView(h, screenOptions<TodayMessage>({ ...read.value, now, agents }, on)),
        model.starting && unknown === undefined && Loading(h, "Checking which agents are connected."),
        unknown,
        agents !== undefined &&
          ConnectAgent(
            h,
            connectOptions<TodayMessage>(model, agents, hasCourse, {
              start: TodayMessage.PressedStart(),
              pick: (way) => TodayMessage.PickedWay({ way }),
              copy: TodayMessage.PressedCopy(),
              close: TodayMessage.ClosedConnect()
            })
          )
      )
    )
  }
}).pipe(Component.provide(Layer.mergeAll(ReadsLive, PlayHaptic.layer)))
