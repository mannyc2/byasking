import { ApiFailed, asApiFailed } from "@tutor/core/client"
import { Effect } from "effect"
import { HttpClient } from "effect/http"
import { Command } from "effect/ui"

/** The file's name, as the browser saves it. */
export const EXPORT_FILE = "socratic-tutor-export.json"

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

/**
 * Everything the server keeps about the learner, as one file: the stage and the diagrams too. It's a file to save and
 * not an answer to read, so it isn't in the typed API. It asks for a sign-in from the last ten minutes, and answers 403
 * without one.
 */
export const EXPORT_PATH = "/api/account/export.json"

/** Asks the server for the learner's file, and saves it. */
export class ExportData extends Command.Service<ExportData>()("tutor/web/ExportData", {
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(HttpClient.HttpClient, (http) =>
      Effect.fnUntraced(function* () {
        const text = yield* HttpClient.filterStatusOk(http)
          .get(EXPORT_PATH)
          .pipe(
            Effect.flatMap((response) => response.text),
            asApiFailed
          )
        const url = URL.createObjectURL(new Blob([text], { type: "application/json" }))
        saveAs(url, EXPORT_FILE)
        // The file needn't stay in memory once the browser has had time to write it.
        yield* Effect.forkDetach(
          Effect.andThen(
            Effect.sleep("1 minute"),
            Effect.sync(() => URL.revokeObjectURL(url))
          )
        )
      })
    )
  )
}
