import { Context, Duration, Effect, Layer, Ref } from "effect"
import { throughJson } from "../json.ts"

/** How a step is retried: Cloudflare's own step config, which the in-memory runner records and leaves alone. */
export interface StepOptions {
  readonly retries?: {
    readonly limit: number
    readonly delay: string | number
    readonly backoff?: "constant" | "linear" | "exponential"
  }
  readonly timeout?: string | number
}

/**
 * A durable workflow's steps. Each step's result is kept by its name once it succeeds, so an instance that stops and
 * resumes runs again from the top and every step already done answers from what was kept instead of running twice.
 * A result is plain data (it is stored as JSON), and a step that fails keeps nothing, so its next attempt runs it.
 */
export class WorkflowSteps extends Context.Service<
  WorkflowSteps,
  {
    readonly run: <A, E>(name: string, effect: Effect.Effect<A, E>, options?: StepOptions) => Effect.Effect<A, E>
    readonly sleep: (name: string, duration: Duration.Input) => Effect.Effect<void>
  }
>()("@tutor/api/workflows/steps/WorkflowSteps") {}

/** One step as the in-memory runner saw it. */
export interface StepRecord {
  readonly name: string
  /** `ran`: its effect succeeded. `failed`: it failed and kept nothing. `kept`: it answered from an earlier run. */
  readonly outcome: "ran" | "failed" | "kept" | "slept"
}

/** What the in-memory runner did, in order, across every run of the workflow on it. */
export class StepJournal extends Context.Service<StepJournal, Ref.Ref<ReadonlyArray<StepRecord>>>()(
  "@tutor/api/workflows/steps/StepJournal"
) {}

/** A result as a store of JSON gives it back: a step that answers anything else fails here as it would deployed. */
const asStored = <A>(value: A): A => (value === undefined ? value : throughJson(value))

/**
 * Steps in memory, deterministic, for tests and local runs: results are kept by name across runs of a workflow on the
 * same layer, exactly as a resumed instance keeps them, and the journal says what ran. Sleeping waits on the clock, so a
 * `TestClock` moves it on.
 */
export const memorySteps: Layer.Layer<WorkflowSteps | StepJournal> = Layer.effect(
  WorkflowSteps,
  Effect.gen(function* () {
    const journal = yield* StepJournal
    const kept = yield* Ref.make(new Map<string, unknown>())
    const note = (name: string, outcome: StepRecord["outcome"]) =>
      Ref.update(journal, (all) => [...all, { name, outcome }])

    const run = <A, E>(name: string, effect: Effect.Effect<A, E>): Effect.Effect<A, E> =>
      Effect.gen(function* () {
        const done = yield* Ref.get(kept)
        if (done.has(name)) {
          yield* note(name, "kept")
          // SAFETY: the value was kept under this step's name by this same `run`, from an `A`.
          return done.get(name) as A
        }
        // A defect fails a step as a typed failure does: either way Cloudflare keeps nothing and tries it again.
        const value = yield* Effect.tapCause(effect, () => note(name, "failed"))
        const stored = asStored(value)
        yield* Ref.update(kept, (all) => new Map(all).set(name, stored))
        yield* note(name, "ran")
        return stored
      })

    return WorkflowSteps.of({
      run,
      sleep: (name, duration) => Effect.andThen(Effect.sleep(duration), note(name, "slept"))
    })
  })
).pipe(Layer.provideMerge(Layer.effect(StepJournal, Ref.make<ReadonlyArray<StepRecord>>([]))))
