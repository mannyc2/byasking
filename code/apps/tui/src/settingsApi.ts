/** The learner's settings, tokens, key and account, as the server's settings routes have them. */
import { Context, Effect, Layer, Redacted, Schema } from "effect"
import { HttpClient } from "effect/http"
import { LearnerPreferences, type UpdateSettings } from "@tutor/core/capabilities/settings"
import { KeyStatus } from "@tutor/core/ports/KeyVault"
import { Agent } from "@tutor/domain"
import type { ApiFailed } from "./http.ts"
import { get, id, jsonCall, send, voidCall } from "./http.ts"

/** A personal token as the list shows it: never its secret, only its last four characters. */
export const TokenInfo = Schema.Struct({
  tokenId: Schema.String,
  name: Schema.String,
  agent: Agent,
  lastFour: Schema.String,
  scopes: Schema.Array(Schema.String),
  createdAt: Schema.DateTimeUtcFromString,
  expiresAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  lastUsedAt: Schema.NullOr(Schema.DateTimeUtcFromString)
})
export type TokenInfo = typeof TokenInfo.Type

const Minted = Schema.Struct({ token: Schema.RedactedFromValue(Schema.String) })

export const AccountStatus = Schema.Struct({
  status: Schema.Literals(["active", "deleting"]),
  deleteAfter: Schema.NullOr(Schema.DateTimeUtcFromString)
})
export type AccountStatus = typeof AccountStatus.Type

type Call<A> = Effect.Effect<A, ApiFailed>

export class SettingsApi extends Context.Service<
  SettingsApi,
  {
    readonly settings: Call<LearnerPreferences>
    readonly saveSettings: (patch: UpdateSettings) => Call<LearnerPreferences>
    readonly tokens: Call<ReadonlyArray<TokenInfo>>
    /** The new token's secret, which comes this once. */
    readonly createToken: (token: {
      readonly name: string
      readonly records: boolean
    }) => Call<Redacted.Redacted<string>>
    readonly revokeToken: (tokenId: string) => Call<void>
    readonly keyStatus: Call<KeyStatus>
    readonly saveKey: (key: Redacted.Redacted<string>) => Call<KeyStatus>
    readonly removeKey: Call<void>
    readonly accountStatus: Call<AccountStatus>
    readonly deleteAccount: Call<AccountStatus>
    readonly undoDelete: Call<AccountStatus>
  }
>()("@tutor/tui/settingsApi") {
  static readonly layerHttp = Layer.effect(
    SettingsApi,
    Effect.map(HttpClient.HttpClient, (http) => {
      const on = <A>(effect: Effect.Effect<A, ApiFailed, HttpClient.HttpClient>) =>
        Effect.provideService(effect, HttpClient.HttpClient, http)
      const Tokens = Schema.Struct({ tokens: Schema.Array(TokenInfo) })
      const Settings = Schema.toCodecJson(LearnerPreferences)
      const Key = Schema.toCodecJson(KeyStatus)
      return {
        settings: on(jsonCall(Settings, get("/api/settings"))),
        saveSettings: (patch) => on(jsonCall(Settings, send("PATCH", "/api/settings", patch))),
        tokens: on(Effect.map(jsonCall(Tokens, get("/api/tokens")), ({ tokens }) => tokens)),
        createToken: ({ name, records }) => {
          const scopes = records ? ["tutor:read", "tutor:write"] : ["tutor:read"]
          return on(Effect.map(jsonCall(Minted, send("POST", "/api/tokens", { name, scopes })), ({ token }) => token))
        },
        revokeToken: (tokenId) => on(voidCall(send("DELETE", `/api/tokens/${id(tokenId)}`))),
        keyStatus: on(jsonCall(Key, get("/api/keys/anthropic"))),
        saveKey: (key) => on(jsonCall(Key, send("PUT", "/api/keys/anthropic", { key: Redacted.value(key) }))),
        removeKey: on(voidCall(send("DELETE", "/api/keys/anthropic"))),
        accountStatus: on(jsonCall(AccountStatus, get("/api/account/status"))),
        deleteAccount: on(jsonCall(AccountStatus, send("POST", "/api/account/delete"))),
        undoDelete: on(jsonCall(AccountStatus, send("POST", "/api/account/delete/undo")))
      }
    })
  )
}
