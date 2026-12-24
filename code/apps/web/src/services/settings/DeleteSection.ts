import { deleteLogic, deleteParts } from "@tutor/client/settingsDelete"
import { Stack, Text } from "@tutor/design-system/web"
import { DeleteAccount } from "@tutor/ui/account/web"
import { AsyncResult } from "effect/reactivity"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { LeaveFor } from "../browser.ts"
import { SettingsLive } from "../live.ts"
import { host, signInAgain } from "./common.ts"

export const DeleteSection = Html.component(deleteLogic(host))
  .make({
    update: { PressedSendLink: ($) => $.run(LeaveFor.make({ to: signInAgain("data") })) },
    view: (h, model) => {
      const { box, problem } = deleteParts(model, h.props.now, h.queries)
      return Stack(h, { gap: 3 }).children(
        DeleteAccount(h, box),
        problem !== null && Text(h).attr("role", "alert").children(problem),
        AsyncResult.isFailure(h.queries.status) &&
          Text(h, { tone: "quiet" }).children("Whether a deletion is already waiting couldn't be read.")
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
