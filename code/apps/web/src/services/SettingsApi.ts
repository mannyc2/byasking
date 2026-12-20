import { Instant } from "@tutor/core/views"
import { Agent } from "@tutor/domain"
import { accessScopes } from "@tutor/ui/account/logic"
import { Context, Effect, Layer, Redacted, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Query } from "effect/ui"
import { ApiFailed } from "./apiClient.ts"
import { get, jsonCall, send, voidCall } from "./http.ts"

/**
 * What the web app expects of the settings routes that Wave 3's lifecycle lane adds. Until a route is on the server,
 * it answers 404 and each tab says so (`isNotThereYet`), while the rest of Settings works as before.
 */

/** The settings the server keeps. Each is left out until it's set. */
export const ServerSettings = Schema.Struct({
  name: Schema.optional(Schema.String),
  timeZone: Schema.optional(Schema.NullOr(Schema.String)),
  nudgesEnabled: Schema.optional(Schema.Boolean),
  nudgeTime: Schema.optional(Schema.String),
  nudgeChannel: Schema.optional(Schema.Literals(["email", "push"]))
})
export type ServerSettings = typeof ServerSettings.Type

export const TokenScope = Schema.Literals(["read", "write"])

/** A personal token as the list shows it: never its secret, only its last four characters. */
export const TokenInfo = Schema.Struct({
  tokenId: Schema.String,
  name: Schema.String,
  lastFour: Schema.String,
  scope: TokenScope,
  createdAt: Instant,
  lastUsedAt: Schema.NullOr(Instant)
})
export const TokenList = Schema.Struct({ tokens: Schema.Array(TokenInfo) })
export type TokenList = typeof TokenList.Type

/** A token just made. Its secret comes this once. */
export const NewToken = Schema.Struct({ tokenId: Schema.String, secret: Schema.String, lastFour: Schema.String })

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

/** Whether a key is saved. The key itself never comes back. */
export const KeyStatus = Schema.Struct({
  configured: Schema.Boolean,
  lastFour: Schema.NullOr(Schema.String),
  updatedAt: Schema.NullOr(Instant)
})
export type KeyStatus = typeof KeyStatus.Type

/** A deletion waiting out its grace period, or none. */
export const AccountStatus = Schema.Struct({ deletion: Schema.NullOr(Schema.Struct({ purgeAt: Instant })) })
export type AccountStatus = typeof AccountStatus.Type

const Scheduled = Schema.Struct({ purgeAt: Instant })

/** A write the server needs a sign-in from the last few minutes for answers 403. */
export const needsFreshSignIn = ({ status }: ApiFailed) => status === 403

type Call<A> = Effect.Effect<A, ApiFailed>

export class SettingsApi extends Context.Service<
  SettingsApi,
  {
    readonly settings: Call<ServerSettings>
    readonly saveSettings: (patch: ServerSettings) => Call<ServerSettings>
    readonly tokens: Call<TokenList>
    readonly createToken: (token: {
      readonly name: string
      readonly scope: "read" | "write"
    }) => Call<typeof NewToken.Type>
    readonly revokeToken: (tokenId: string) => Call<void>
    readonly grants: Call<GrantList>
    readonly revokeGrant: (grantId: string) => Call<void>
    readonly keyStatus: Call<KeyStatus>
    readonly saveKey: (key: Redacted.Redacted<string>) => Call<KeyStatus>
    readonly removeKey: Call<void>
    readonly accountStatus: Call<AccountStatus>
    readonly deleteAccount: Call<typeof Scheduled.Type>
    readonly undoDelete: Call<void>
  }
>()("@tutor/web/services/SettingsApi") {
  static readonly layerHttp = Layer.effect(
    SettingsApi,
    Effect.map(HttpClient.HttpClient, (http) => {
      const on = <A>(effect: Effect.Effect<A, ApiFailed, HttpClient.HttpClient>) =>
        Effect.provideService(effect, HttpClient.HttpClient, http)
      const id = encodeURIComponent
      return {
        settings: on(jsonCall(ServerSettings, get("/api/settings"))),
        saveSettings: (patch) => on(jsonCall(ServerSettings, send("PATCH", "/api/settings", patch))),
        tokens: on(jsonCall(TokenList, get("/api/tokens"))),
        createToken: (token) => on(jsonCall(NewToken, send("POST", "/api/tokens", token))),
        revokeToken: (tokenId) => on(voidCall(send("DELETE", `/api/tokens/${id(tokenId)}`))),
        grants: on(jsonCall(GrantList, get("/api/grants"))),
        revokeGrant: (grantId) => on(voidCall(send("DELETE", `/api/grants/${id(grantId)}`))),
        keyStatus: on(jsonCall(KeyStatus, get("/api/keys/anthropic"))),
        saveKey: (key) => on(jsonCall(KeyStatus, send("PUT", "/api/keys/anthropic", { key: Redacted.value(key) }))),
        removeKey: on(voidCall(send("DELETE", "/api/keys/anthropic"))),
        accountStatus: on(jsonCall(AccountStatus, get("/api/account/status"))),
        deleteAccount: on(jsonCall(Scheduled, send("POST", "/api/account/delete", {}))),
        undoDelete: on(voidCall(send("POST", "/api/account/delete/undo", {})))
      }
    })
  )
}

const read = <A>(f: (api: SettingsApi["Service"]) => Call<A>) => Effect.map(SettingsApi, (api) => () => f(api))

export class GetSettings extends Query.Service<GetSettings>()("tutor/web/GetSettings", {
  success: ServerSettings,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.settings))
}

export class GetTokens extends Query.Service<GetTokens>()("tutor/web/GetTokens", {
  success: TokenList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.tokens))
}

export class GetGrants extends Query.Service<GetGrants>()("tutor/web/GetGrants", {
  success: GrantList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.grants))
}

export class GetKeyStatus extends Query.Service<GetKeyStatus>()("tutor/web/GetKeyStatus", {
  success: KeyStatus,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(read((api) => api.keyStatus))
}

export class GetAccountStatus extends Query.Service<GetAccountStatus>()("tutor/web/GetAccountStatus", {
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
).pipe(Layer.provideMerge(SettingsApi.layerHttp))
