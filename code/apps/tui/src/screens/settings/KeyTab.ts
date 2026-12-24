import { OpenTui } from "@effect/ui-opentui"
import { KeyMessage, keyLogic, keyParts } from "@tutor/client/settingsAccess"
import { Stack, Text } from "@tutor/design-system/tui"
import { TutorKey } from "@tutor/ui/account/tui"
import { host, Loaded } from "./common.ts"

export const KeyTab = OpenTui.component(keyLogic(host)).make({
  view: (h, model) =>
    Loaded(h, h.queries.status, { what: "your Anthropic key", onRetry: KeyMessage.PressedRetry() }, (saved) =>
      Stack(h, { gap: 3 }).children(
        TutorKey(h, keyParts(model, saved)),
        model.error !== null && Text(h).attr("role", "alert").children(model.error)
      )
    )
})
