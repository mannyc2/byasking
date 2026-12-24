/** Deleting the account. All but the view. */
import { type AccountStatus, DELETION_GRACE_DAYS } from "@tutor/core/capabilities/account"
import { Instant } from "@tutor/core/views"
import { type DeleteAccountState } from "@tutor/ui/account/logic"
import { DateTime, Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetAccountStatus, GetMe } from "./reads.ts"
import { DeleteAccount, UndoDelete } from "./settings.ts"
import { type SettingsHost, settingsProps } from "./settingsHost.ts"
import type { SignedInAs } from "./settingsAccount.ts"

export const DeleteMessage = UiSchema.TaggedEnum({
  PressedDelete: {},
  PressedConfirm: {},
  PressedCancel: {},
  PressedUndo: {},
  PressedSendLink: {},
  Scheduled: { purgeAt: Schema.NullOr(Instant) },
  Undone: {},
  NeedsSignIn: {},
  Failed: { error: Schema.String },
  PressedRetry: {}
})
const Step = Schema.TaggedUnion({
  Idle: {},
  Confirming: {},
  StepUpRequired: {},
  Scheduled: { purgeAt: Instant },
  Undone: {}
})
const DeleteModel = Schema.Struct({ step: Step, error: Schema.NullOr(Schema.String), working: Schema.Boolean })

const ReadAccount = Command.make("ReadAccountAgain", {}, () =>
  Effect.as(Effect.all([GetAccountStatus.invalidate(), GetMe.invalidate()]), Component.noop)
)

/** When a deletion that is waiting goes through, or null when none is. */
const purgeOf = ({ deleteAfter, status }: AccountStatus) => (status === "deleting" ? deleteAfter : null)

/**
 * Deleting the account, after a grace period it can be undone in. A stale sign-in asks for a fresh one first: each host
 * handles `PressedSendLink` with its own way to one.
 */
export const deleteLogic = (host: SettingsHost) =>
  Component.define({
    name: "DeleteSection",
    props: settingsProps,
    model: DeleteModel,
    message: DeleteMessage,
    queries: { me: { query: GetMe, args: () => ({}) }, status: { query: GetAccountStatus, args: () => ({}) } }
  }).logic({
    init: () => ({ step: Step.cases.Idle.make({}), error: null, working: false }),
    update: {
      PressedDelete: ($) =>
        $.model.working ? $.model : $.evolve({ step: Step.cases.Confirming.make({}), error: null }),
      PressedCancel: ($) => $.evolve({ step: Step.cases.Idle.make({}), error: null }),
      PressedConfirm: ($) => {
        const { site } = $.props
        if ($.model.working) return $.model
        return $.evolve({ working: true, error: null }).run(
          DeleteAccount.make().pipe(
            Command.match({
              onSuccess: (standing) => DeleteMessage.Scheduled({ purgeAt: purgeOf(standing) }),
              onFailure: (error) =>
                host.stale(error)
                  ? DeleteMessage.NeedsSignIn()
                  : DeleteMessage.Failed({
                      error: host.failed(error, { tab: "data", said: "Nothing was deleted. Try again.", site })
                    })
            })
          )
        )
      },
      PressedUndo: ($) => {
        const { site } = $.props
        if ($.model.working) return $.model
        return $.evolve({ working: true, error: null }).run(
          UndoDelete.make().pipe(
            Command.match({
              onSuccess: () => DeleteMessage.Undone(),
              onFailure: (error) =>
                DeleteMessage.Failed({
                  error: host.failed(error, {
                    tab: "data",
                    said: "Your account is still set to be deleted. Try again.",
                    site
                  })
                })
            })
          )
        )
      },
      PressedSendLink: ($) => $.model,
      Scheduled: ($, { purgeAt }) =>
        $.evolve({
          step: purgeAt === null ? Step.cases.Idle.make({}) : Step.cases.Scheduled.make({ purgeAt }),
          working: false
        }),
      Undone: ($) => $.evolve({ step: Step.cases.Undone.make({}), working: false }),
      NeedsSignIn: ($) => $.evolve({ step: Step.cases.StepUpRequired.make({}), working: false }),
      Failed: ($, { error }) => $.evolve({ error, working: false }),
      PressedRetry: ($) => $.run(ReadAccount.make())
    }
  })

export const deleteParts = (
  { error, step, working }: typeof DeleteModel.Type,
  now: DateTime.Zoned,
  queries: {
    readonly me: AsyncResult.AsyncResult<SignedInAs, unknown>
    readonly status: AsyncResult.AsyncResult<AccountStatus, unknown>
  }
) => {
  const standing = Option.getOrUndefined(AsyncResult.value(queries.status))
  const purgeAt = standing === undefined ? null : purgeOf(standing)
  // A deletion already waiting shows as scheduled, wherever it was asked for.
  const state: DeleteAccountState =
    step._tag === "StepUpRequired"
      ? { _tag: "StepUpRequired", stepUp: { _tag: "Idle" } }
      : step._tag === "Idle" && purgeAt !== null
        ? { _tag: "Scheduled", purgeAt }
        : step
  // While the dialog is open, what went wrong is said in it.
  const asking = step._tag === "Confirming"
  return {
    /** What went wrong, when no dialog is open to say it. */
    problem: asking ? null : error,
    box: {
      key: "delete",
      now,
      state,
      email: Option.getOrUndefined(AsyncResult.value(queries.me))?.email ?? "",
      graceDays: DELETION_GRACE_DAYS,
      working,
      error: asking ? (error ?? undefined) : undefined,
      onDelete: DeleteMessage.PressedDelete(),
      onConfirm: DeleteMessage.PressedConfirm(),
      onCancel: DeleteMessage.PressedCancel(),
      onUndo: DeleteMessage.PressedUndo(),
      onSendLink: DeleteMessage.PressedSendLink()
    }
  }
}
