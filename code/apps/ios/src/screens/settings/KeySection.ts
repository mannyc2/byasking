/** The learner's own Anthropic key, for the tutor to run on. It's never shown again, only how it ends. */
import { Native } from "@effect/ui-native"
import { KeyMessage, keyLogic, keyParts } from "@tutor/client/settingsAccess"
import { Stack, Text } from "@tutor/design-system/native"
import { TutorKey } from "@tutor/ui/account/native"
import { Component } from "effect/ui"
import { SettingsLive } from "../../services/settings.ts"
import { FreshSignIn, host, Loaded } from "./common.ts"

export const KeySection = Native.component(keyLogic(host))
  .make({
    view: (h, model) => {
      if (model.local._tag === "SigningIn") {
        // Either way it's back to the key as it was typed.
        const back = KeyMessage.LeftSignIn()
        return FreshSignIn(h, { doing: "Saving your key", onSignedIn: back, onCancel: back })
      }
      return Loaded(
        h,
        h.queries.status,
        { what: "your Anthropic key", tab: "key", onRetry: KeyMessage.PressedRetry() },
        (saved) =>
          Stack(h, { gap: 3 }).children(
            TutorKey(h, keyParts(model, saved)),
            model.error !== null && Text(h).props({ role: "alert" }).children(model.error)
          )
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
