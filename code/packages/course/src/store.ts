import { Effect, Layer } from "effect"
import { Digest } from "effect/crypto"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseDb, stored } from "./db/client.ts"
import { IngestPipeline } from "./ingest.ts"
import { courseRepo } from "./repos/courses.ts"
import { learnerRepo } from "./repos/learners.ts"
import { textRepo } from "./repos/texts.ts"

/** The shared catalogue over Drizzle: the same on D1 and on node:sqlite. A storage failure is a defect. */
export const CourseStoreLive = Layer.effect(
  CourseStore,
  Effect.gen(function* () {
    const db = yield* CourseDb
    const { ingestSource } = yield* IngestPipeline
    const course = courseRepo(db)
    const learner = learnerRepo(db)
    const text = textRepo(db, yield* Digest.Digest)
    return CourseStore.of({
      createSharedCourse: (input) => stored(course.createSharedCourse(input)),
      getSharedCourse: (input) => stored(course.getSharedCourse(input)),
      listPublicCourses: (input) => stored(course.listPublicCourses(input)),
      publishCourse: (input) => stored(course.publishCourse(input)),
      copyCourse: (input) => stored(course.copyCourse(input)),
      listCourseVersions: (input) => stored(course.listCourseVersions(input)),
      getOwnerCounts: (input) => stored(course.getOwnerCounts(input)),
      recordAnonymousCountEvent: (input) => stored(course.recordAnonymousCountEvent(input)),
      reportCourse: (input) => stored(course.reportCourse(input)),
      listLearners: (input) => stored(learner.listLearners(input)),
      showLearner: (input) => stored(learner.showLearner(input)),
      hideLearner: (input) => stored(Effect.asVoid(learner.hideLearner(input))),
      forgetLearner: (learnerId) => stored(Effect.asVoid(learner.forgetLearner(learnerId))),
      addSource: ingestSource,
      listSources: (input) => stored(text.listSources(input)),
      getPassage: (input) => stored(text.getPassage(input)),
      readSource: (input) => stored(text.readSource(input)),
      saveBeat: (input) => stored(text.saveBeat(input)),
      findBeats: (input) => stored(text.findBeats(input))
    })
  })
).pipe(Layer.provide(IngestPipeline.layer))
