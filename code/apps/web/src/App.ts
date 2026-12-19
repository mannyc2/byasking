import { Row, row, Text } from "@tutor/design-system"
import { Schema } from "effect"
import { Head, Router, UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { CoursePage } from "./pages/Course.ts"
import { Page } from "./pages/parts.ts"
import { SessionPage } from "./pages/Session.ts"
import { Settings } from "./pages/Settings.ts"
import { Today } from "./pages/Today.ts"
import { AppRoute } from "./routes.ts"

export const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } })

/** The root: it holds the route, and shows that route's page under the site's two links. */
export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: AppMessage
}).make({
  init: ($) => ({ route: $.props.route }),
  update: { ChangedRoute: (_, { route }) => ({ route }) },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route }))
  ],
  head: () => [Head.titleTemplate((title) => `${title} in Socratic tutor`), HtmlHead.lang("en")],
  view: (h, { route }) =>
    h.div.class("t-app").children(
      row(h.header.class("t-top"), { justify: "between" }).children(
        h.a.attr("href", AppRoute.Today.href()).children("Socratic tutor"),
        Row(h, { gap: 4 }).children(
          h.a.attr("href", AppRoute.Settings.href()).children("Settings")
        )
      ),
      h.main(
        AppRoute.match(route, {
          Today: (route) => Today(h, { key: AppRoute.printPath(route) }),
          Course: (route) => CoursePage(h, { key: AppRoute.printPath(route), props: route.params }),
          Session: (route) => SessionPage(h, { key: AppRoute.printPath(route), props: route.params }),
          Settings: (route) => Settings(h, { key: AppRoute.printPath(route) }),
          NotFound: () =>
            Page(h, "Page not found")(
              Text(h).children(h.a.attr("href", AppRoute.Today.href()).children("Go to today's reviews"))
            )
        })
      )
    )
})
