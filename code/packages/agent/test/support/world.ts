/** A learner with a course and an open session, in memory, through the core's own capabilities. */
import { Effect, Layer, Schema } from "effect"
import { Courses, createCourse, getSkillHistory, Reviews, Sessions, startSession } from "@tutor/core"
import { SkillId } from "@tutor/domain"
import { course, newCourse, principal, requestServices, uuid } from "../../../core/test/world.ts"

export { course, uuid }
export const tables = SkillId.make("tables")
export const proofs = SkillId.make("proofs")
export const caller = principal(["tutor:read", "tutor:write"])

/** The services a request brings, and the core capabilities to set the world up with. */
export const Learner = Layer.mergeAll(Courses, Sessions, Reviews).pipe(Layer.provideMerge(requestServices(caller)))

/** Creates the course and opens a session on it. */
export const openSession = Effect.gen(function* () {
  const create = yield* createCourse.service
  yield* create(yield* Effect.orDie(Schema.decodeEffect(createCourse.spec.input)(newCourse)))
  const start = yield* startSession.service
  const started = yield* start({ eventId: uuid(2), courseId: course })
  return started.sessionId
})

/** The skill's recorded checks, newest first. */
export const checksOf = (skillId: SkillId) =>
  Effect.flatMap(getSkillHistory.service, (history) =>
    Effect.map(history({ courseId: course, skillId }), (found) => found.checks)
  )
