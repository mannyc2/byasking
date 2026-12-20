import { NavLink, row } from "@tutor/design-system/web"
import { DateTime, Schedule, Schema, Stream } from "effect"
import { Head, Router, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { CoursePage } from "./pages/Course.ts"
import { NotFound } from "./pages/NotFound.ts"
import { SessionPage } from "./pages/Session.ts"
import { Settings } from "./pages/Settings.ts"
import { Today } from "./pages/Today.ts"
import { AppRoute } from "./routes.ts"

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  Ticked: { now: Schema.DateTimeZoned }
})

const AppModel = Schema.Struct({
  route: AppRoute,
  /** The learner's time, in this browser's zone. `null` until the first tick, right after the app opens. */
  now: Schema.NullOr(Schema.DateTimeZoned)
})

const eachMinute = Stream.fromEffectSchedule(DateTime.nowInCurrentZone, Schedule.spaced("1 minute")).pipe(
  Stream.map((now) => AppMessage.Ticked({ now }))
)

/** The root: it holds the route and the time, and shows that route's page under the site's two links. */
export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: AppModel,
  message: AppMessage
}).make({
  init: ($) => ({ route: $.props.route, now: null }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route }),
    Ticked: ($, { now }) => $.evolve({ now })
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
    // Here and not in Today, so a page the learner comes back to knows the time as it opens.
    Subscription.make("now", eachMinute)
  ],
  head: () => [Head.titleTemplate((title) => `${title} in Socratic tutor`), HtmlHead.lang("en")],
  view: (h, { now, route }) =>
    h.div.class("t-app").children(
      // The router leaves the focus alone for a link within the page. The browser moves it, so the link is left to it.
      NavLink(h, { label: "Skip to main content", href: "#main", emphasis: "plain" })
        .class("t-skip")
        .attr("rel", "external"),
      h.header.class("t-top").children(
        row(h.nav.attr("aria-label", "Primary"), { gap: 4, justify: "between" }).children(
          NavLink(h, {
            label: "Socratic tutor",
            href: AppRoute.Today.href(),
            emphasis: "bare",
            current: route._tag === "Today"
          }),
          NavLink(h, {
            label: "Settings",
            href: AppRoute.Settings.href(),
            emphasis: "bare",
            current: route._tag === "Settings"
          })
        )
      ),
      h.main.attrs({ id: "main", tabindex: "-1" }).children(
        AppRoute.match(route, {
          Today: (route) => Today(h, { key: AppRoute.printPath(route), props: { now } }),
          Course: (route) => CoursePage(h, { key: AppRoute.printPath(route), props: route.params }),
          Session: (route) => SessionPage(h, { key: AppRoute.printPath(route), props: route.params }),
          Settings: (route) => Settings(h, { key: AppRoute.printPath(route) }),
          NotFound: () => NotFound(h, { key: "not-found" })
        })
      )
    )
})
