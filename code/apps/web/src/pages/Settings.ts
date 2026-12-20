import { Heading, stack, Text } from "@tutor/design-system/web"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Account } from "../services/Account.ts"
import { GetMe } from "../services/GetMe.ts"
import { Failure, Loading, Page, SignInLink } from "./parts.ts"

/** Who is signed in, and how an agent connects. */
export const Settings = Html.component({
  name: "Settings",
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({}),
  queries: { me: { query: GetMe, args: () => ({}) } }
})
  .make({
    init: () => ({}),
    update: {},
    head: () => [Head.title("Settings")],
    view: (h) =>
      Page(h, "Settings")(
        stack(h.section, { gap: 2 }).children(
          Heading(h, 2).children("Account"),
          AsyncResult.match(h.queries.me, {
            onInitial: () => Loading(h, "Checking your sign-in."),
            onFailure: ({ cause }) => Failure(h, { cause, what: "your account", returnTo: AppRoute.Settings.href() }),
            onSuccess: ({ value: { email } }) =>
              email === null
                ? Text(h).children(SignInLink(h, AppRoute.Settings.href()), " to use your courses here.")
                : [Text(h, { tone: "muted" }).children("Signed in as"), Text(h).children(email)]
          })
        ),
        stack(h.section, { gap: 2 }).children(
          Heading(h, 2).children("Connect your agent"),
          Text(h).children("Add this site's address, followed by ", h.code("/mcp"), ", as an MCP server in your agent.")
        )
      )
  })
  .pipe(Component.provide(GetMe.layer.pipe(Layer.provide(Account.layerHttp))))
