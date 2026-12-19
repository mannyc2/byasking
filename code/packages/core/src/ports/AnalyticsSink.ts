import { Context, type Effect, Schema } from "effect"
import type { AnalyticsFact } from "@tutor/domain"

export class AnalyticsSinkError extends Schema.TaggedError<AnalyticsSinkError, { readonly brand: unique symbol }>()(
  "AnalyticsSinkError",
  {
    cause: Schema.Defect()
  }
) {}

/** Where pseudonymous facts go. A batch may arrive twice: a fact's eventId and seq tell repeats apart. */
export class AnalyticsSink extends Context.Service<
  AnalyticsSink,
  {
    readonly writeFacts: (facts: ReadonlyArray<AnalyticsFact>) => Effect.Effect<void, AnalyticsSinkError>
  }
>()("@tutor/core/ports/AnalyticsSink") {}
