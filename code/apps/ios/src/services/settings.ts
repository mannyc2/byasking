/**
 * Settings' writes, as Commands: each invalidates the read it changed. Also
 * the export, made on the phone from the API's pages of events, and the way
 * out of a section, which knows whether there's a list under it to go back to.
 */
import { ApiFailed } from "@tutor/core/client"
import { EventRecord } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { calling } from "@tutor/client/api"
import * as Settings from "@tutor/client/settings"
import { Command, Component, Router } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { allEvents, GetMe, GetSettings } from "@tutor/client/reads"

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
    calling(
      Effect.fnUntraced(function* (client) {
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

/** Every settings read and write, over the typed client. */
export const SettingsLive = Layer.mergeAll(Settings.SettingsLive, PrepareExport.layer, LeaveSection.layer)
