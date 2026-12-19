import { DateTime, Effect, Layer, Ref, Result, Schema } from "effect"
import {
  type Actor,
  type CourseId,
  EVENT_SCHEMA_VERSION,
  type EventRecord,
  IdempotencyConflict,
  project,
  type TutorEvent,
  WriteRefused
} from "@tutor/domain"
import { ladderNext } from "@tutor/scheduler"
import { LearnerChange, type LearnerSnapshot, LearnerTx, type LearnerWrite } from "../src/index.ts"

interface Saved {
  readonly request: string
  readonly answer: Schema.Json
}
interface Memory {
  readonly records: ReadonlyArray<EventRecord>
  readonly answers: ReadonlyMap<string, Saved>
}

const settings = { timeZone: "UTC", nudgesEnabled: true }
const isAbout =
  (courseId: CourseId) =>
  ({ event }: EventRecord) =>
    event.courseId === courseId

/** LearnerTx on a Ref: what the learner's object does with SQLite, without limits or an outbox. */
export const memoryTx = (memory: Ref.Ref<Memory>, actor: Actor) => {
  const snapshot = (records: ReadonlyArray<EventRecord>, now: DateTime.Utc): LearnerSnapshot => ({
    projection: project(records, { schedule: ladderNext, defaultTimeZone: settings.timeZone }),
    records,
    settings,
    actor,
    now
  })
  const append = (
    records: ReadonlyArray<EventRecord>,
    events: ReadonlyArray<TutorEvent>,
    eventId: EventRecord["eventId"],
    now: DateTime.Utc
  ) => [
    ...records,
    ...events.map((event, part): EventRecord => ({
      seq: (records.at(-1)?.seq ?? 0) + part + 1,
      eventId,
      schemaVersion: EVENT_SCHEMA_VERSION,
      occurredAt: now,
      recordedAt: now,
      actor,
      event
    }))
  ]
  const write = <A, E>({ decide, eventId, input, operation, output }: LearnerWrite<A, E>) =>
    Effect.gen(function* () {
      const now = yield* DateTime.now
      const request = JSON.stringify([operation, input])
      const result = yield* Ref.modify(memory, (state): [Result.Result<A, E | WriteRefused>, Memory] => {
        const saved = state.answers.get(eventId)
        if (saved !== undefined) {
          return [
            saved.request === request
              ? Result.succeed(Schema.decodeSync(output)(saved.answer))
              : Result.fail(new WriteRefused({ reason: new IdempotencyConflict({ key: eventId }) })),
            state
          ]
        }
        return Result.match(decide(snapshot(state.records, now)), {
          onFailure: (error) => [Result.fail(error), state],
          onSuccess: ({ change, reply }) => {
            const records = LearnerChange.$match(change, {
              Append: ({ events }) => append(state.records, events, eventId, now),
              ForgetCourse: ({ courseId }) => state.records.filter((record) => !isAbout(courseId)(record))
            })
            const answer = reply(snapshot(records, now))
            const answers = new Map(state.answers).set(eventId, { request, answer: Schema.encodeSync(output)(answer) })
            return [Result.succeed(answer), { records, answers }]
          }
        })
      })
      return yield* Effect.fromResult(result)
    })
  return LearnerTx.of({
    read: Effect.zipWith(Ref.get(memory), DateTime.now, ({ records }, now) => snapshot(records, now)),
    write
  })
}

export const emptyMemory: Memory = { records: [], answers: new Map() }
export const MemoryTx = (actor: Actor) =>
  Layer.effect(
    LearnerTx,
    Effect.map(Ref.make(emptyMemory), (memory) => memoryTx(memory, actor))
  )
