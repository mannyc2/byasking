import { Instant } from "@tutor/core/views"
import { Effect, Layer, Schema } from "effect"
import { Command } from "effect/ui"
import { ApiFailed } from "../apiClient.ts"
import { GetMe } from "../GetMe.ts"
import {
  GetAccountStatus,
  GetGrants,
  GetKeyStatus,
  GetSettings,
  GetTokens,
  KeyStatus,
  NewToken,
  ServerSettings,
  SettingsApi,
  SettingsReadsLive,
  TokenScope
} from "../SettingsApi.ts"

/** Settings the server keeps: the name, the time zone and the nudges. Each save sends only what changed. */
export class SaveSettings extends Command.Service<SaveSettings>()("tutor/web/SaveSettings", {
  args: ServerSettings.fields,
  success: ServerSettings,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetSettings, GetMe]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => (patch) => api.saveSettings(patch)))
}

export class CreateToken extends Command.Service<CreateToken>()("tutor/web/CreateToken", {
  args: { name: Schema.String, scope: TokenScope },
  success: NewToken,
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetTokens]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => (token) => api.createToken(token)))
}

export class RevokeToken extends Command.Service<RevokeToken>()("tutor/web/RevokeToken", {
  args: { tokenId: Schema.String },
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetTokens]
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      SettingsApi,
      (api) =>
        ({ tokenId }) =>
          api.revokeToken(tokenId)
    )
  )
}

export class RevokeGrant extends Command.Service<RevokeGrant>()("tutor/web/RevokeGrant", {
  args: { grantId: Schema.String },
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetGrants]
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      SettingsApi,
      (api) =>
        ({ grantId }) =>
          api.revokeGrant(grantId)
    )
  )
}

export class SaveKey extends Command.Service<SaveKey>()("tutor/web/SaveKey", {
  args: { key: Schema.Redacted(Schema.String) },
  success: KeyStatus,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetKeyStatus]
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      SettingsApi,
      (api) =>
        ({ key }) =>
          api.saveKey(key)
    )
  )
}

export class RemoveKey extends Command.Service<RemoveKey>()("tutor/web/RemoveKey", {
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetKeyStatus]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => () => api.removeKey))
}

export class DeleteAccount extends Command.Service<DeleteAccount>()("tutor/web/DeleteAccount", {
  success: Schema.Struct({ purgeAt: Instant }),
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => () => api.deleteAccount))
}

export class UndoDelete extends Command.Service<UndoDelete>()("tutor/web/UndoDelete", {
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => () => api.undoDelete))
}

/** Every settings read and write, over the app's HttpClient. */
export const SettingsLive = Layer.mergeAll(
  SaveSettings.layer,
  CreateToken.layer,
  RevokeToken.layer,
  RevokeGrant.layer,
  SaveKey.layer,
  RemoveKey.layer,
  DeleteAccount.layer,
  UndoDelete.layer
).pipe(Layer.provideMerge(SettingsReadsLive))
