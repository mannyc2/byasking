/** Where this phone keeps the learner's highlights and notes on a source. */
import { KeepMarks, Marks, marksKey, NO_MARKS, RestoreMarks } from "@tutor/client/marks"
import { ReadSource } from "@tutor/client/reader"
import { Effect, Layer } from "effect"
import { Preferences, readSaved, writeSaved } from "./storage.ts"

const kept = <A, B>(use: (args: A) => Effect.Effect<B, never, Preferences>) =>
  Effect.map(Preferences, (store) => (args: A) => Effect.provideService(use(args), Preferences, store))

export const ReaderLive = Layer.mergeAll(
  ReadSource.layer,
  RestoreMarks.toLayer(kept((source) => readSaved(Marks, marksKey(source), NO_MARKS))),
  KeepMarks.toLayer(kept(({ marks, ...source }) => writeSaved(Marks, marksKey(source), marks)))
)
