import { OpenTui } from "@effect/ui-opentui"
import { NudgesMessage, nudgesLogic, nudgesParts, problemOf } from "@tutor/client/settingsAccount"
import { Stack } from "@tutor/design-system/tui"
import { Nudges } from "@tutor/ui/account/tui"
import { Problem } from "../parts.ts"
import { host, Loaded } from "./common.ts"

export const NotificationsTab = OpenTui.component(nudgesLogic(host)).make({
  view: (h, model) =>
    Loaded(h, h.queries.settings, { what: "your notifications", onRetry: NudgesMessage.PressedRetry() }, (saved) =>
      Stack(h, { gap: 4 }).children(Nudges(h, nudgesParts(model, saved)), Problem(h, problemOf(model.state)))
    )
})
