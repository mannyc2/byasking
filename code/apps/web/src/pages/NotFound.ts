import { NavLink, Text } from "@tutor/design-system/web"
import { Schema } from "effect"
import { Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Screen } from "./parts.ts"

/** For an address that is none of the app's pages. */
export const NotFound = Html.component({
  name: "NotFound",
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({})
}).make({
  init: () => ({}),
  update: {},
  head: () => [Head.title("Page not found")],
  view: (h) =>
    Screen(h, "Page not found")(
      Text(h, { tone: "quiet" }).children("Nothing is at this address. It may have moved."),
      NavLink(h, { label: "Go to today's reviews", href: AppRoute.Today.href() })
    )
})
