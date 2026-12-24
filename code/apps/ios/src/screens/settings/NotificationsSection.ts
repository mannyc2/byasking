/**
 * A reminder on days when reviews are due, at a time the learner picks. The
 * switch and the time each save as they change; the time is the native
 * field, two wheels VoiceOver turns with a swipe up or down.
 */
import { Native } from "@effect/ui-native"
import { NudgesMessage, nudgesLogic, nudgesParts, problemOf } from "@tutor/client/settingsAccount"
import { Stack, Switch, Text } from "@tutor/design-system/native"
import { TimeField } from "@tutor/design-system/native/extra"
import { nudgeSwitch, nudgeTime } from "@tutor/ui/account/logic"
import { Component } from "effect/ui"
import { SettingsLive } from "../../services/settings.ts"
import { host, Loaded } from "./common.ts"

export const NotificationsSection = Native.component(nudgesLogic(host))
  .make({
    view: (h, model) =>
      Loaded(
        h,
        h.queries.settings,
        { what: "your notifications", tab: "notifications", onRetry: NudgesMessage.PressedRetry() },
        (saved) => {
          const parts = nudgesParts(model, saved)
          const { _tag } = model.state
          return Stack(h, { gap: 5 }).children(
            Switch(h, nudgeSwitch(parts)),
            // A time cleared isn't one to save: the field keeps the last whole time.
            parts.enabled && TimeField(h, nudgeTime({ ...parts, at: parts.at || saved.nudgeTime })),
            Text(h, { role: "small", tone: "quiet" })
              .prop("accessibilityLiveRegion", "polite")
              .children(_tag === "Saving" || _tag === "Saved" ? _tag : (problemOf(model.state) ?? ""))
          )
        }
      )
  })
  .pipe(Component.provide(SettingsLive))
