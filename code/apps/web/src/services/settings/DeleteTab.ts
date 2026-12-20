import { Stack, Text } from "@tutor/design-system/web"
import type { DeleteAccountState } from "@tutor/ui/account/logic"
import { DeleteAccount as DeleteAccountBox } from "@tutor/ui/account/web"
import { Instant } from "@tutor/core/views"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute, signInHref } from "../../routes.ts"
import { Account } from "../Account.ts"
import { LeaveFor } from "../browser.ts"
import { GetMe } from "../GetMe.ts"
import { GetAccountStatus, needsFreshSignIn } from "../SettingsApi.ts"
import { failedWords, isNotThereYet } from "./common.ts"
import { DeleteAccount, SettingsLive, UndoDelete } from "./commands.ts"

const DeleteMessage = UiSchema.TaggedEnum({
  PressedDelete: {},
  PressedConfirm: {},
  PressedCancel: {},
  PressedUndo: {},
  PressedSendLink: {},
  Scheduled: { purgeAt: Instant },
  Undone: {},
  NeedsSignIn: {},
  Failed: { error: Schema.String }
})

const Step = Schema.TaggedUnion({
  Idle: {},
  Confirming: {},
  StepUpRequired: {},
  Scheduled: { purgeAt: Instant },
  Undone: {}
})

/** After signing in again the learner comes back to this tab, to press delete once more. */
const backHere = signInHref(AppRoute.Settings.href({ search: { tab: "delete" } }))

/** Deleting the account, after a grace period it can be undone in. A stale sign-in asks for a fresh one first. */
export const DeleteTab = Html.component({
  name: "DeleteTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({ step: Step, error: Schema.NullOr(Schema.String), working: Schema.Boolean }),
  message: DeleteMessage,
  queries: {
    me: { query: GetMe, args: () => ({}) },
    status: { query: GetAccountStatus, args: () => ({}) }
  }
})
  .make({
    init: () => ({ step: Step.cases.Idle.make({}), error: null, working: false }),
    update: {
      PressedDelete: ($) => $.evolve({ step: Step.cases.Confirming.make({}), error: null }),
      PressedCancel: ($) => $.evolve({ step: Step.cases.Idle.make({}), error: null }),
      PressedConfirm: ($) =>
        $.model.working
          ? $.model
          : $.evolve({ working: true, error: null }).run(
              DeleteAccount.make().pipe(
                Command.match({
                  onSuccess: ({ purgeAt }) => DeleteMessage.Scheduled({ purgeAt }),
                  onFailure: (error) =>
                    needsFreshSignIn(error)
                      ? DeleteMessage.NeedsSignIn()
                      : DeleteMessage.Failed({ error: failedWords(error.status, "Your account") })
                })
              )
            ),
      PressedUndo: ($) =>
        $.model.working
          ? $.model
          : $.evolve({ working: true, error: null }).run(
              UndoDelete.make().pipe(
                Command.match({
                  onSuccess: () => DeleteMessage.Undone(),
                  onFailure: ({ status }) => DeleteMessage.Failed({ error: failedWords(status, "Your account") })
                })
              )
            ),
      PressedSendLink: ($) => $.run(LeaveFor.make({ to: backHere })),
      Scheduled: ($, { purgeAt }) => $.evolve({ step: Step.cases.Scheduled.make({ purgeAt }), working: false }),
      Undone: ($) => $.evolve({ step: Step.cases.Undone.make({}), working: false }),
      NeedsSignIn: ($) => $.evolve({ step: Step.cases.StepUpRequired.make({}), working: false }),
      Failed: ($, { error }) => $.evolve({ error, working: false })
    },
    view: (h, model) => {
      const { me, status } = h.queries
      const deletion = AsyncResult.isSuccess(status) ? status.value.deletion : null
      // A deletion already waiting shows as scheduled, wherever it was asked for.
      const state: DeleteAccountState =
        model.step._tag === "StepUpRequired"
          ? { _tag: "StepUpRequired", stepUp: { _tag: "Idle" } }
          : model.step._tag === "Idle" && deletion !== null
            ? { _tag: "Scheduled", purgeAt: deletion.purgeAt }
            : model.step
      const email = AsyncResult.isSuccess(me) ? (me.value.email ?? "") : ""
      return Stack(h, { gap: 3 }).children(
        DeleteAccountBox(h, {
          key: "delete",
          now: h.props.now,
          state,
          email,
          onDelete: DeleteMessage.PressedDelete(),
          onConfirm: DeleteMessage.PressedConfirm(),
          onCancel: DeleteMessage.PressedCancel(),
          onUndo: DeleteMessage.PressedUndo(),
          onSendLink: DeleteMessage.PressedSendLink()
        }),
        model.error !== null && Text(h).attr("role", "alert").children(model.error),
        AsyncResult.isFailure(status) &&
          !isNotThereYet(status.cause) &&
          Text(h, { tone: "quiet" }).children("Whether a deletion is already waiting couldn't be read.")
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetMe.layer.pipe(Layer.provide(Account.layerHttp)))))
