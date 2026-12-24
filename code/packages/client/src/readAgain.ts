/** Asking for what's on screen again: after a write, or when the learner presses Try again. */
import { Effect } from "effect"
import { Command, Component, type Query } from "effect/ui"

/** A query, as far as reading it again goes. */
interface Stale {
  readonly invalidate: () => Effect.Effect<void, never, Query.Cache>
}

/** Marks every entry of these queries stale. The ones on screen are read again at once, side by side. */
export const invalidateAll = (...queries: ReadonlyArray<Stale>) =>
  Effect.forEach(queries, (query) => query.invalidate(), { concurrency: "unbounded", discard: true })

/** A Command that reads these queries again and says nothing: the screen hears their answers as it does any other. */
export const readAgain = <const Name extends string>(name: Name, ...queries: ReadonlyArray<Stale>) =>
  Command.make(name, {}, () => Effect.as(invalidateAll(...queries), Component.noop))
