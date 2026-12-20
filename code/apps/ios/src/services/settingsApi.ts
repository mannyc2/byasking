/**
 * The settings routes, as the API Worker answers them (`settingsRoutes.ts`):
 * the learner's preferences, personal tokens, their own Anthropic key, and
 * deleting the account. Each is read through a Query, so a write invalidates
 * the one it changed.
 */
import { Appearance, NudgeTime, type UpdateSettings } from "@tutor/core/capabilities/settings"
import { KeyStatus } from "@tutor/core/ports/KeyVault"
import { Instant } from "@tutor/core/views"
import { Agent } from "@tutor/domain"
import { accessScopes } from "@tutor/ui/account/logic"
import { Context, Effect, Layer, Redacted, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Query } from "effect/ui"
import { ApiFailed, get, jsonCall, send, voidCall } from "./api.ts"

/** The preferences the server keeps. A server that keeps fewer leaves the rest out. */
export const ServerSettings = Schema.Struct({
  timeZone: Schema.optional(Schema.String),
  nudgesEnabled: Schema.optional(Schema.Boolean),
  nudgeTime: Schema.optional(NudgeTime),
  appearance: Schema.optional(Appearance)
})
export type ServerSettings = typeof ServerSettings.Type

/** A personal token as the list shows it: never its secret, only how it ends. */
export const TokenInfo = Schema.Struct({
  tokenId: Schema.String,
  name: Schema.String,
  lastFour: Schema.String,
  scopes: Schema.Array(Schema.String),
  createdAt: Instant,
  lastUsedAt: Schema.NullOr(Instant)
})
export type TokenInfo = typeof TokenInfo.Type
export const TokenList = Schema.Struct({ tokens: Schema.Array(TokenInfo) })
export type TokenList = typeof TokenList.Type

/** A token just made. Its secret comes this once. */
export const Minted = Schema.Struct({ tokenId: Schema.String, lastFour: Schema.String, token: Schema.String })
export type Minted = typeof Minted.Type

/** What a new token may do: see, or see and record. */
export const TokenScope = Schema.Literals(["read", "write"])
export type TokenScope = typeof TokenScope.Type

/** The scopes the server takes for each. */
export const scopesOf = (scope: TokenScope) => (scope === "write" ? ["tutor:read", "tutor:write"] : ["tutor:read"])

/** The most a token is allowed to do, in the list's two words. */
export const scopeOf = ({ scopes }: Pick<TokenInfo, "scopes">): TokenScope =>
  scopes.includes("tutor:write") ? "write" : "read"

/** An agent let in through the consent page, with what it may do. */
export const GrantInfo = Schema.Struct({
  grantId: Schema.String,
  agent: Agent,
  host: Schema.String,
  scopes: Schema.Array(Schema.Literals(accessScopes)),
  lastUsedAt: Schema.NullOr(Instant)
})
export const GrantList = Schema.Struct({ grants: Schema.Array(GrantInfo) })
export type GrantList = typeof GrantList.Type

export { KeyStatus }

/** Whether the account is closing, and when it goes. */
export const AccountStatus = Schema.Struct({
  status: Schema.Literals(["active", "deleting"]),
  deleteAfter: Schema.NullOr(Instant)
})
export type AccountStatus = typeof AccountStatus.Type

type Call<A> = Effect.Effect<A, ApiFailed>

export class SettingsApi extends Context.Service<
  SettingsApi,
  {
    readonly settings: Call<ServerSettings>
    readonly saveSettings: (patch: UpdateSettings) => Call<ServerSettings>
    readonly tokens: Call<TokenList>
    readonly createToken: (token: { readonly name: string; readonly scope: TokenScope }) => Call<Minted>
    readonly revokeToken: (tokenId: string) => Call<void>
    readonly grants: Call<GrantList>
    readonly revokeGrant: (grantId: string) => Call<void>
    readonly keyStatus: Call<KeyStatus>
    readonly saveKey: (key: Redacted.Redacted<string>) => Call<KeyStatus>
    readonly removeKey: Call<void>
    readonly accountStatus: Call<AccountStatus>
    readonly deleteAccount: Call<AccountStatus>
    readonly undoDelete: Call<AccountStatus>
  }
>()("@tutor/ios/services/settingsApi") {
  static readonly layer = Layer.effect(
    SettingsApi,
    Effect.map(HttpClient.HttpClient, (http) => {
      const on = <A>(effect: Effect.Effect<A, ApiFailed, HttpClient.HttpClient>) =>
        Effect.provideService(effect, HttpClient.HttpClient, http)
      const id = encodeURIComponent
      return {
        settings: on(jsonCall(ServerSettings, get("/api/settings"))),
        saveSettings: (patch) => on(jsonCall(ServerSettings, send("PATCH", "/api/settings", patch))),
        tokens: on(jsonCall(TokenList, get("/api/tokens"))),
        createToken: ({ name, scope }) =>
          on(jsonCall(Minted, send("POST", "/api/tokens", { name, agent: "other", scopes: scopesOf(scope) }))),
        revokeToken: (tokenId) => on(voidCall(send("DELETE", `/api/tokens/${id(tokenId)}`))),
        grants: on(jsonCall(GrantList, get("/api/grants"))),
        revokeGrant: (grantId) => on(voidCall(send("DELETE", `/api/grants/${id(grantId)}`))),
        keyStatus: on(jsonCall(KeyStatus, get("/api/keys/anthropic"))),
        saveKey: (key) => on(jsonCall(KeyStatus, send("PUT", "/api/keys/anthropic", { key: Redacted.value(key) }))),
        removeKey: on(voidCall(send("DELETE", "/api/keys/anthropic"))),
        accountStatus: on(jsonCall(AccountStatus, get("/api/account/status"))),
        deleteAccount: on(jsonCall(AccountStatus, send("POST", "/api/account/delete", {}))),
        undoDelete: on(jsonCall(AccountStatus, send("POST", "/api/account/delete/undo", {})))
      }
    })
  )
}

const read = <A>(f: (api: SettingsApi["Service"]) => Call<A>) => Effect.map(SettingsApi, (api) => () => f(api))

export class GetSettings extends Query.Service<GetSettings>()("tutor/ios/GetSettings", {
  success: ServerSettings,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.settings))
}

export class GetTokens extends Query.Service<GetTokens>()("tutor/ios/GetTokens", {
  success: TokenList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.tokens))
}

export class GetGrants extends Query.Service<GetGrants>()("tutor/ios/GetGrants", {
  success: GrantList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.grants))
}

export class GetKeyStatus extends Query.Service<GetKeyStatus>()("tutor/ios/GetKeyStatus", {
  success: KeyStatus,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.keyStatus))
}

export class GetAccountStatus extends Query.Service<GetAccountStatus>()("tutor/ios/GetAccountStatus", {
  success: AccountStatus,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.accountStatus))
}

/** Every settings read, over the app's HttpClient. */
export const SettingsReadsLive = Layer.mergeAll(
  GetSettings.layer,
  GetTokens.layer,
  GetGrants.layer,
  GetKeyStatus.layer,
  GetAccountStatus.layer
).pipe(Layer.provideMerge(SettingsApi.layer))
