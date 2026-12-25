import { around } from "./navigation.ts"
import type { ShellLayout, ShellState } from "@tutor/ui/dashboard/logic"
import { AccountMenu, AppShell } from "@tutor/ui/dashboard/web"
import { ErrorState } from "@tutor/ui/web"
import { DateTime, Layer, Option, Schedule, Schema, Stream } from "effect"
import type { HttpClient } from "effect/http"
import type * as Socket from "effect/socket/Socket"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, Subscription, UiSchema, type View } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { NotFound } from "./pages/NotFound.ts"
import { Loading } from "./pages/parts.ts"
import { Today } from "./pages/Today.ts"
import { AppRoute, signInHref } from "./routes.ts"
import { SignOut } from "./services/SignOut.ts"
import { LeaveFor, narrowWindow, online } from "./services/browser.ts"
import { keepSignedIn, signedInBefore } from "./services/signedInBefore.ts"
import { GetMe, GetDueReviews, ListCourses } from "@tutor/client/reads"
import { ReadsLive } from "./services/live.ts"

// Each page but Today is its own chunk, loaded on its first visit. Nothing else imports these modules.
const CoursesPage = Component.lazy("CoursesPage", () => import("./pages/Courses.ts").then((m) => m.CoursesPage))
const NewCoursePage = Component.lazy("NewCoursePage", () => import("./pages/NewCourse.ts").then((m) => m.NewCoursePage))
const CoursePage = Component.lazy("CoursePage", () => import("./pages/Course.ts").then((m) => m.CoursePage))
const SkillPage = Component.lazy("SkillPage", () => import("./pages/Skill.ts").then((m) => m.SkillPage))
const SessionPage = Component.lazy("SessionPage", () => import("./pages/Session.ts").then((m) => m.SessionPage))
const HistoryPage = Component.lazy("HistoryPage", () => import("./pages/History.ts").then((m) => m.HistoryPage))
const ReaderPage = Component.lazy("ReaderPage", () => import("./pages/Reader.ts").then((m) => m.ReaderPage))
const Settings = Component.lazy("Settings", () => import("./pages/Settings.ts").then((m) => m.Settings))
const StudioPage = Component.lazy("StudioPage", () => import("./pages/Studio.ts").then((m) => m.StudioPage))
const DevicePage = Component.lazy("DevicePage", () => import("./pages/Device.ts").then((m) => m.DevicePage))
const LandingPage = Component.lazy("LandingPage", () => import("./pages/Landing.ts").then((m) => m.LandingPage))

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  Ticked: { now: Schema.DateTimeZoned },
  Resized: { narrow: Schema.Boolean },
  WentOnline: { online: Schema.Boolean },
  ToggledAccount: { open: Schema.Boolean },
  PickedAccount: { action: Schema.Literals(["settings", "sign-out"]) },
  SignedOut: {}
})
type AppMessage = typeof AppMessage.Type

const AppModel = Schema.Struct({
  route: AppRoute,
  /** The learner's time, in this browser's zone. `null` until the first tick, right after the app opens. */
  now: Schema.NullOr(Schema.DateTimeZoned),
  /** A phone's width: the nav is a tab bar at the foot. */
  narrow: Schema.Boolean,
  online: Schema.Boolean,
  /** Someone was signed in here last time, so the app opens in their frame before the server has said who this is. */
  signedInBefore: Schema.Boolean,
  accountOpen: Schema.Boolean
})

const eachMinute = Stream.fromEffectSchedule(DateTime.nowInCurrentZone, Schedule.spaced("1 minute")).pipe(
  Stream.map((now) => AppMessage.Ticked({ now }))
)

const go = (route: AppRoute) => Router.push(AppRoute, route).pipe(Command.asNoop)

/** The name the account menu shows: what comes before the @ of the address. */
const nameOf = (email: string) => email.split("@")[0] ?? email

/** What the pages need from the platform. main.ts checks that it provides all of it. */
export type PageNeeds =
  | DateTime.CurrentTimeZone
  | HttpClient.HttpClient
  | Router.Push
  | Router.Replace
  | Socket.WebSocketConstructor

/**
 * SAFETY: the pages need the platform's services (HttpClient, the router, the time zone, WebSocket), which main.ts
 * provides at the root, and the tests' `open` the same. The shell takes a page that needs nothing, so the requirement
 * is dropped here and met by the root.
 */
const page = (content: View.Content<AppMessage, PageNeeds>) => content as unknown as View.Content<AppMessage, never>

const loadingPage = (h: Html.H<AppMessage>) => (result: AsyncResult.AsyncResult<unknown, unknown>) =>
  AsyncResult.isFailure(result)
    ? ErrorState(h, {
        cause: "failed",
        what: "this page",
        link: { label: "Go to today's reviews", href: AppRoute.Today.href() }
      })
    : Loading(h, "Loading the page.")

/** The root: it holds the route, the time and the window, and shows that route's page in the app's frame. */
export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: AppModel,
  message: AppMessage,
  queries: {
    me: { query: GetMe, args: () => ({}) },
    due: { query: GetDueReviews, args: () => ({}) },
    courses: { query: ListCourses, args: () => ({}) }
  }
})
  .make({
    init: ($) => ({
      route: $.props.route,
      now: null,
      narrow: narrowWindow.now(),
      online: true,
      signedInBefore: signedInBefore(),
      accountOpen: false
    }),
    update: {
      // Sign-in is the API Worker's page, so going there leaves the app.
      ChangedRoute: ($, { route }) =>
        route._tag === "SignIn"
          ? $.evolve({ route, accountOpen: false }).run(LeaveFor.make({ to: AppRoute.print(route) }))
          : $.evolve({ route, accountOpen: false }),
      Ticked: ($, { now }) => $.evolve({ now }),
      Resized: ($, { narrow }) => $.evolve({ narrow }),
      WentOnline: ($, { online: on }) => $.evolve({ online: on }),
      ToggledAccount: ($, { open }) => $.evolve({ accountOpen: open }),
      PickedAccount: ($, { action }) =>
        action === "settings"
          ? $.evolve({ accountOpen: false }).run(go(AppRoute.Settings({ search: { tab: "profile" } })))
          : $.evolve({ accountOpen: false }).run(
              SignOut.make().pipe(
                Command.match({ onSuccess: () => AppMessage.SignedOut(), onFailure: () => AppMessage.SignedOut() })
              )
            ),
      SignedOut: ($) => $.run(LeaveFor.make({ to: AppRoute.Today.href() }))
    },
    subscriptions: ({ model, queries: { me } }) => [
      Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
      // Here and not in the pages, so a page the learner comes back to knows the time as it opens.
      Subscription.make("now", eachMinute),
      Subscription.make(
        "narrow",
        Stream.map(narrowWindow.changes, (narrow) => AppMessage.Resized({ narrow }))
      ),
      Subscription.make(
        "online",
        Stream.map(online, (on) => AppMessage.WentOnline({ online: on }))
      ),
      AsyncResult.isSuccess(me) &&
        Subscription.make("signedIn", me.value.email !== null, (signedIn) =>
          Stream.fromEffectDrain(keepSignedIn(signedIn))
        )
    ],
    head: () => [Head.titleTemplate((title) => `${title} in Socratic tutor`), HtmlHead.lang("en")],
    view: (h, model) => {
      const { accountOpen, narrow, now, route } = model
      const { courses, due, me } = h.queries
      const email = AsyncResult.isSuccess(me) ? me.value.email : undefined
      const state: ShellState = !model.online
        ? { _tag: "Offline" }
        : email === null
          ? { _tag: "SignedOut", signIn: { label: "Sign in", href: signInHref(AppRoute.printPath(route)) } }
          : AsyncResult.isInitial(me) && !model.signedInBefore
            ? { _tag: "Unknown" }
            : { _tag: "SignedIn" }
      const layout: ShellLayout = route._tag === "Session" ? "session" : narrow ? "phone" : "web"
      const fallback = loadingPage(h)
      const key = AppRoute.printPath(route)
      const main = AppRoute.match(route, {
        Today: ({ search }) => Today(h, { key, props: { ...search, now } }),
        Courses: ({ search }) => CoursesPage(h, { key, props: search, fallback }),
        NewCourse: () => NewCoursePage(h, { key, props: {}, fallback }),
        Course: ({ params, search }) =>
          CoursePage(h, { key: `course:${params.courseId}`, props: { ...params, ...search, now, narrow }, fallback }),
        Skill: ({ params }) => SkillPage(h, { key, props: { ...params, now }, fallback }),
        // The page drops the review from its address once it has begun, and it's still the same page.
        Session: ({ params, search }) =>
          SessionPage(h, { key: `session:${params.courseId}`, props: { ...params, ...search }, fallback }),
        History: ({ search }) => HistoryPage(h, { key: "history", props: { ...search, now }, fallback }),
        Reader: ({ params, search }) => ReaderPage(h, { key, props: { ...params, ...search, narrow }, fallback }),
        Settings: ({ search }) => Settings(h, { key: "settings", props: { ...search, now }, fallback }),
        StudioCourse: ({ params }) => StudioPage(h, { key, props: { ...params, now, narrow }, fallback }),
        Landing: () =>
          LandingPage(h, { key: "landing", props: { signedIn: typeof email === "string", now }, fallback }),
        Device: ({ search }) => DevicePage(h, { key: "device", props: search, fallback }),
        SignIn: () => Loading(h, "Taking you to sign in."),
        NotFound: () => NotFound(h, { key: "not-found" })
      })
      // The front door draws its own page: no nav to a visitor's empty pages, and no banner asking them to sign in.
      if (route._tag === "Landing") return page(main)
      return AppShell(
        h,
        {
          layout,
          state,
          ...around({
            route,
            narrow,
            courses: Option.getOrElse(AsyncResult.value(courses), () => ({ courses: [] })).courses,
            due: AsyncResult.isSuccess(due) ? due.value.dueNow.length : 0
          })
        },
        {
          main: page(main),
          ...(typeof email === "string"
            ? {
                account: AccountMenu(h, {
                  key: "account",
                  name: nameOf(email),
                  email,
                  open: accountOpen,
                  onToggle: (open) => AppMessage.ToggledAccount({ open }),
                  onPick: (action) => AppMessage.PickedAccount({ action })
                })
              }
            : {})
        }
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(ReadsLive, SignOut.layer)))
