import { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseId, LearnerId, SkillId } from "@tutor/domain"
import { Effect, Layer } from "effect"

/** An empty catalogue, for what only has to take a learner off it. */
export const CatalogueMemory = CourseStore.inMemory.pipe(Layer.provide(CorpusSearch.inMemory))

const [courseId, owner] = [CourseId.make("shown-on"), LearnerId.make("lrn_owner")]
const skillId = SkillId.make("tables")

/** Shows a learner on someone's course, as they would ask to be. */
export const seedShown = Effect.fnUntraced(function* (learnerId: LearnerId) {
  const store = yield* CourseStore
  const skills = [{ id: skillId, name: "Truth tables", prerequisites: [] }]
  yield* store.createSharedCourse({ courseId, owner, title: "Logic", description: "", skills })
  yield* store.publishCourse({ courseId, owner, visibility: "link", rightsConfirmed: false, summary: "" })
  yield* store.showLearner({ courseId, learnerId, name: "Ada", skillId, learned: 0 })
})

/** The names shown on that course. */
export const shownNames = Effect.gen(function* () {
  const store = yield* CourseStore
  const learners = yield* store.listLearners({ courseId, viewer: owner, limit: 12 })
  return learners.map(({ name }) => name)
})
