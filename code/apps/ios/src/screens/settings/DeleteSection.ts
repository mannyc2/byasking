/**
 * Deleting the account. iOS asks first, in its own alert, with what goes and
 * until when it can be cancelled. Once it's scheduled the phone signs out;
 * signing in again before the day it goes shows Cancel deletion here.
 */
import { Native } from "@effect/ui-native"
import { Alert } from "@effect/ui-native/kit"
import { Text } from "@tutor/design-system/native"
import { timeWords } from "@tutor/design-system/options"
import { consequences, type DeleteAccountState } from "@tutor/ui/account/logic"
import { DeleteAccount as DeleteAccountView } from "@tutor/ui/account/native"
import { DateTime, Effect, Layer, Result, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetMe } from "../../services/queries.ts"
import { DeleteAccount, SettingsLive, UndoDelete } from "../../services/settings.ts"
import { type AccountStatus, GetAccountStatus } from "../../services/settingsApi.ts"
import { RequestLink, SignOut } from "../../services/signIn.ts"
import { failedWords, Loaded, needsFreshSignIn } from "./common.ts"

/** Days between confirming and the account being gone, as the API Worker waits them. */
const GRACE_DAYS = 7

const ReadAgain = Command.make("ReadAccountAgain", {}, () =>
  Effect.as(Effect.all([GetAccountStatus.invalidate(), GetMe.invalidate()]), Component.noop)
)

const StepUp = Schema.TaggedUnion({ Idle: {}, Sending: {}, Sent: {}, Failed: { message: Schema.String } })

const DeleteMessage = UiSchema.TaggedEnum({
  PressedDelete: {},
  Answered: { confirmed: Schema.Boolean },
  Scheduled: {},
  Refused: { status: Schema.Int },
  PressedSendLink: {},
  LinkSent: { stepUp: StepUp },
  PressedCancel: {},
  PressedUndo: {},
  Undone: {},
  PressedRetry: {}
})

/** What the section shows over what the server says, while the learner is acting on it. */
const Local = Schema.TaggedUnion({
  Server: {},
  Deleting: {},
  StepUp: { stepUp: StepUp },
  Undone: {},
  Failed: { message: Schema.String }
})
type Local = typeof Local.Type

const alertMessage = (now: DateTime.Zoned) => {
  const lastDay = timeWords({ at: DateTime.add(now, { days: GRACE_DAYS }), now, form: "date" })
  return `${consequences.join(". ")}. You can cancel until ${lastDay} by signing in again. This iPhone signs out now.`
}

const confirm = (now: DateTime.Zoned) =>
  Alert.Alert.make({
    title: "Delete your account?",
    message: alertMessage(now),
    buttons: [
      { id: "cancel", text: "Cancel", style: "cancel" },
      { id: "delete", text: "Delete account", style: "destructive" }
    ]
  }).pipe(Command.map((pressed) => DeleteMessage.Answered({ confirmed: Result.getOrUndefined(pressed) === "delete" })))

const stateOf = (local: Local, { deleteAfter, status }: AccountStatus, now: DateTime.Zoned): DeleteAccountState => {
  switch (local._tag) {
    case "StepUp":
      return { _tag: "StepUpRequired", stepUp: local.stepUp }
    case "Undone":
      return { _tag: "Undone" }
    default:
      return status === "deleting" ? { _tag: "Scheduled", purgeAt: deleteAfter ?? now } : { _tag: "Idle" }
  }
}

export const DeleteSection = Native.component({
  name: "DeleteSection",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Local,
  message: DeleteMessage,
  queries: {
    status: { query: GetAccountStatus, args: () => ({}) },
    me: { query: GetMe, args: () => ({}) }
  }
})
  .make({
    init: () => Local.cases.Server.make({}),
    update: {
      PressedDelete: ($) => ($.model._tag === "Deleting" ? $.model : $.run(confirm($.props.now))),
      Answered: ($, { confirmed }) =>
        confirmed
          ? $.set(Local.cases.Deleting.make({})).run(
              DeleteAccount.make().pipe(
                Command.match({
                  onSuccess: () => DeleteMessage.Scheduled(),
                  onFailure: ({ status }) => DeleteMessage.Refused({ status })
                })
              )
            )
          : $.model,
      // Scheduled: the phone lets go of the account, and the app opens sign-in.
      Scheduled: ($) => $.set(Local.cases.Server.make({})).run(SignOut.make().pipe(Command.asNoop)),
      Refused: ($, { status }) =>
        needsFreshSignIn(status)
          ? Local.cases.StepUp.make({ stepUp: StepUp.cases.Idle.make({}) })
          : Local.cases.Failed.make({ message: failedWords(status, "Deleting your account") }),
      PressedSendLink: ($) => {
        const { me } = $.queries
        if (!AsyncResult.isSuccess(me) || me.value.email === null) return $.model
        return $.set(Local.cases.StepUp.make({ stepUp: StepUp.cases.Sending.make({}) })).run(
          RequestLink.make({ email: me.value.email }).pipe(
            Command.map((outcome) =>
              DeleteMessage.LinkSent({
                stepUp:
                  outcome._tag === "Sent"
                    ? StepUp.cases.Sent.make({})
                    : StepUp.cases.Failed.make({
                        message: outcome._tag === "Failed" ? outcome.message : "Wait a minute, then send another."
                      })
              })
            )
          )
        )
      },
      LinkSent: ($, { stepUp }) => Local.cases.StepUp.make({ stepUp }),
      PressedCancel: () => Local.cases.Server.make({}),
      PressedUndo: ($) =>
        $.run(
          UndoDelete.make().pipe(
            Command.match({
              onSuccess: () => DeleteMessage.Undone(),
              onFailure: ({ status }) => DeleteMessage.Refused({ status })
            })
          )
        ),
      Undone: () => Local.cases.Undone.make({}),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, local) => {
      const { me, status } = h.queries
      const { now } = h.props
      return Loaded(
        h,
        status,
        {
          what: "your account",
          tab: "delete",
          onRetry: DeleteMessage.PressedRetry(),
          missing: "Deleting your account"
        },
        (account) =>
          h.view.children(
            DeleteAccountView(h, {
              key: "delete",
              now,
              state: stateOf(local, account, now),
              email: AsyncResult.isSuccess(me) ? (me.value.email ?? "") : "",
              graceDays: GRACE_DAYS,
              onDelete: DeleteMessage.PressedDelete(),
              // iOS's alert asks; the in-page dialog never opens, so its buttons send nothing.
              onConfirm: DeleteMessage.PressedDelete(),
              onCancel: DeleteMessage.PressedCancel(),
              onUndo: DeleteMessage.PressedUndo(),
              onSendLink: DeleteMessage.PressedSendLink()
            }),
            local._tag === "Deleting" &&
              Text(h, { tone: "quiet" }).prop("role", "status").children("Deleting your account"),
            local._tag === "Failed" && Text(h).prop("role", "alert").children(local.message)
          )
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetMe.layer, SignOut.layer, RequestLink.layer)))
