import { NudgesMessage, nudgesLogic, nudgesParts, problemOf } from "@tutor/client/settingsAccount"
import { Stack, Text } from "@tutor/design-system/web"
import { Nudges } from "@tutor/ui/account/web"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { SettingsLive } from "../live.ts"
import { host, Loaded } from "./common.ts"

export const NotificationsTab = Html.component(nudgesLogic(host))
  .make({
    view: (h, model) => {
      const problem = problemOf(model.state)
      return Loaded(
        h,
        h.queries.settings,
        { what: "your notifications", tab: "notifications", onRetry: NudgesMessage.PressedRetry() },
        (saved) =>
          Stack(h, { gap: 3 }).children(
            Nudges(h, nudgesParts(model, saved)),
            problem !== null && Text(h).attr("role", "alert").children(problem)
          )
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
