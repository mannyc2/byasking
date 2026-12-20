import { Cause, Console, Context, Effect, ErrorReporter } from "effect"

/** One Analytics Engine data point. */
export interface FailurePoint {
  readonly indexes?: string[]
  readonly blobs?: string[]
  readonly doubles?: number[]
}

/** The `Failures` dataset, which the alert that counts failures reads. */
export class FailureCounter extends Context.Service<
  FailureCounter,
  {
    readonly writeDataPoint: (point: FailurePoint) => void
  }
>()("@tutor/api/errorReporter/FailureCounter") {}

/** A failure as one JSON line. Its `event` and `level` are what the stack's log alert matches on (apps/infra/alchemy.run.ts). */
export const failureLine = (
  fields: Readonly<Record<string, unknown>> & { readonly kind: string; readonly message: string }
) => JSON.stringify({ ...fields, level: "error", event: "failure" })

/**
 * Records each failure twice, because the owner chose both alerts: one JSON line in Workers Logs, and one data point in
 * Analytics Engine. Effect leaves out errors marked `ErrorReporter.ignore`, which every expected domain error is, and
 * reports the same error only once however many layers see it.
 */
export const ErrorReporterLive = ErrorReporter.layer([
  Effect.gen(function* () {
    const counter = yield* FailureCounter
    const log = yield* Console.Console
    return ErrorReporter.make(({ attributes, cause, error }) => {
      log.error(failureLine({ ...attributes, kind: error.name, message: error.message, cause: Cause.pretty(cause) }))
      counter.writeDataPoint({ indexes: [error.name], blobs: [error.name], doubles: [1] })
    })
  })
])
