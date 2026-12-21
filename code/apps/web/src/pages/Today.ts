import type { CourseId } from "@tutor/domain"
import { Stack } from "@tutor/design-system/web"
import { type ConnectAgentOptions, connectText, ConnectWay } from "@tutor/ui/logic"
import { ConnectAgent, TodayScreen } from "@tutor/ui/web"
import { DateTime, Effect, Layer, Option, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Query, Router, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Account, type Agents } from "../services/Account.ts"
import { GetAgents } from "../services/GetAgents.ts"
import { GetDueReviews, ListCourses, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Screen, statusOf } from "./parts.ts"
import { screenOptions, startsOn } from "./Today.logic.ts"

const DeskTab = Schema.Literals(["now", "later"])

const TodayMessage = UiSchema.TaggedEnum({
  Ticked: { now: Schema.DateTimeZoned },
  PressedStart: {},
  PressedConnect: {},
  PressedRetry: {},
  /** An answer about the agents came, or failed to. */
  HeardOfAgents: {},
  WaitedForAgent: {},
  PickedWay: { way: ConnectWay },
  PressedCopy: {},
  Copied: { way: ConnectWay },
  FailedCopy: {},
  CopyFaded: {},
  ClosedConnect: {},
  PickedDesk: { tab: DeskTab }
})
type TodayMessage = typeof TodayMessage.Type

const TodayModel = Schema.Struct({
  /** Start was pressed before the page knew whether an agent is connected, so it goes on once it does. */
  starting: Schema.Boolean,
  connecting: Schema.Boolean,
  way: ConnectWay,
  copied: Schema.Boolean,
  /** Which of the desk's lists is open: what's due now, or what comes due later today. */
  desk: DeskTab
})
type TodayModel = typeof TodayModel.Type

/** Its message names the way that was copied, so a late one never marks another way's text as copied. */
const Copy = Command.make(
  "Copy",
  { args: { way: ConnectWay, address: Schema.String }, mode: "switch" },
  ({ address, way }) =>
    Effect.tryPromise(() => globalThis.navigator.clipboard.writeText(connectText({ way, address }))).pipe(
      Effect.match({ onSuccess: () => TodayMessage.Copied({ way }), onFailure: () => TodayMessage.FailedCopy() })
    )
)

/** `switch`, so a second copy starts its own two seconds instead of losing them to the first one's. */
const Fade = Command.make("FadeCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2 seconds"), TodayMessage.CopyFaded())
)

/** Reads what's due and the courses again. The last answers stay up meanwhile. */
const ReadAgain = Command.make("ReadAgain", {}, () =>
  Effect.as(Effect.all([ListCourses.invalidate(), GetDueReviews.invalidate()]), Component.noop)
)

/** Asks who is connected. A hidden tab doesn't: the cache asks by itself once it's shown again. */
const AskForAgents = Command.make("AskForAgents", {}, () =>
  Effect.gen(function* () {
    const tab = yield* Query.Visibility
    if (tab.get()) yield* GetAgents.invalidate()
    return Component.noop
  })
)

const everyTenSeconds = Stream.fromEffect(Effect.sleep("10 seconds")).pipe(
  Stream.forever,
  Stream.map(() => TodayMessage.WaitedForAgent())
)

const openSession = (courseId: CourseId) =>
  Router.push(AppRoute, AppRoute.Session({ params: { courseId } })).pipe(Command.asNoop)

/** How an agent gets in, and what to do once it has. Someone with no course yet goes back to the agent to make one. */
const connectOptions = (
  { connecting, copied, way }: TodayModel,
  { address, agents }: Agents,
  hasCourse: boolean
): ConnectAgentOptions<TodayMessage> => ({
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

/** A failure the page can't show past: nothing came before it, or the sign-in ran out. A passing one isn't. */
const isBroken = <A, E>(result: AsyncResult.AsyncResult<A, E>): result is AsyncResult.Failure<A, E> =>
  AsyncResult.isFailure(result) && (Option.isNone(result.previousSuccess) || statusOf(result.cause) === 401)

const TodayDefinition = Html.component({
  name: "Today",
  props: Schema.Struct({
    /** The learner's time, in this browser's zone. `null` while the app is still opening. */
    now: Schema.NullOr(Schema.DateTimeZoned)
  }),
  model: TodayModel,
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

/** To the session, by way of the dialog when no agent is connected. It waits for word of the agents if it has to. */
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

/** What's due, the one thing to press, and the learner's courses. */
export const Today = TodayDefinition.make({
  init: () => ({ starting: false, connecting: false, way: "claude_code", copied: false, desk: "now" }),
  onPropsChange: ({ now }) => (now === null ? undefined : TodayMessage.Ticked({ now })),
  update: {
    // The next review has come due, so the page that said nothing was is out of date.
    Ticked: ($, { now }) => {
      const { due } = $.queries
      const next = AsyncResult.isSuccess(due) ? due.value.nextDueAt : null
      return next !== null && DateTime.isLessThanOrEqualTo(next, now) ? $.run(ReadAgain.make()) : $.model
    },
    PressedStart: start,
    PressedConnect: ($) => $.evolve({ connecting: true }).run(AskForAgents.make()),
    PressedRetry: ($) => $.run(ReadAgain.make(), AskForAgents.make()),
    HeardOfAgents: ($, message) => {
      if (!$.model.starting) return $.model
      return Option.isSome(AsyncResult.value($.queries.agents)) ? start($, message) : $.evolve({ starting: false })
    },
    // A slow answer is still on its way, and asking again would start it over.
    WaitedForAgent: ($) => ($.queries.agents.waiting ? $.model : $.run(AskForAgents.make())),
    PickedWay: ($, { way }) => $.evolve({ way, copied: false }),
    PressedCopy: ($) =>
      Option.match(AsyncResult.value($.queries.agents), {
        onNone: () => $.model,
        onSome: ({ address }) => $.run(Copy.make({ way: $.model.way, address }))
      }),
    Copied: ($, { way }) => (way === $.model.way ? $.evolve({ copied: true }).run(Fade.make()) : $.model),
    // The text stays there to select by hand.
    FailedCopy: ($) => $.model,
    CopyFaded: ($) => $.evolve({ copied: false }),
    ClosedConnect: ($) => $.evolve({ connecting: false }),
    PickedDesk: ($, { tab }) => $.evolve({ desk: tab })
  },
  // Only an answer of nobody is worth asking about again. One agent is enough, and a failure waits for the learner.
  subscriptions: ({ model, queries: { agents } }) => [
    model.connecting &&
      AsyncResult.isSuccess(agents) &&
      agents.value.agents.length === 0 &&
      Subscription.make("agents", everyTenSeconds)
  ],
  head: () => [Head.title("Today")],
  view: (h, model) => {
    const { agents: asked, courses, due } = h.queries
    const broken = isBroken(courses) ? courses : isBroken(due) ? due : undefined
    const retry = { returnTo: AppRoute.Today.href(), onRetry: TodayMessage.PressedRetry() }
    if (broken !== undefined) {
      const { cause, waiting } = broken
      return Screen(h, "Today")(Failure(h, { ...retry, cause, what: "your courses", retrying: waiting }))
    }
    const { now } = h.props
    const read = Option.all({ courses: AsyncResult.value(courses), due: AsyncResult.value(due) })
    const agents = Option.getOrUndefined(AsyncResult.value(asked))
    const unknown =
      agents === undefined && AsyncResult.isFailure(asked)
        ? Failure(h, { ...retry, cause: asked.cause, what: "your agents", retrying: asked.waiting })
        : undefined
    const hasCourse = Option.exists(read, (it) => it.courses.courses.length > 0)
    // With no course yet, what to say rests on whether an agent is connected.
    if (unknown !== undefined && Option.isSome(read) && !hasCourse) return Screen(h, "Today")(unknown)
    if (now === null || Option.isNone(read) || (agents === undefined && !hasCourse)) {
      return Screen(h, "Today")(Loading(h, "Loading your courses."))
    }
    return Stack(h, { gap: 6 }).children(
      TodayScreen(
        h,
        screenOptions<TodayMessage>(
          { ...read.value, now, agents },
          {
            onStart: TodayMessage.PressedStart(),
            onConnect: TodayMessage.PressedConnect(),
            desk: { key: "desk", tab: model.desk, onPick: (tab) => TodayMessage.PickedDesk({ tab }) }
          }
        )
      ),
      model.starting && unknown === undefined && Loading(h, "Checking which agents are connected."),
      unknown,
      agents !== undefined && ConnectAgent(h, connectOptions(model, agents, hasCourse))
    )
  }
}).pipe(Component.provide(Layer.mergeAll(ReadsLive, GetAgents.layer.pipe(Layer.provide(Account.layerHttp)))))
