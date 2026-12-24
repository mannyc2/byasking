import { OpenTui } from "@effect/ui-opentui"
import { DeleteMessage, deleteLogic, deleteParts } from "@tutor/client/settingsDelete"
import { Stack } from "@tutor/design-system/tui"
import { DeleteAccount } from "@tutor/ui/account/tui"
import { Problem } from "../parts.ts"
import { host, Loaded } from "./common.ts"

/** Asking for it needs the website's fresh sign-in, so most of these end in where to go for that. */
export const DeleteTab = OpenTui.component(deleteLogic(host)).make({
  view: (h, model) =>
    Loaded(h, h.queries.status, { what: "your account", onRetry: DeleteMessage.PressedRetry() }, () => {
      const { box, problem } = deleteParts(model, h.props.now, h.queries)
      return Stack(h, { gap: 4 }).children(DeleteAccount(h, box), Problem(h, problem))
    })
})
