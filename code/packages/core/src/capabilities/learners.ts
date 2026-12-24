/**
 * Who else is learning a course, for its page. Nobody is shown unless they ask to be, under a name they type for it, and
 * they can stop at any time. Everyone else on the course stays a total, as `get_course_counts` has it.
 */
import { Effect, Layer, Option, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { CourseId, type LearnerId, MasteryPolicy, PlainText, SkillId } from "@tutor/domain"
import { Declared } from "../declared.ts"
import { CourseStore, type ShownLearner } from "../ports/CourseStore.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal } from "../principal.ts"
import type { CourseView } from "../views.ts"
import { findCourse, ownId, type SharedCourse, Visibility, withCatalogue } from "./catalogue.ts"

/** The most learners a course's page shows. */
export const SHOWN_LEARNERS = 12

export const CourseLearner = Schema.Struct({
  name: Schema.String,
  /** The skill they're on. Null once there's nothing left to teach. */
  skillId: Schema.NullOr(SkillId),
  learned: Schema.Int,
  me: Schema.Boolean
})
export type CourseLearner = typeof CourseLearner.Type

export const CourseLearners = Schema.Struct({
  /** Who can open the course, and so who can see the learners shown on it. */
  visibility: Visibility,
  mine: Schema.Boolean,
  /** The name the reader is shown under. Null while they aren't shown. */
  shownAs: Schema.NullOr(Schema.String),
  /** The reader first, if they are shown, then the last to move. */
  learners: Schema.Array(CourseLearner)
})
export type CourseLearners = typeof CourseLearners.Type

/** For the course's page, so neither is an MCP tool: being shown is the learner's own choice, and no agent's. */
export const getCourseLearners = defineContract("get_course_learners", {
  description: "The learners who asked to be shown on a course, with the skill each is on.",
  scope: "tutor:read",
  input: Schema.Struct({ courseId: CourseId }),
  output: CourseLearners,
  errors: [Declared.UnknownCourse],
  annotations: { title: "See who is learning a course", readOnly: true, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "GET", path: "/api/courses/:courseId/learners" }
})

export const showOnCourse = defineContract("show_on_course", {
  description: "Show the learner on a course under the name given, or with no name, stop showing them.",
  scope: "tutor:manage",
  input: Schema.Struct({ courseId: CourseId, name: Schema.NullOr(PlainText(40)) }),
  output: CourseLearners,
  errors: [Declared.UnknownCourse],
  annotations: { title: "Be shown on a course", readOnly: false, destructive: false, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "POST", path: "/api/courses/:courseId/learners" }
})

/** The reader's own copy: a course of their own by their id for it, and one they started by the catalogue's. */
const ownCopy = ({ courseId, mine }: SharedCourse) =>
  LearnerStore.use((learner) => learner.getCourse({ courseId: mine ? ownId(courseId) : courseId }))

const progressOf = Effect.fnUntraced(function* ({ nextSkill, skills }: CourseView) {
  const { readyLevel } = yield* MasteryPolicy
  const learned = skills.filter(({ level }) => level >= readyLevel).length
  return { skillId: nextSkill?.skillId ?? null, learned }
})

const shownOn = Effect.fnUntraced(function* ({ courseId, mine, visibility }: SharedCourse, viewer: LearnerId) {
  const store = yield* CourseStore
  const found = yield* store.listLearners({ courseId, viewer, limit: SHOWN_LEARNERS })
  return {
    me: found.find(({ learnerId }) => learnerId === viewer),
    answer: (learners: ReadonlyArray<ShownLearner>): CourseLearners => ({
      visibility,
      mine,
      shownAs: learners.find(({ learnerId }) => learnerId === viewer)?.name ?? null,
      learners: learners.map(({ learnerId, ...shown }) => ({ ...shown, me: learnerId === viewer }))
    }),
    found
  }
})

/** A reader who is shown is brought up to date as they look, so the others see where they are now. */
const readLearners = Effect.fn("readLearners")(function* (asked: CourseId) {
  const { learnerId } = yield* CurrentPrincipal
  const store = yield* CourseStore
  const course = yield* Effect.option(findCourse(learnerId, asked))
  if (Option.isNone(course)) {
    // A course of their own that was never shared isn't in the catalogue, so nobody else can be on it.
    yield* LearnerStore.use((learner) => learner.getCourse({ courseId: asked }))
    return { visibility: "private", mine: true, shownAs: null, learners: [] } satisfies CourseLearners
  }
  const { courseId } = course.value
  const { answer, found, me } = yield* shownOn(course.value, learnerId)
  if (me === undefined) return answer(found)
  const own = yield* Effect.option(ownCopy(course.value))
  const others = found.filter((learner) => learner !== me)
  if (Option.isNone(own)) {
    yield* store.hideLearner({ courseId, learnerId })
    return answer(others)
  }
  const now = { ...me, ...(yield* progressOf(own.value)) }
  if (now.skillId !== me.skillId || now.learned !== me.learned) yield* store.showLearner({ ...now, courseId })
  return answer([now, ...others])
})

const showOn = Effect.fn("showOn")(function* (asked: CourseId, typed: string | null) {
  const { learnerId } = yield* CurrentPrincipal
  const store = yield* CourseStore
  const name = typed?.trim() ?? ""
  // A course nobody else can open has nobody to be shown to, so one that was never shared is unknown here.
  const course = yield* findCourse(learnerId, asked)
  const { courseId } = course
  if (name === "") yield* store.hideLearner({ courseId, learnerId })
  else yield* store.showLearner({ courseId, learnerId, name, ...(yield* progressOf(yield* ownCopy(course))) })
  const { answer, found } = yield* shownOn(course, learnerId)
  return answer(found)
})

/** Takes the learner off a course they no longer have. */
export const leaveCourse = Effect.fn("leaveCourse")(function* (asked: CourseId) {
  const { learnerId } = yield* CurrentPrincipal
  const course = yield* Effect.option(findCourse(learnerId, asked))
  if (Option.isNone(course)) return
  yield* CourseStore.use((store) => store.hideLearner({ courseId: course.value.courseId, learnerId }))
})

export const Learners = Layer.mergeAll(
  getCourseLearners.layer(withCatalogue(({ courseId }) => readLearners(courseId))),
  showOnCourse.layer(withCatalogue(({ courseId, name }) => showOn(courseId, name)))
)
