import { Effect, Layer, ManagedRuntime, Redacted } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import type { LearnerId } from "@tutor/domain"
import {
  AlarmClock,
  AnalyticsKey,
  type LearnerClient,
  learnerClient,
  LearnerObject,
  learnerServices,
  LiveHub,
  OutboxDispatcher
} from "@tutor/learner-store"
import { LearnerDbMemory } from "@tutor/learner-store/db/memory"
import { ReviewScheduler } from "@tutor/scheduler"

const AnalyticsTest = AnalyticsKey.layer(Redacted.make("analytics-test-key")).pipe(
  Layer.provide(Mac.layerWebCrypto),
  Layer.provide(SecureRandom.layerWebCrypto)
)

/** One learner's real object, awake, over in-memory SQLite. Its alarm and queues go nowhere. */
const wake = (learnerId: LearnerId) =>
  ManagedRuntime.make(
    LearnerObject.layer(learnerId).pipe(
      Layer.provide(learnerServices),
      Layer.provide([AnalyticsTest, ReviewScheduler.ladder, LearnerDbMemory]),
      Layer.provide(LiveHub.layer(Effect.succeed([]))),
      Layer.provide(Layer.succeed(AlarmClock, { set: () => Effect.void })),
      Layer.provide(Layer.succeed(OutboxDispatcher, { send: () => Effect.void })),
      Layer.orDie
    )
  )

const throughJson = (value: unknown) => JSON.parse(JSON.stringify(value))

/** Every learner's object, each made when it is first called, with calls going through JSON as they do over a stub. */
export const learnerObjects = (onCall: () => void) => {
  const awake = new Map<LearnerId, ReturnType<typeof wake>>()
  const runtimeOf = (learnerId: LearnerId) => {
    const runtime = awake.get(learnerId) ?? wake(learnerId)
    awake.set(learnerId, runtime)
    return runtime
  }
  const object = (learnerId: LearnerId): LearnerClient<never> =>
    learnerClient((method, wire) =>
      Effect.promise(() => {
        onCall()
        return runtimeOf(learnerId).runPromise(
          LearnerObject.use((learner) => learner.call(method, throughJson(wire))).pipe(Effect.map(throughJson))
        )
      })
    )
  return { object, dispose: () => Promise.all(Array.from(awake.values(), (runtime) => runtime.dispose())) }
}
