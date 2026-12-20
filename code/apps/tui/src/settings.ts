/** What the settings tabs read and change. */
import { Effect, Layer, Schema } from "effect"
import { Command, Query } from "effect/ui"
import { LearnerPreferences, UpdateSettings } from "@tutor/core/capabilities/settings"
import { KeyStatus } from "@tutor/core/ports/KeyVault"
import { Server } from "./config.ts"
import { ApiFailed } from "./http.ts"
import { GetAgents } from "./queries.ts"
import { AccountStatus, SettingsApi, TokenInfo } from "./settingsApi.ts"

const api = <A>(f: (api: SettingsApi["Service"]) => A) => Effect.map(SettingsApi, f)

/** The website's address, for what only a browser's fresh sign-in may do. */
export class GetSite extends Query.Service<GetSite>()("tutor/tui/GetSite", {
  success: Schema.String,
  staleTime: "1 day"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ origin }) =>
        () =>
          Effect.succeed(origin)
    )
  )
}

export class GetSettings extends Query.Service<GetSettings>()("tutor/tui/GetSettings", {
  success: LearnerPreferences,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ settings }) =>
        () =>
          settings
    )
  )
}

export class GetTokens extends Query.Service<GetTokens>()("tutor/tui/GetTokens", {
  success: Schema.Array(TokenInfo),
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ tokens }) =>
        () =>
          tokens
    )
  )
}

export class GetKeyStatus extends Query.Service<GetKeyStatus>()("tutor/tui/GetKeyStatus", {
  success: KeyStatus,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ keyStatus }) =>
        () =>
          keyStatus
    )
  )
}

export class GetAccountStatus extends Query.Service<GetAccountStatus>()("tutor/tui/GetAccountStatus", {
  success: AccountStatus,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ accountStatus }) =>
        () =>
          accountStatus
    )
  )
}

/** Sends only what changed. `switch`, so the last change is the one the server ends up with. */
export class SaveSettings extends Command.Service<SaveSettings>()("tutor/tui/SaveSettings", {
  args: UpdateSettings.fields,
  success: LearnerPreferences,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetSettings]
}) {
  static readonly layer = this.toLayer(api(({ saveSettings }) => saveSettings))
}

export class CreateToken extends Command.Service<CreateToken>()("tutor/tui/CreateToken", {
  args: { name: Schema.String, records: Schema.Boolean },
  success: Schema.Redacted(Schema.String),
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetTokens, GetAgents]
}) {
  static readonly layer = this.toLayer(api(({ createToken }) => createToken))
}

export class RevokeToken extends Command.Service<RevokeToken>()("tutor/tui/RevokeToken", {
  args: { tokenId: Schema.String },
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetTokens, GetAgents]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ revokeToken }) =>
        ({ tokenId }) =>
          revokeToken(tokenId)
    )
  )
}

export class SaveKey extends Command.Service<SaveKey>()("tutor/tui/SaveKey", {
  args: { key: Schema.Redacted(Schema.String) },
  success: KeyStatus,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetKeyStatus]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ saveKey }) =>
        ({ key }) =>
          saveKey(key)
    )
  )
}

export class RemoveKey extends Command.Service<RemoveKey>()("tutor/tui/RemoveKey", {
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetKeyStatus]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ removeKey }) =>
        () =>
          removeKey
    )
  )
}

export class DeleteAccount extends Command.Service<DeleteAccount>()("tutor/tui/DeleteAccount", {
  success: AccountStatus,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ deleteAccount }) =>
        () =>
          deleteAccount
    )
  )
}

export class UndoDelete extends Command.Service<UndoDelete>()("tutor/tui/UndoDelete", {
  success: AccountStatus,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ undoDelete }) =>
        () =>
          undoDelete
    )
  )
}

export const SettingsLive = Layer.mergeAll(
  GetSite.layer,
  GetSettings.layer,
  GetTokens.layer,
  GetKeyStatus.layer,
  GetAccountStatus.layer,
  SaveSettings.layer,
  CreateToken.layer,
  RevokeToken.layer,
  SaveKey.layer,
  RemoveKey.layer,
  DeleteAccount.layer,
  UndoDelete.layer
)
