/**
 * Where a mailed link lands: `byasking://auth/callback?code=…`. It trades the
 * code for a token and opens the screen sign-in was for, or says the link
 * didn't work and offers another.
 */
import { Native } from "@effect/ui-native"
import { MagicLinkLanding } from "@tutor/ui/account/native"
import { Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { SwitchTab } from "../navigation.ts"
import { IosRoute, returnRoute, signInRoute } from "../routes.ts"
import { TakeCallback } from "../services/signIn.ts"
import { Screen } from "./parts.ts"

const CallbackMessage = UiSchema.TaggedEnum({
  Taken: { ok: Schema.Boolean },
  PressedSendNew: {}
})

const resetTo = (route: IosRoute) => SwitchTab.make({ route }).pipe(Command.asNoop)

export const CallbackScreen = Native.component({
  name: "CallbackScreen",
  props: Schema.Struct({ code: Schema.optional(Schema.String), returnTo: Schema.optional(Schema.String) }),
  model: Schema.Literals(["signing-in", "refused"]),
  message: CallbackMessage
})
  .make({
    init: ($) =>
      $.props.code === undefined
        ? "refused"
        : $.set("signing-in").run(
            TakeCallback.make({ code: $.props.code }).pipe(Command.map((ok) => CallbackMessage.Taken({ ok })))
          ),
    update: {
      Taken: ($, { ok }) => (ok ? $.run(resetTo(returnRoute($.props.returnTo))) : $.set("refused")),
      PressedSendNew: ($) => $.run(resetTo(signInRoute($.props.returnTo)))
    },
    view: (h, model) =>
      Screen(h, { header: "Signing you in" })(
        MagicLinkLanding(h, {
          state: { _tag: model === "signing-in" ? "SigningIn" : "Expired" },
          signInHref: IosRoute.SignIn.href(),
          onSendNew: CallbackMessage.PressedSendNew()
        })
      )
  })
  .pipe(Component.provide([TakeCallback.layer, SwitchTab.layer]))
