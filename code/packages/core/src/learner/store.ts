import { Effect, Layer, Result, type Schema } from "effect"
import { type EventId, MasteryPolicy, type MasteryRules } from "@tutor/domain"
import { RecordCheck } from "../capabilities/checks.ts"
import { type LearnerSnapshot, LearnerStore, LearnerTx, type LearnerWrite } from "../ports/LearnerStore.ts"
import { LearnerCalls } from "./calls.ts"
import * as Read from "./read.ts"
import * as Write from "./write.ts"

/** A learner's store over their atomic boundary: the same program wherever their data is kept. */
export const learnerStoreOver = (tx: LearnerTx["Service"]): LearnerStore["Service"] => {
  /** A read that can refuse: the learner's data and the rules go in, a result comes out. */
  const read = <A, E>(view: (snapshot: LearnerSnapshot, rules: MasteryRules) => Result.Result<A, E>) =>
    Effect.flatMap(Effect.zip(tx.read, MasteryPolicy), ([snapshot, rules]) => Effect.fromResult(view(snapshot, rules)))

  /** A write under its operation's name, which a retry has to repeat, so it stays as it is once anything has used it. */
  const write =
    <I extends { readonly eventId: EventId }, A, E>(
      operation: string,
      call: { readonly input: Schema.Codec<I, unknown>; readonly success: Schema.Codec<A, unknown> },
      decide: (value: I, rules: MasteryRules) => LearnerWrite<I, A, E>["decide"]
    ) =>
    (value: I) =>
      Effect.flatMap(MasteryPolicy, (rules) =>
        tx.write({ operation, input: call.input, output: call.success, value, decide: decide(value, rules) })
      )

  return LearnerStore.of({
    settings: Effect.map(tx.read, ({ settings }) => settings),
    listCourses: read((snapshot, rules) => Result.succeed(Read.listCourses(snapshot, rules))),
    getCourse: ({ courseId }) =>
      read((snapshot, rules) =>
        Result.map(Read.courseOf(snapshot, courseId), (course) => Read.viewCourse(snapshot, course, rules))
      ),
    getDueReviews: (input) => read((snapshot) => Read.dueReviews(snapshot, input)),
    getSkillHistory: (input) => read((snapshot) => Read.skillHistory(snapshot, input)),
    exportMyData: (input) => Effect.map(tx.read, (snapshot) => Read.dataPage(snapshot, input)),
    createCourse: write("create_course", LearnerCalls.createCourse, Write.createCourse),
    deleteCourse: write("delete_course", LearnerCalls.deleteCourse, Write.deleteCourse),
    startSession: write("start_session", LearnerCalls.startSession, Write.startSession),
    endSession: write("end_session", LearnerCalls.endSession, Write.endSession),
    // A retry is told by what was asked, not by how it was graded: grading the same answer again can come out otherwise.
    recordCheck: ({ grade, ...input }) =>
      write("record_check", { ...LearnerCalls.recordCheck, input: RecordCheck }, (check: RecordCheck, rules) =>
        Write.recordCheck(check, grade, rules)
      )(input),
    voidCheck: write("void_check", LearnerCalls.voidCheck, Write.voidCheck),
    requestLevelChange: write("request_level_change", LearnerCalls.requestLevelChange, Write.requestLevelChange)
  })
}

export const LearnerStoreLive = Layer.effect(LearnerStore, Effect.map(LearnerTx, learnerStoreOver))
