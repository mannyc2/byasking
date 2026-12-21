import { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import type { DeleteAccountState } from "@tutor/ui/account/logic"
import { DeleteAccount as DeleteAccountBox } from "@tutor/ui/account/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetMe } from "../../queries.ts"
import { DeleteAccount, GetAccountStatus, GetSite, UndoDelete } from "../../settings.ts"
import { AccountStatus } from "../../settingsApi.ts"
import { Problem } from "../parts.ts"
import { failedWords, Loaded } from "./common.ts"

const Message = UiSchema.TaggedEnum({
  PressedDelete: {},
  PressedConfirm: {},
  PressedCancel: {},
  PressedUndo: {},
  Answered: { account: AccountStatus },
  Failed: { error: Schema.String },
  PressedRetry: {}
})

/** The server keeps a deleted account this long before it's gone, and a fresh sign-in can cancel it until then. */
const GRACE_DAYS = 7

const ReadAgain = Command.make("ReadAccountAgain", {}, () => Effect.as(GetAccountStatus.invalidate(), Component.noop))

/** Deleting the account, after a grace period it can be undone in. Asking for it needs the website's fresh sign-in. */
export const DeleteTab = OpenTui.component({
  name: "DeleteTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    confirming: Schema.Boolean,
    undone: Schema.Boolean,
    error: Schema.NullOr(Schema.String),
    working: Schema.Boolean
  }),
  message: Message,
  queries: {
    me: { query: GetMe, args: () => ({}) },
    account: { query: GetAccountStatus, args: () => ({}) },
    site: { query: GetSite, args: () => ({}) }
  }
}).make({
  init: () => ({ confirming: false, undone: false, error: null, working: false }),
  update: {
    PressedDelete: ($) => $.evolve({ confirming: true, undone: false, error: null }),
    PressedCancel: ($) => $.evolve({ confirming: false }),
    PressedConfirm: ($) => {
      const { site } = $.queries
      if ($.model.working) return $.model
      return $.evolve({ confirming: false, working: true, error: null }).run(
        DeleteAccount.make().pipe(
          Command.match({
            onSuccess: (account) => Message.Answered({ account }),
            onFailure: (error) =>
              Message.Failed({ error: failedWords(error, { what: "The deletion", tab: "delete", site }) })
          })
        )
      )
    },
    PressedUndo: ($) => {
      const { site } = $.queries
      if ($.model.working) return $.model
      return $.evolve({ working: true, error: null }).run(
        UndoDelete.make().pipe(
          Command.match({
            onSuccess: (account) => Message.Answered({ account }),
            onFailure: (error) =>
              Message.Failed({ error: failedWords(error, { what: "Cancelling", tab: "delete", site }) })
          })
        )
      )
    },
    Answered: ($, { account }) => $.evolve({ working: false, undone: account.status === "active" }),
    Failed: ($, { error }) => $.evolve({ error, working: false }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) =>
    Loaded(h, h.queries.account, { what: "your account", onRetry: Message.PressedRetry() }, ({ deleteAfter }) => {
      // A deletion already waiting shows as scheduled, wherever it was asked for.
      const state: DeleteAccountState =
        deleteAfter !== null
          ? { _tag: "Scheduled", purgeAt: deleteAfter }
          : model.confirming
            ? { _tag: "Confirming" }
            : model.undone
              ? { _tag: "Undone" }
              : { _tag: "Idle" }
      return Stack(h, { gap: 4 }).children(
        DeleteAccountBox(h, {
          key: "delete",
          now: h.props.now,
          state,
          graceDays: GRACE_DAYS,
          email: Option.getOrUndefined(AsyncResult.value(h.queries.me))?.email ?? "",
          onDelete: Message.PressedDelete(),
          onConfirm: Message.PressedConfirm(),
          onCancel: Message.PressedCancel(),
          onUndo: Message.PressedUndo(),
          onSendLink: Message.PressedCancel()
        }),
        Problem(h, model.error)
      )
    })
})
