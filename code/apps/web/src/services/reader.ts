/** Where this browser keeps the learner's highlights and notes. One that blocks storage keeps them for this visit only. */
import { KeepMarks, Marks, marksKey, NO_MARKS, RestoreMarks } from "@tutor/client/marks"
import { ReadSource } from "@tutor/client/reader"
import { ApiClient } from "@tutor/core/client"
import { Effect, Layer, Option, Result, Schema } from "effect"

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Marks))
const stored = <A>(use: (storage: Storage) => A) => Effect.sync(() => Result.try(() => use(globalThis.localStorage)))

export const ReaderLive = Layer.mergeAll(
  ReadSource.layer.pipe(Layer.provide(ApiClient.layer)),
  RestoreMarks.toLayer(
    Effect.succeed((source) =>
      Effect.map(
        stored((storage) => storage.getItem(marksKey(source))),
        (raw) => Option.getOrElse(decode(Result.getOrElse(raw, () => null)), () => NO_MARKS)
      )
    )
  ),
  KeepMarks.toLayer(
    Effect.succeed(({ marks, ...source }) =>
      Effect.asVoid(stored((storage) => storage.setItem(marksKey(source), JSON.stringify(marks))))
    )
  )
)
