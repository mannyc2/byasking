/** The whole app: the places along the top, the screen under them, and the keys along the foot. */
import { OpenTui, OpenTuiCommand, OpenTuiSubscription } from "@effect/ui-opentui"
import { AppShell, LiveStatus, PAGE_COLUMNS } from "@tutor/ui/dashboard/tui"
import type { ShellState } from "@tutor/ui/dashboard/logic"
import { KeyHints } from "@tutor/ui/session-stage/tui"
import { DateTime, Effect, Schedule, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, RouterStack, Subscription, UiSchema } from "effect/ui"
import { APP_NAME } from "./config.ts"
import { allKeys, footKeys } from "./keys.ts"
import { DEFAULT_LOOK, GetLook } from "./look.ts"
import { sectionOf, sectionRoute, Section, TuiRoute } from "./routes.ts"
import { CourseScreen } from "./screens/CourseScreen.ts"
import { CoursesScreen } from "./screens/CoursesScreen.ts"
import { Frame } from "./screens/Frame.ts"
import { HistoryScreen } from "./screens/HistoryScreen.ts"
import { LoginScreen } from "./screens/LoginScreen.ts"
import { statusOf } from "@tutor/client/failures"
import { ReaderScreen } from "./screens/ReaderScreen.ts"
import { SessionScreen } from "./screens/SessionScreen.ts"
import { SettingsScreen } from "./screens/SettingsScreen.ts"
import { SkillScreen } from "./screens/SkillScreen.ts"
import { TodayScreen } from "./screens/TodayScreen.ts"
import { GetSignIn } from "./signIn.ts"
import { GetAgents, GetDueReviews, ListCourses } from "@tutor/client/reads"

const Stack = RouterStack.Stack(TuiRoute)

const Message = UiSchema.TaggedEnum({
  Navigated: { navigation: RouterStack.Navigation(TuiRoute) },
  Ticked: { now: Schema.DateTimeZoned },
  Resized: { columns: Schema.Int },
  PressedSection: { section: Section },
  PressedBack: {},
  ToggledHelp: { open: Schema.Boolean },
  PressedRetry: {},
  PressedQuit: {}
})

const sections = [
  { key: "today", label: "Today" },
  { key: "courses", label: "Courses" },
  { key: "history", label: "History" },
  { key: "settings", label: "Settings" }
] as const satisfies ReadonlyArray<{ readonly key: Section; readonly label: string }>

const eachMinute = Stream.fromEffectSchedule(DateTime.nowInCurrentZone, Schedule.spaced("1 minute")).pipe(
  Stream.map((now) => Message.Ticked({ now }))
)

const ReadAgain = Command.make("ReadAppAgain", {}, () =>
  Effect.as(Effect.all([GetDueReviews.invalidate(), ListCourses.invalidate(), GetAgents.invalidate()]), Component.noop)
)

/** A page's own room, inside its margins. */
const roomIn = (columns: number) => Math.max(20, Math.min(columns, PAGE_COLUMNS) - 4)

export const App = OpenTui.component({
  name: "App",
  props: Schema.Struct({ stack: Stack, now: Schema.DateTimeZoned, columns: Schema.Int }),
  model: Schema.Struct({ stack: Stack, now: Schema.DateTimeZoned, columns: Schema.Int, help: Schema.Boolean }),
  message: Message,
  queries: {
    signIn: { query: GetSignIn, args: () => ({}) },
    look: { query: GetLook, args: () => ({}) },
    // With nobody signed in there's nothing to ask the server for.
    due: {
      query: GetDueReviews,
      args: ({ queries: { signIn } }) => (AsyncResult.isSuccess(signIn) && signIn.value !== "none" ? {} : undefined)
    }
  }
}).make({
  init: ($) => ({ ...$.props, help: false }),
  update: {
    Navigated: ($, { navigation }) =>
      $.evolve({ stack: RouterStack.follow(TuiRoute, $.model.stack, navigation), help: false }),
    Ticked: ($, { now }) => $.evolve({ now }).run(ReadAgain.make()),
    Resized: ($, { columns }) => $.evolve({ columns }),
    PressedSection: ($, { section }) => $.run(Router.push(TuiRoute, sectionRoute[section]).pipe(Command.asNoop)),
    PressedBack: ($) => ($.model.stack.length > 1 ? $.run(Router.Back.make().pipe(Command.asNoop)) : $.model),
    ToggledHelp: ($, { open }) => $.evolve({ help: open }),
    PressedRetry: ($) => $.run(ReadAgain.make()),
    PressedQuit: ($) => $.run(OpenTuiCommand.Quit.make().pipe(Command.asNoop))
  },
  subscriptions: ({ model: { stack } }) => [
    RouterStack.subscription(TuiRoute, stack, (navigation) => Message.Navigated({ navigation })),
    Subscription.make("now", eachMinute),
    OpenTuiSubscription.onResize(({ width }) => Message.Resized({ columns: width })),
    OpenTuiSubscription.shortcuts([
      ...sections.map(({ key }, at) => ({ key: String(at + 1), message: Message.PressedSection({ section: key }) })),
      { key: "escape", message: Message.PressedBack() },
      { key: "?", message: Message.ToggledHelp({ open: true }) },
      { key: "q", message: Message.PressedQuit() }
    ])
  ],
  view: (h, { columns: wide, help, now, stack }) => {
    const { due, look, signIn } = h.queries
    const route = stack[stack.length - 1]?.route ?? TuiRoute.Today()
    const columns = roomIn(wide)
    const { motion } = AsyncResult.isSuccess(look) ? look.value : DEFAULT_LOOK
    const count = due !== undefined && AsyncResult.isSuccess(due) ? due.value.dueNow.length : 0
    const unreached = due !== undefined && AsyncResult.isFailure(due) && statusOf(due.cause) === 0
    const signedOut = AsyncResult.isSuccess(signIn) && signIn.value === "none"
    const state: ShellState = signedOut
      ? { _tag: "SignedOut", signIn: { label: "Sign in", href: TuiRoute.Login.href() } }
      : unreached
        ? { _tag: "Offline" }
        : { _tag: "SignedIn" }
    return AppShell(
      h,
      {
        name: APP_NAME,
        layout: route._tag === "Session" ? "session" : "web",
        state,
        keys: footKeys(route, stack.length > 1),
        nav: {
          label: "Main",
          items: sections.map(({ key, label }) => ({
            key,
            label,
            onPress: Message.PressedSection({ section: key }),
            current: sectionOf(route) === key,
            ...(key === "today" ? { count, counted: "due" } : {})
          }))
        }
      },
      {
        status: LiveStatus(h, {
          state: unreached ? "offline" : due === undefined || AsyncResult.isInitial(due) ? "connecting" : "live",
          ...(unreached ? { onRetry: Message.PressedRetry(), retrying: due.waiting } : {})
        }),
        main: h.box.style({ flexDirection: "column", flexGrow: 1, flexShrink: 1 }).children(
          RouterStack.Screens(h, {
            entries: stack,
            screen: (s, { route: shown }, covered) =>
              Frame(
                s,
                { covered, fills: shown._tag === "Session" },
                TuiRoute.match(shown, {
                  Today: () => TodayScreen(s, { key: "today", props: { now, covered } }),
                  Courses: ({ search }) => CoursesScreen(s, { key: "courses", props: search }),
                  Course: ({ params }) => CourseScreen(s, { key: "course", props: { ...params, now, columns } }),
                  Skill: ({ params }) => SkillScreen(s, { key: "skill", props: { ...params, now } }),
                  Session: ({ params, search }) =>
                    SessionScreen(s, {
                      key: "session",
                      props: { ...params, ...search, now, still: motion === "reduce" }
                    }),
                  History: ({ search }) => HistoryScreen(s, { key: "history", props: { ...search, now } }),
                  Reader: ({ params, search }) => ReaderScreen(s, { key: "reader", props: { ...params, ...search } }),
                  Settings: ({ search }) => SettingsScreen(s, { key: "settings", props: { ...search, now, columns } }),
                  Login: () => LoginScreen(s, { key: "login", props: { over: stack.length > 1 } })
                })
              )
          })
        ),
        foot: KeyHints(h, {
          form: "sheet",
          key: "help",
          open: help,
          onClose: Message.ToggledHelp({ open: false }),
          keys: allKeys(route)
        })
      }
    )
  }
})
