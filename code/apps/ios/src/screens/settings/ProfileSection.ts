/**
 * Who the learner is signed in as, what the tutor calls them, and the zone
 * their days follow, with the phone's own zone on offer. Signing out is here
 * too.
 */
import { Native } from "@effect/ui-native"
import { GetMe } from "@tutor/client/reads"
import { ProfileMessage, profileLogic, profileParts } from "@tutor/client/settingsAccount"
import { Pressable, Stack } from "@tutor/design-system/native"
import { Profile } from "@tutor/ui/account/native"
import { Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { SettingsLive } from "../../services/settings.ts"
import { SignOut } from "../../services/signIn.ts"
import { host, Loaded } from "./common.ts"

const SignOutMessage = UiSchema.TaggedEnum({ PressedSignOut: {} })

export const ProfileSection = Native.component(profileLogic(host), {
  message: SignOutMessage,
  model: Schema.Struct({ signingOut: Schema.Boolean })
})
  .make({
    init: () => ({ signingOut: false }),
    update: {
      PressedSignOut: ($) =>
        $.model.signingOut ? $.model : $.evolve({ signingOut: true }).run(SignOut.make().pipe(Command.asNoop))
    },
    view: (h, model) => {
      const { me, settings } = h.queries
      const retry = { what: "your profile", tab: "profile", onRetry: ProfileMessage.PressedRetry() } as const
      return Stack(h, { gap: 8 }).children(
        Loaded(h, me, retry, (who) =>
          Loaded(h, settings, retry, (saved) =>
            Profile(h, { ...profileParts(model, h.props.now, who, saved), zones: ["UTC"] })
          )
        ),
        Pressable(h, {
          label: model.signingOut ? "Signing out" : "Sign out",
          disabled: model.signingOut,
          onPress: SignOutMessage.PressedSignOut()
        })
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetMe.layer, SignOut.layer)))
