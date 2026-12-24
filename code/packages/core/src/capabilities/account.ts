import { Context, Effect, Layer, Option, Schema } from "effect"
import { defineContract, NoInput } from "@tutor/capability"
import { AccountGone, Declared } from "../declared.ts"
import { afterSignIn, CurrentVisitor, RecentSignIn } from "../signIn.ts"
import { Instant } from "../views.ts"

/** Where the account stands. One set to be deleted is kept until `deleteAfter`, and can be kept for good until then. */
export const AccountStatus = Schema.Struct({
  status: Schema.Literals(["active", "deleting"]),
  deleteAfter: Schema.NullOr(Instant)
})
export type AccountStatus = typeof AccountStatus.Type

/** How long a deletion waits, in days, so a learner who changes their mind can keep the account. */
export const DELETION_GRACE_DAYS = 7

/** The caller's own account. Each answers none once the account is gone. */
export class Account extends Context.Service<
  Account,
  {
    readonly status: Effect.Effect<Option.Option<AccountStatus>>
    readonly scheduleDeletion: Effect.Effect<Option.Option<AccountStatus>>
    readonly undoDeletion: Effect.Effect<Option.Option<AccountStatus>>
  }
>()("@tutor/core/capabilities/account") {}

export const getMe = defineContract("get_me", {
  description: "Who is signed in, for a page's header. A visitor who isn't gets a null, not a refusal.",
  scope: "tutor:read",
  input: NoInput,
  output: Schema.Struct({ email: Schema.NullOr(Schema.String) }),
  errors: [],
  annotations: { title: "Who is signed in", readOnly: true, idempotent: true },
  dependencies: [CurrentVisitor],
  http: { method: "GET", path: "/api/me" }
})

export const getAccountStatus = defineContract("get_account_status", {
  description: "Whether the account is active, or set to be deleted and when.",
  scope: "tutor:read",
  input: NoInput,
  output: AccountStatus,
  errors: [Declared.AccountGone],
  annotations: { title: "Account status", readOnly: true, idempotent: true },
  dependencies: [Account],
  http: { method: "GET", path: "/api/account/status" }
})

export const deleteAccount = defineContract("delete_account", {
  description: "Set the account to be deleted, with everything in it. It needs a recent sign-in, and can be undone.",
  scope: "tutor:manage",
  input: NoInput,
  output: AccountStatus,
  errors: [Declared.AccountGone, Declared.StepUpRequired],
  annotations: { title: "Delete the account", readOnly: false, destructive: true, idempotent: true },
  dependencies: [Account, RecentSignIn],
  http: { method: "POST", path: "/api/account/delete" }
})

export const undoAccountDeletion = defineContract("undo_account_deletion", {
  description: "Keep an account that was set to be deleted.",
  scope: "tutor:manage",
  input: NoInput,
  output: AccountStatus,
  errors: [Declared.AccountGone],
  annotations: { title: "Keep the account", readOnly: false, destructive: false, idempotent: true },
  dependencies: [Account],
  http: { method: "POST", path: "/api/account/delete/undo" }
})

const standing = (found: Effect.Effect<Option.Option<AccountStatus>>) =>
  Effect.flatMap(
    found,
    Option.match({ onNone: () => Effect.fail(new AccountGone({})), onSome: Effect.succeed<AccountStatus> })
  )

export const Accounts = Layer.mergeAll(
  getMe.layer(() =>
    Effect.map(
      CurrentVisitor.use(({ email }) => email),
      (email) => ({ email: Option.getOrNull(email) })
    )
  ),
  getAccountStatus.layer(() => Account.use((account) => standing(account.status))),
  deleteAccount.layer(() => afterSignIn("delete")(Account.use((account) => standing(account.scheduleDeletion)))),
  undoAccountDeletion.layer(() => Account.use((account) => standing(account.undoDeletion)))
)
