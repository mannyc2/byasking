import { Effect, Layer, Schema } from "effect"
import { defineContract, modelText, NoInput } from "@tutor/capability"
import { CourseId, CourseVersion, EventId, Level, Name, SkillId } from "@tutor/domain"
import { Declared, writeRefusals } from "../declared.ts"
import { ClientInteraction, ElicitOutcome } from "../ports/ClientInteraction.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal } from "../principal.ts"
import type { SurfaceCapabilities } from "../surface.ts"
import { CourseSummary, CourseView, DATA_NOTE, NextSkill } from "../views.ts"
import { withCatalogue } from "./catalogue.ts"
import { leaveCourse } from "./learners.ts"

export const CourseList = Schema.Struct({ courses: Schema.Array(CourseSummary) })
export type CourseList = typeof CourseList.Type

export const listCourses = defineContract("list_courses", {
  description:
    "The courses this learner is enrolled in, the last one taught first, with how many skills are due, the next " +
    `skill to teach, and the agent tutoring it now. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: NoInput,
  output: CourseList,
  errors: [],
  annotations: { title: "List courses", readOnly: true, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "GET", path: "/api/courses" },
  mcp: { exposed: true }
})

export const GetCourse = Schema.Struct({ courseId: CourseId })
export type GetCourse = typeof GetCourse.Type

export const getCourse = defineContract("get_course", {
  description:
    `One course's skill map: every skill with its level (0 to 5), due date and open misconceptions, ` +
    `in prerequisite order, and the next skill to teach. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: GetCourse,
  output: CourseView,
  errors: [Declared.UnknownCourse],
  annotations: { title: "Get a course", readOnly: true, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "GET", path: "/api/courses/:courseId" },
  mcp: { exposed: true }
})

export const NewSkill = Schema.Struct({
  id: SkillId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/u)),
  name: Name,
  prerequisites: Schema.Array(SkillId).check(Schema.isMaxLength(50)),
  placement: Schema.optional(Level)
})

export const CreateCourse = Schema.Struct({
  eventId: EventId,
  courseId: CourseId.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/u)),
  title: Name,
  skills: Schema.Array(NewSkill).check(Schema.isMinLength(1), Schema.isMaxLength(200))
})
export type CreateCourse = typeof CreateCourse.Type

export const CourseCreated = Schema.Struct({
  courseId: CourseId,
  version: CourseVersion,
  nextSkill: Schema.NullOr(NextSkill)
})
export type CourseCreated = typeof CourseCreated.Type

export const createCourse = defineContract("create_course", {
  description:
    "Create a private course from a skill map and enrol the learner in it. Skills list their prerequisites " +
    "by id and must not form a cycle. placement sets a starting level from a diagnostic. Send a new eventId; " +
    `reuse it only when retrying. ${DATA_NOTE}`,
  scope: "tutor:write",
  input: CreateCourse,
  output: CourseCreated,
  errors: [Declared.InvalidSkillMap, Declared.CoursePinned, ...writeRefusals],
  annotations: { title: "Create a course", readOnly: false, destructive: false, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "POST", path: "/api/courses" },
  mcp: { exposed: true }
})

export const DeleteCourse = Schema.Struct({ eventId: EventId, courseId: CourseId })
export type DeleteCourse = typeof DeleteCourse.Type

export const deleteCourse = defineContract("delete_course", {
  description:
    "Delete a course and everything recorded in it, for good. The learner is asked to confirm first; " +
    "outcome says what they chose.",
  scope: "tutor:manage",
  input: DeleteCourse,
  output: Schema.Struct({ outcome: Schema.Literals(["deleted", "declined", "cancelled"]) }),
  errors: [Declared.UnknownCourse, Declared.ElicitationUnsupported, ...writeRefusals],
  annotations: { title: "Delete a course", readOnly: false, destructive: true, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore, ClientInteraction],
  http: { method: "POST", path: "/api/courses/delete" },
  mcp: {
    exposed: true,
    usesElicitation: true,
    visibleWhen: (surface: SurfaceCapabilities) => surface.elicitation.form,
    toModelOutput: ({ outcome }) =>
      modelText(outcome === "deleted" ? "The course is deleted." : `The learner ${outcome}. Nothing was deleted.`)
  }
})

const Confirmation = Schema.Struct({ confirm: Schema.Boolean.annotate({ title: "Delete it for good" }) })

export const Courses = Layer.mergeAll(
  listCourses.layer(() => LearnerStore.use((store) => store.listCourses)),
  getCourse.layer((input) => LearnerStore.use((store) => store.getCourse(input))),
  createCourse.layer((input) =>
    LearnerStore.use((store) => store.createCourse(input)).pipe(Effect.unwrapReason("WriteRefused"))
  )
)

/** Apart from the rest, since a learner shown on the course comes off it in the catalogue too. */
export const CourseDeletion = deleteCourse.layer(
  withCatalogue((input) =>
    Effect.gen(function* () {
      const store = yield* LearnerStore
      const interaction = yield* ClientInteraction
      const remove = store
        .deleteCourse(input)
        .pipe(Effect.andThen(leaveCourse(input.courseId)), Effect.as({ outcome: "deleted" } as const))
      const course = yield* store.getCourse(input).pipe(Effect.catchTag("UnknownCourse", () => Effect.succeed(null)))
      // Gone already. A retry of the delete that removed it gets its answer back from the store, which keeps it by
      // eventId, so nobody is asked about a course that no longer exists; any other call fails there UnknownCourse.
      if (course === null) return yield* remove
      const answer = yield* interaction.askForm({
        key: "confirm",
        message: `Delete the course "${course.title}" and everything recorded in it? This can't be undone.`,
        // A yes counts for this course and this eventId only: not for another course, nor for a later delete.
        state: `${input.courseId}\n${input.eventId}`,
        schema: Confirmation,
        firstParty: { confirm: true }
      })
      return yield* ElicitOutcome.$match(answer, {
        Accepted: ({ value }) => (value.confirm ? remove : Effect.succeed({ outcome: "declined" } as const)),
        Declined: () => Effect.succeed({ outcome: "declined" } as const),
        Cancelled: () => Effect.succeed({ outcome: "cancelled" } as const)
      })
    }).pipe(Effect.unwrapReason("WriteRefused"))
  )
)
