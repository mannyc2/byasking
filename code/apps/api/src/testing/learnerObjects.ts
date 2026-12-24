import { Context, DateTime, Effect, Layer, ManagedRuntime, Option, Redacted, Schema } from "effect"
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
  type LiveSocket,
  OutboxDispatcher,
  type OutboxMessage
} from "@tutor/learner-store"
import { LearnerDbMemory } from "@tutor/learner-store/db/memory"
import { SecretsKey } from "@tutor/learner-store/repos/secrets"
import { ReviewScheduler } from "@tutor/scheduler"

/** What a learner's object did that leaves it: pushes to their open page, its alarm, and what its outbox sent. */
export interface LearnerHost {
  /** Every change pushed to the learner's open page, as the page reads it. */
  readonly heard: Array<Readonly<Record<string, unknown>>>
  /** The alarm as the object last set it: epoch milliseconds, or null for none. */
  alarm: number | null
  /** Each message the outbox handed to the queues: reminders, facts. */
  readonly sent: Array<OutboxMessage>
  /** Pages following the learner live over a real socket. The dev server's are; a test only reads `heard`. */
  readonly pages: Set<LiveSocket>
}

export type SchedulerKind = "ladder" | "fsrs6"

export interface LearnerObjectsOptions {
  /** The clock the objects tell the time by: the system's unless given. */
  readonly clock?: Context.Context<never>
  readonly scheduler?: SchedulerKind
  /** Told of each call that would wake a learner's object. */
  readonly onCall?: () => void
}

/** A message on a live socket, as the page parses it. */
const decodePush = Schema.decodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)))

/** A value as it comes back from a stub: through JSON, the same shape it went in with. */
const throughJson = <A>(value: A): A => JSON.parse(JSON.stringify(value))

const crypto = Mac.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))

/**
 * Each learner's real object over in-memory SQLite, woken on its first call, on the clock given. Calls go through
 * JSON, as they do over a Durable Object stub; the object's alarm, live sockets and queues are recorded, not sent.
 */
export const learnerObjects = ({
  clock = Context.empty(),
  onCall = () => {},
  scheduler = "ladder"
}: LearnerObjectsOptions = {}) => {
  const awake = new Map<
    LearnerId,
    { readonly runtime: ManagedRuntime.ManagedRuntime<LearnerObject, never>; readonly host: LearnerHost }
  >()

  const wake = (learnerId: LearnerId) => {
    const host: LearnerHost = { heard: [], alarm: null, sent: [], pages: new Set() }
    const socket: LiveSocket = {
      send: (data) =>
        decodePush(data).pipe(
          Effect.map((message) => void host.heard.push(message)),
          Effect.orDie
        ),
      deserializeAttachment: <T>() => {
        // SAFETY: the attachment the live route writes: whose page it is, and following every course.
        return { learnerId, tokenId: "tok_page", courseId: null } as T
      }
    }
    const runtime = ManagedRuntime.make(
      LearnerObject.layer(learnerId).pipe(
        Layer.provide(learnerServices),
        Layer.provide([
          AnalyticsKey.layer(Redacted.make("test-analytics-key")).pipe(Layer.provide(crypto)),
          SecretsKey.layer(Redacted.make("test-key-encryption-key")),
          scheduler === "fsrs6" ? ReviewScheduler.fsrs6 : ReviewScheduler.ladder,
          LearnerDbMemory,
          LiveHub.layer(Effect.sync(() => [socket, ...host.pages])),
          Layer.succeed(AlarmClock, {
            set: (at) =>
              Effect.sync(
                () => void (host.alarm = Option.match(at, { onNone: () => null, onSome: DateTime.toEpochMillis }))
              )
          }),
          Layer.succeed(OutboxDispatcher, { send: (messages) => Effect.sync(() => void host.sent.push(...messages)) })
        ]),
        Layer.provide(crypto),
        Layer.provideMerge(Layer.succeedContext(clock)),
        Layer.orDie
      )
    )
    const woken = { runtime, host }
    awake.set(learnerId, woken)
    return woken
  }
  const objectOf = (learnerId: LearnerId) => awake.get(learnerId) ?? wake(learnerId)

  const send = (learnerId: LearnerId) => (method: string, wire: unknown) =>
    Effect.promise(() => {
      onCall()
      return objectOf(learnerId).runtime.runPromise(
        LearnerObject.use((learner) => learner.call(method, throughJson(wire))).pipe(Effect.map(throughJson))
      )
    })

  return {
    object: (learnerId: LearnerId): LearnerClient => learnerClient(send(learnerId)),
    /** What the learner's object did outside itself. */
    host: (learnerId: LearnerId): LearnerHost => objectOf(learnerId).host,
    /** Runs the learner's alarm, as Cloudflare does when it falls due. */
    alarm: (learnerId: LearnerId) =>
      objectOf(learnerId).runtime.runPromise(LearnerObject.use((learner) => learner.alarm)),
    /** Every learner whose object is awake. */
    learners: () => [...awake.keys()],
    dispose: () => Promise.all(Array.from(awake.values(), ({ runtime }) => runtime.dispose()))
  }
}
