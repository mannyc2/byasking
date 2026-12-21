import { EventRecord } from "@tutor/domain"
import { DateTime, Effect, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Component } from "effect/ui"
import { ApiClient, ApiFailed } from "./apiClient.ts"
import { allEvents } from "./history.ts"
import { get, notThereYet, textCall } from "./http.ts"

/** The file's name, as the browser saves it. */
export const EXPORT_FILE = "socratic-tutor-export.json"

/** How long the prepared file stays on offer before the page asks for a new one. */
const KEPT = { hours: 1 }

const encodeEvents = Schema.encodeSync(Schema.toCodecJson(Schema.Array(EventRecord)))

/** The export as a file: every event, oldest first, as the API keeps them. */
export const exportText = (events: ReadonlyArray<EventRecord>, at: DateTime.Utc) =>
  JSON.stringify({ exportedAt: DateTime.formatIso(at), events: encodeEvents(events) }, null, 2)

/**
 * Hands a file to the browser to save. The link is made and pressed off the page: on it, the router would take the
 * `blob:` address for one of the app's own pages.
 */
const saveAs = (url: string, name: string) => {
  if (typeof globalThis.document !== "object") return
  const link = globalThis.document.createElement("a")
  link.href = url
  link.download = name
  link.click()
}

/** What a prepared export is: the file this tab holds, and until when it's offered. */
export const PreparedExport = Schema.Struct({ url: Schema.String, expiresAt: Schema.DateTimeUtc })
export type PreparedExport = typeof PreparedExport.Type

/**
 * The server's own file: everything it keeps, the stage and the diagrams too. It asks for a sign-in from the last ten
 * minutes, and answers 403 without one.
 */
export const SERVER_EXPORT = "/api/account/export.json"

/**
 * Reads everything recorded about the learner, makes it a file, and saves it. The server's file comes first. A server
 * without that route yet gets the file made here from the events.
 */
export class PrepareExport extends Command.Service<PrepareExport>()("tutor/web/PrepareExport", {
  success: PreparedExport,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Effect.all([ApiClient, HttpClient.HttpClient]),
      ([client, http]) =>
        () =>
          Effect.gen(function* () {
            const now = yield* DateTime.now
            const fromEvents = Effect.map(Effect.provideService(allEvents, ApiClient, client), (events) =>
              exportText(events, now)
            )
            const text = yield* Effect.provideService(textCall(get(SERVER_EXPORT)), HttpClient.HttpClient, http).pipe(
              Effect.catchIf(
                ({ status }) => notThereYet(status),
                () => fromEvents
              )
            )
            const file = new Blob([text], { type: "application/json" })
            const url = URL.createObjectURL(file)
            saveAs(url, EXPORT_FILE)
            return { url, expiresAt: DateTime.add(now, KEPT) }
          })
    )
  )
}

/** Saves the prepared file again, for a learner who pressed its link. */
export const SaveExport = Command.make("SaveExport", { args: { url: Schema.String } }, ({ url }) =>
  Effect.sync(() => {
    saveAs(url, EXPORT_FILE)
    return Component.noop
  })
)
