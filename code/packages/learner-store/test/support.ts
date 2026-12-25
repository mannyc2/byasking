import { Context, type DateTime, Effect, Layer, Option, Redacted, Ref } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { sql } from "drizzle-orm"
import { CourseId, EventId, HintCount, LearnerId, Level, type SessionHandle, SkillId, TokenId } from "@tutor/domain"
import type { EndSession, Principal, RecordCheck } from "@tutor/core"
import { ReviewScheduler } from "@tutor/scheduler"
import { LearnerDbMemory } from "../src/db/memory.ts"
import {
  AlarmClock,
  AnalyticsKey,
  LearnerDb,
  learnerClient,
  LearnerLimits,
  LearnerObject,
  learnerServices,
  type Limits,
  LiveHub,
  type LiveSocket,
  OutboxDispatcher,
  OutboxDispatchFailed,
  type OutboxChannel,
  type OutboxMessage
} from "../src/index.ts"

export const LEARNER = LearnerId.make("lrn_0123456789abcdef0123456789abcdef")
export const ALGEBRA = CourseId.make("algebra")
export const VARS = SkillId.make("vars")
export const EQS = SkillId.make("eqs")

export const principal: Principal = {
  learnerId: LEARNER,
  tokenId: TokenId.make("tok_a"),
  client: "test",
  agent: "claude_code",
  scopes: ["tutor:read", "tutor:write"],
  jurisdiction: "g"
}

/** A fixed, valid v4 UUID per number: the idempotency key of a test write. */
export const key = (n: number) => EventId.make(`00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`)

/** A hibernatable socket stand-in: what it was sent, and whether sending fails. */
export interface FakeSocket extends LiveSocket {
  readonly received: Array<string>
}

export const fakeSocket = (attachment: unknown, broken = false): FakeSocket => {
  const received: Array<string> = []
  return {
    received,
    send: (data) => (broken ? Effect.die("socket closed") : Effect.sync(() => void received.push(data))),
    deserializeAttachment: <T>() => attachment as T | null
  }
}

/** What `socket` has been sent so far, parsed. */
export const receivedBy = (socket: FakeSocket) => socket.received.map((m): unknown => JSON.parse(m))

/** What the object did outside its database: the alarm it set, what it sent, and the sockets it sees. */
export class Recorded extends Context.Service<
  Recorded,
  {
    readonly alarm: Ref.Ref<Option.Option<DateTime.Utc>>
    readonly sent: Ref.Ref<ReadonlyArray<OutboxMessage>>
    /** The channels whose queue is down. */
    readonly refuseSends: Ref.Ref<ReadonlyArray<OutboxChannel>>
    readonly sockets: Ref.Ref<ReadonlyArray<LiveSocket>>
  }
>()("@tutor/learner-store/test/support/Recorded") {}

const RecordedLive = Layer.effect(
  Recorded,
  Effect.gen(function* () {
    return Recorded.of({
      alarm: yield* Ref.make(Option.none<DateTime.Utc>()),
      sent: yield* Ref.make<ReadonlyArray<OutboxMessage>>([]),
      refuseSends: yield* Ref.make<ReadonlyArray<OutboxChannel>>([]),
      sockets: yield* Ref.make<ReadonlyArray<LiveSocket>>([])
    })
  })
)

const Fakes = Layer.mergeAll(
  Layer.effect(
    AlarmClock,
    Recorded.use((r) => Effect.succeed(AlarmClock.of({ set: (at) => Ref.set(r.alarm, at) })))
  ),
  Layer.effect(
    OutboxDispatcher,
    Recorded.use((r) =>
      Effect.succeed(
        OutboxDispatcher.of({
          send: (messages) =>
            Effect.flatMap(Ref.get(r.refuseSends), (down) => {
              const refused = messages.find((m) => down.includes(m.channel))
              return refused === undefined
                ? Ref.update(r.sent, (s) => [...s, ...messages])
                : Effect.fail(new OutboxDispatchFailed({ channel: refused.channel, reason: "queue unavailable" }))
            })
        })
      )
    )
  ),
  Layer.unwrap(Recorded.use((r) => Effect.succeed(LiveHub.layer(Ref.get(r.sockets)))))
).pipe(Layer.provideMerge(RecordedLive))

const Environment = Layer.mergeAll(
  AnalyticsKey.layer(Redacted.make("analytics-test-key")).pipe(
    Layer.provide(Mac.layerWebCrypto),
    Layer.provide(SecureRandom.layerWebCrypto)
  ),
  ReviewScheduler.ladder
)

/** A fresh, migrated learner object per test, with every service behind it, over in-memory node:sqlite. */
export const TestLearner = LearnerObject.layer(LEARNER).pipe(
  Layer.provideMerge(learnerServices),
  Layer.provideMerge(Environment),
  Layer.provideMerge(LearnerDbMemory),
  Layer.provideMerge(Fakes)
)

/**
 * The typed client over the object, as the Worker uses it. Both ways go through JSON, as a Durable Object stub's
 * structured clone would, so every wire shape is checked to survive it.
 */
export const client = learnerClient((method, wire) =>
  LearnerObject.use((o) =>
    o.call(method, JSON.parse(JSON.stringify(wire))).pipe(Effect.map((r) => JSON.parse(JSON.stringify(r))))
  )
)

/** Enrols the learner in a course of two skills, the second needing the first. */
export const enroll = (n: number, courseId = ALGEBRA, who = principal) =>
  client.createCourse({
    principal: who,
    input: {
      eventId: key(n),
      courseId,
      title: "Algebra",
      skills: [
        { id: VARS, name: "Variables", prerequisites: [] },
        { id: EQS, name: "Equations", prerequisites: [VARS] }
      ]
    }
  })

/** Opens a session on the course and returns its handle. */
export const openSession = (n: number, courseId = ALGEBRA, who = principal) =>
  Effect.map(
    client.startSession({ principal: who, input: { eventId: key(n), courseId } }),
    ({ sessionId }) => sessionId
  )

/** Records a check of the first skill, right unless `fields` say otherwise. */
export const check = (n: number, sessionId: SessionHandle, fields: Partial<RecordCheck> = {}) =>
  client.recordCheck({
    principal,
    input: {
      eventId: key(n),
      sessionId,
      skillId: VARS,
      kind: "practice",
      outcome: "correct",
      prompted: false,
      hintCount: HintCount.make(0),
      targetLevel: Level.make(1),
      ...fields,
      grade: { outcome: fields.outcome ?? "correct", grader: { _tag: "Agent" } }
    }
  })

export const endSession = (
  n: number,
  sessionId: SessionHandle,
  plan: Pick<EndSession, "focusNext" | "nextStep"> = {}
) => client.endSession({ principal, input: { eventId: key(n), sessionId, ...plan } })

/** Runs a write under other limits than the learner's. */
export const withLimits = (limits: Partial<Limits>) =>
  Effect.provideService(LearnerLimits, { ...LearnerLimits.defaultValue(), ...limits })

export const query = <A extends Record<string, unknown>>(text: string) =>
  LearnerDb.use(({ db }) => db.all<A>(sql.raw(text))).pipe(Effect.orDie)
