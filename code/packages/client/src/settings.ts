/** Settings' writes: each makes the read it changed out of date. */
import { Layer } from "effect"
import { apiCommand } from "./api.ts"
import {
  GetAccountStatus,
  GetAgents,
  GetGrants,
  GetKeyStatus,
  GetSettings,
  GetTokens,
  SettingsReadsLive
} from "./reads.ts"

/** Sends only what changed. `switch`, so the last change is the one the server ends up with. */
export class SaveSettings extends apiCommand<SaveSettings>()("manage", "update_settings", {
  mode: "switch",
  invalidates: () => [GetSettings]
}) {}
/** Makes a token. Its answer is the one time the secret is shown. */
export class CreateToken extends apiCommand<CreateToken>()("manage", "create_token", {
  mode: "queue",
  invalidates: () => [GetTokens, GetAgents]
}) {}
export class RevokeToken extends apiCommand<RevokeToken>()("manage", "revoke_token", {
  mode: "queue",
  invalidates: () => [GetTokens, GetAgents]
}) {}
export class RevokeGrant extends apiCommand<RevokeGrant>()("manage", "revoke_grant", {
  mode: "queue",
  invalidates: () => [GetGrants, GetAgents]
}) {}
export class SaveKey extends apiCommand<SaveKey>()("manage", "save_key", {
  mode: "switch",
  invalidates: () => [GetKeyStatus]
}) {}
export class RemoveKey extends apiCommand<RemoveKey>()("manage", "delete_key", {
  mode: "switch",
  invalidates: () => [GetKeyStatus]
}) {}
export class DeleteAccount extends apiCommand<DeleteAccount>()("manage", "delete_account", {
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {}
export class UndoDelete extends apiCommand<UndoDelete>()("manage", "undo_account_deletion", {
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {}

export const SettingsWritesLive = Layer.mergeAll(
  SaveSettings.layer,
  CreateToken.layer,
  RevokeToken.layer,
  RevokeGrant.layer,
  SaveKey.layer,
  RemoveKey.layer,
  DeleteAccount.layer,
  UndoDelete.layer
)

/** Every settings read and write. */
export const SettingsLive = SettingsWritesLive.pipe(Layer.provideMerge(SettingsReadsLive))
