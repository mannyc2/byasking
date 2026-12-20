import { NavLink } from "@tutor/design-system/web"
import { Schema } from "effect"
import { Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Page } from "./parts.ts"

/** For an address that is none of the app's pages. */
export const NotFound = Html.component({
  name: "NotFound",
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({})
}).make({
  init: () => ({}),
  update: {},
  head: () => [Head.title("Page not found")],
  view: (h) => Page(h, "Page not found")(NavLink(h, { label: "Go to today's reviews", href: AppRoute.Today.href() }))
})
