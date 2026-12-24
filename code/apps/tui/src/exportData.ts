// @effect-diagnostics unstableApiUsage:off -- Effect's file system is still marked unstable
/** Everything recorded about the learner, saved as a file in the folder byasking was started from. */
import { Context, DateTime, Effect, FileSystem, Layer, Path, Ref, Schema } from "effect"
import { Command } from "effect/ui"
import { EventRecord } from "@tutor/domain"
import { NotKept } from "./config.ts"
import { allEvents } from "@tutor/client/reads"
import { ApiClient, ApiFailed, asApiFailed } from "@tutor/core/client"

/** Where exports go. It answers with the file's whole path, and never writes over a file that's there. */
export class Exports extends Context.Service<
  Exports,
  { readonly save: (name: string, text: string) => Effect.Effect<string, NotKept> }
>()("@tutor/tui/exportData/Exports") {
  static readonly layer = Layer.effect(
    Exports,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      return {
        save: (name, text) => {
          const file = path.resolve(name)
          return fs.writeFileString(file, text, { flag: "wx", mode: 0o600 }).pipe(
            Effect.as(file),
            Effect.mapError(() => new NotKept({ file }))
          )
        }
      }
    })
  )

  static readonly layerMemory = (files: Ref.Ref<ReadonlyMap<string, string>>) =>
    Layer.succeed(Exports, {
      save: (name, text) =>
        Effect.as(
          Ref.update(files, (all) => new Map(all).set(name, text)),
          name
        )
    })
}

const encodeEvents = Schema.encodeSync(Schema.toCodecJson(Schema.Array(EventRecord)))

/** Every event, oldest first, as the API keeps them. */
const exportText = (events: ReadonlyArray<EventRecord>, at: DateTime.Utc) =>
  `${JSON.stringify({ exportedAt: DateTime.formatIso(at), events: encodeEvents(events) }, null, 2)}\n`

/** `socratic-tutor-export-20261220-153000.json`, so two exports never have one name. */
const fileName = (at: DateTime.Utc) =>
  `socratic-tutor-export-${DateTime.formatIso(at).slice(0, 19).replaceAll(/[-:]/g, "").replace("T", "-")}.json`

export class SaveExport extends Command.Service<SaveExport>()("tutor/tui/SaveExport", {
  success: Schema.Struct({ path: Schema.String }),
  error: Schema.Union([ApiFailed, NotKept]),
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ApiClient
      const { save } = yield* Exports
      return Effect.fn("SaveExport")(function* () {
        const all = yield* asApiFailed(allEvents(client))
        const now = yield* DateTime.now
        return { path: yield* save(fileName(now), exportText(all, now)) }
      })
    })
  )
}
