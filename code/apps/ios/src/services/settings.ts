/**
 * Settings' writes, as Commands: each invalidates the read it changed. Also
 * the export, made on the phone from the API's pages of events, and the way
 * out of a section, which knows whether there's a list under it to go back to.
 */
import { UpdateSettings } from "@tutor/core/capabilities/settings"
import { EventRecord } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Command, Component, Router } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { ApiClient, ApiFailed, asApiFailed } from "./api.ts"
import { GetAgents, GetMe } from "./queries.ts"
import {
  AccountStatus,
  GetAccountStatus,
  GetGrants,
  GetKeyStatus,
  GetSettings,
  GetTokens,
  KeyStatus,
  Minted,
  ServerSettings,
  SettingsApi,
  SettingsReadsLive,
  TokenScope
} from "./settingsApi.ts"

/** Only what changed: the time zone, the nudges, or the look. */
export class SaveSettings extends Command.Service<SaveSettings>()("tutor/ios/SaveSettings", {
  args: UpdateSettings.fields,
  success: ServerSettings,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetSettings]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => (patch) => api.saveSettings(patch)))
}

export class CreateToken extends Command.Service<CreateToken>()("tutor/ios/CreateToken", {
  args: { name: Schema.String, scope: TokenScope },
  success: Minted,
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetTokens]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => (token) => api.createToken(token)))
}

export class RevokeToken extends Command.Service<RevokeToken>()("tutor/ios/RevokeToken", {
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

export class RevokeGrant extends Command.Service<RevokeGrant>()("tutor/ios/RevokeGrant", {
  args: { grantId: Schema.String },
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetGrants, GetAgents]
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

export class SaveKey extends Command.Service<SaveKey>()("tutor/ios/SaveKey", {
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

export class RemoveKey extends Command.Service<RemoveKey>()("tutor/ios/RemoveKey", {
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetKeyStatus]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => () => api.removeKey))
}

export class DeleteAccount extends Command.Service<DeleteAccount>()("tutor/ios/DeleteAccount", {
  success: AccountStatus,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => () => api.deleteAccount))
}

export class UndoDelete extends Command.Service<UndoDelete>()("tutor/ios/UndoDelete", {
  success: AccountStatus,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetAccountStatus]
}) {
  static readonly layer = this.toLayer(Effect.map(SettingsApi, (api) => () => api.undoDelete))
}

/** Events a page, and pages at most: a learner with more is told the copy stops there. */
const PAGE = 500
const MOST_PAGES = 200

/** Every event recorded about the learner, oldest first, read a page at a time. */
const allEvents = (client: ApiClient["Service"]) =>
  Effect.gen(function* () {
    const events: Array<EventRecord> = []
    let afterSeq: number | null | undefined = undefined
    for (let page = 0; page < MOST_PAGES && afterSeq !== null; page += 1) {
      const query: { readonly limit: number; readonly afterSeq?: number } =
        afterSeq === undefined ? { limit: PAGE } : { limit: PAGE, afterSeq }
      const answer = yield* client.manage.export_my_data({ query })
      events.push(...answer.events)
      afterSeq = answer.nextAfterSeq
    }
    return events
  }).pipe(asApiFailed)

const encodeEvents = Schema.encodeSync(Schema.toCodecJson(Schema.Array(EventRecord)))

/** The export as a file's text: every event, oldest first, as the API keeps them. */
export const exportText = (events: ReadonlyArray<EventRecord>, at: DateTime.Utc) =>
  JSON.stringify({ exportedAt: DateTime.formatIso(at), events: encodeEvents(events) }, null, 2)

/** How long a prepared copy is offered before the section asks for a new one. */
const KEPT = { hours: 1 }

/** A copy made on the phone: its text, how many events, and until when it's offered. */
export const PreparedExport = Schema.Struct({
  text: Schema.String,
  events: Schema.Int,
  expiresAt: Schema.DateTimeUtc
})
export type PreparedExport = typeof PreparedExport.Type

export class PrepareExport extends Command.Service<PrepareExport>()("tutor/ios/PrepareExport", {
  success: PreparedExport,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ApiClient,
      (client) => () =>
        Effect.gen(function* () {
          const events = yield* allEvents(client)
          const now = yield* DateTime.now
          return { text: exportText(events, now), events: events.length, expiresAt: DateTime.add(now, KEPT) }
        })
    )
  )
}

/**
 * Out of a section: back to the list under it, or, for a section a link
 * opened on its own, the list in its place.
 */
export class LeaveSection extends Command.Service<LeaveSection>()("tutor/ios/LeaveSection", { mode: "switch" }) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router) => () => (router.location().index > 0 ? router.back : router.replace(IosRoute.Settings({ search: {} })))
    )
  )
}

/** Asks for the learner's name and email again, and the preferences, after a retry. */
export const ReadAgain = Command.make("ReadSettingsAgain", {}, () =>
  Effect.as(Effect.all([GetMe.invalidate(), GetSettings.invalidate()]), Component.noop)
)

/** Every settings read and write, over the app's HttpClient. */
export const SettingsLive = Layer.mergeAll(
  SaveSettings.layer,
  CreateToken.layer,
  RevokeToken.layer,
  RevokeGrant.layer,
  SaveKey.layer,
  RemoveKey.layer,
  DeleteAccount.layer,
  UndoDelete.layer,
  PrepareExport.layer,
  LeaveSection.layer
).pipe(Layer.provideMerge(SettingsReadsLive), Layer.provideMerge(ApiClient.layer))
