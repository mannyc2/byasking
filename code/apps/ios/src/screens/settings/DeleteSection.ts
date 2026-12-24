/**
 * Deleting the account. iOS asks first, in its own alert, with what goes and
 * until when it can be cancelled, and a sign-in that's too old is renewed
 * with a code first. Once it's scheduled the learner stays
 * signed in, as on the web: this section says the day it goes, with Cancel
 * deletion until then.
 */
import { Native } from "@effect/ui-native"
import { Alert } from "@effect/ui-native/kit"
import { DeleteMessage, deleteLogic, deleteParts } from "@tutor/client/settingsDelete"
import { DELETION_GRACE_DAYS } from "@tutor/core/capabilities/account"
import { Text } from "@tutor/design-system/native"
import { timeWords } from "@tutor/design-system/options"
import { consequences } from "@tutor/ui/account/logic"
import { DeleteAccount } from "@tutor/ui/account/native"
import { GetMe } from "@tutor/client/reads"
import { DateTime, Layer, Result } from "effect"
import { Command, Component } from "effect/ui"
import { SettingsLive } from "../../services/settings.ts"
import { FreshSignIn, host, Loaded } from "./common.ts"

const alertMessage = (now: DateTime.Zoned) => {
  const lastDay = timeWords({ at: DateTime.add(now, { days: DELETION_GRACE_DAYS }), now, form: "date" })
  return `${consequences.join(". ")}. You can cancel here until ${lastDay}.`
}

const confirm = (now: DateTime.Zoned) =>
  Alert.Alert.make({
    title: "Delete your account?",
    message: alertMessage(now),
    buttons: [
      { id: "cancel", text: "Cancel", style: "cancel" },
      { id: "delete", text: "Delete account", style: "destructive" }
    ]
  }).pipe(
    Command.map((pressed) =>
      Result.getOrUndefined(pressed) === "delete" ? DeleteMessage.PressedConfirm() : DeleteMessage.PressedCancel()
    )
  )

export const DeleteSection = Native.component(deleteLogic(host))
  .make({
    update: { PressedDelete: ($) => ($.model.working ? $.model : $.run(confirm($.props.now))) },
    view: (h, model) => {
      // Either way it's back to the start: a fresh sign-in doesn't delete anything until the learner asks again.
      const back = DeleteMessage.PressedCancel()
      if (model.step._tag === "StepUpRequired") {
        return FreshSignIn(h, { doing: "Deleting your account", onSignedIn: back, onCancel: back })
      }
      return Loaded(
        h,
        h.queries.status,
        { what: "your account", tab: "delete", onRetry: DeleteMessage.PressedRetry() },
        () => {
          const { box } = deleteParts(model, h.props.now, h.queries)
          // iOS's alert asks, so the in-page dialog never opens.
          const asking = box.state._tag === "Confirming"
          return h.view.children(
            DeleteAccount(h, { ...box, state: asking ? { _tag: "Idle" } : box.state }),
            asking &&
              model.working &&
              Text(h, { tone: "quiet" }).prop("role", "status").children("Deleting your account"),
            model.error !== null && Text(h).prop("role", "alert").children(model.error)
          )
        }
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetMe.layer)))
