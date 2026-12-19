import { Effect, Layer, Result, Schema } from "effect"
import { type EventId, MasteryPolicy, type MasteryRules } from "@tutor/domain"
import { CheckRecordedView, RecordCheck, VoidCheck } from "../capabilities/checks.ts"
import { CourseCreated, CreateCourse, DeleteCourse } from "../capabilities/courses.ts"
import { LevelView, RequestLevelChange } from "../capabilities/levels.ts"
import { EndSession, SessionEndedView, SessionStartedView, StartSession } from "../capabilities/sessions.ts"
import { type LearnerSnapshot, LearnerStore, LearnerTx, type LearnerWrite } from "../ports/LearnerStore.ts"
import { SkillStanding } from "../views.ts"
import * as Read from "./read.ts"
import * as Write from "./write.ts"

/** LearnerStore over LearnerTx: the same program wherever the learner's data is kept. */
export const LearnerStoreLive = Layer.effect(
  LearnerStore,
  Effect.gen(function* () {
    const tx = yield* LearnerTx

    /** A read that can refuse: the learner's data and the rules go in, a result comes out. */
    const read = <A, E>(view: (snapshot: LearnerSnapshot, rules: MasteryRules) => Result.Result<A, E>) =>
      Effect.flatMap(Effect.zip(tx.read, MasteryPolicy), ([snapshot, rules]) =>
        Effect.fromResult(view(snapshot, rules))
      )

    /** A write under its operation's name, with its input and answer as the JSON a retry is matched and answered by. */
    const write = <I extends { readonly eventId: EventId }, A>(
      operation: string,
      input: Schema.Codec<I, unknown>,
      output: Schema.Codec<A, unknown>
    ) => {
      const encode = Schema.encodeEffect(Schema.toCodecJson(input))
      const answer = Schema.toCodecJson(output)
      return <E>(value: I, decide: (rules: MasteryRules) => LearnerWrite<A, E>["decide"]) =>
        Effect.gen(function* () {
          const json = yield* Effect.orDie(encode(value))
          const rules = yield* MasteryPolicy
          return yield* tx.write({
            eventId: value.eventId,
            operation,
            input: json,
            output: answer,
            decide: decide(rules)
          })
        })
    }
    const create = write("create_course", CreateCourse, CourseCreated)
    const remove = write("delete_course", DeleteCourse, Schema.Void)
    const start = write("start_session", StartSession, SessionStartedView)
    const end = write("end_session", EndSession, SessionEndedView)
    const record = write("record_check", RecordCheck, CheckRecordedView)
    const withdraw = write("void_check", VoidCheck, SkillStanding)
    const change = write("request_level_change", RequestLevelChange, LevelView)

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
      createCourse: (input) => create(input, (rules) => Write.createCourse(input, rules)),
      deleteCourse: (input) => remove(input, () => Write.deleteCourse(input)),
      startSession: (input) => start(input, (rules) => Write.startSession(input, rules)),
      endSession: (input) => end(input, () => Write.endSession(input)),
      recordCheck: (input, grade) => record(input, (rules) => Write.recordCheck(input, grade, rules)),
      voidCheck: (input) => withdraw(input, () => Write.voidCheck(input)),
      requestLevelChange: (input) => change(input, (rules) => Write.requestLevelChange(input, rules))
    })
  })
)
