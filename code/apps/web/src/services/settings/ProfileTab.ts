import { ProfileMessage, profileLogic, profileParts } from "@tutor/client/settingsAccount"
import { Profile } from "@tutor/ui/account/web"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { SettingsLive } from "../live.ts"
import { host, Loaded } from "./common.ts"

/** Every zone the browser knows. UTC is one of a few that some leave out. */
const zones = ["UTC", ...Intl.supportedValuesOf("timeZone")]

export const ProfileTab = Html.component(profileLogic(host))
  .make({
    view: (h, model) => {
      const retry = { what: "your profile", tab: "profile" as const, onRetry: ProfileMessage.PressedRetry() }
      return Loaded(h, h.queries.me, retry, (me) =>
        Loaded(h, h.queries.settings, retry, (saved) =>
          Profile(h, { ...profileParts(model, h.props.now, me, saved), zones })
        )
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
