import { ChoiceGroup, Stack, Switch, TimeField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { nudgeChannels, type NudgesOptions, nudgeSwitch, nudgeTime } from "./nudges.logic.ts"

export const Nudges = <M>(h: Html.H<M>, o: NudgesOptions<M>) =>
  Stack(h, { gap: 5 })
    .class("c-settings")
    .children(
      Switch(h, nudgeSwitch(o)),
      o.enabled &&
        Stack(h, { gap: 5, align: "start" }).children(
          h.div.class("c-settings-time").children(TimeField(h, nudgeTime(o))),
          ChoiceGroup(h, nudgeChannels(o))
        )
    )
