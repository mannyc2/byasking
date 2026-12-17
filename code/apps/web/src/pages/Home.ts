import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Account } from "../services/Account.ts"
import { GetMe } from "../services/GetMe.ts"

export const HomeMessage = UiSchema.TaggedEnum({ ReloadedAccount: {} })

/** M0 spike: proves the Effect UI build reaches the API Worker through /api on the same origin. */
export const HomeNoDeps = Html.component({
  name: "Home",
  model: Schema.Struct({}),
  message: HomeMessage,
  queries: { me: { query: GetMe, args: () => ({}) } }
}).make({
  init: () => ({}),
  update: { ReloadedAccount: ($) => $ },
  view: (h) =>
    h.main(
      h.h1("Socratic tutor"),
      AsyncResult.match(h.queries.me, {
        onInitial: () => h.p("Checking your sign-in."),
        onFailure: () => h.p.attr("role", "alert").children("The tutor couldn't be reached. Try again in a minute."),
        onSuccess: ({ value }) =>
          value.email === null
            ? h.p("You're not signed in yet.")
            : h.div(h.p("Signed in as"), h.p(value.email))
      })
    )
})

export const Home = HomeNoDeps.pipe(Component.provide(GetMe.layer.pipe(Layer.provide(Account.layerHttp))))
