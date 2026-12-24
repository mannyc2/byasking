import { Context, Data, type Effect, type Result, Schema } from "effect"
import type {
  Actor,
  CourseId,
  EventId,
  EventRecord,
  InvalidSkillMap,
  CoursePinned,
  LearnerProjection,
  LevelChangeNotEarned,
  SessionClosed,
  StaleLevel,
  TextRejected,
  TutorEvent,
  UnknownCheck,
  UnknownCourse,
  UnknownSkill,
  WriteRefused
} from "@tutor/domain"
import type { CheckRecordedView, RecordCheck, VoidCheck } from "../capabilities/checks.ts"
import type { CourseCreated, CourseList, CreateCourse, DeleteCourse, GetCourse } from "../capabilities/courses.ts"
import type { DataPage, ExportMyData } from "../capabilities/data.ts"
import type { LevelView, RequestLevelChange } from "../capabilities/levels.ts"
import type { GetDueReviews, GetSkillHistory } from "../capabilities/reviews.ts"
import type { EndSession, SessionEndedView, SessionStartedView, StartSession } from "../capabilities/sessions.ts"
import type { CourseView, DueReviews, SkillHistory, SkillStanding } from "../views.ts"
import type { Grade } from "./Grader.ts"

/** What the learner set about themselves. Kept in their own store, so no call reads another database for it. */
export const LearnerSettings = Schema.Struct({
  /** An IANA time zone. It decides what "today" is for reviews and levels. */
  timeZone: Schema.String,
  nudgesEnabled: Schema.Boolean
})
export type LearnerSettings = typeof LearnerSettings.Type

type Write<I, A, E = never> = (input: I) => Effect.Effect<A, E | WriteRefused>

/**
 * One learner's courses, bound to the caller: no call names a learner. Inputs and outputs are the contracts' own, so
 * an adapter can carry every call to where the learner's data is.
 */
export class LearnerStore extends Context.Service<
  LearnerStore,
  {
    readonly settings: Effect.Effect<LearnerSettings>
    readonly listCourses: Effect.Effect<CourseList>
    readonly getCourse: (input: GetCourse) => Effect.Effect<CourseView, UnknownCourse>
    readonly getDueReviews: (input: GetDueReviews) => Effect.Effect<DueReviews, UnknownCourse>
    readonly getSkillHistory: (input: GetSkillHistory) => Effect.Effect<SkillHistory, UnknownCourse | UnknownSkill>
    readonly exportMyData: (input: ExportMyData) => Effect.Effect<DataPage>
    readonly createCourse: Write<CreateCourse, CourseCreated, InvalidSkillMap | CoursePinned>
    readonly deleteCourse: Write<DeleteCourse, void, UnknownCourse>
    readonly startSession: Write<StartSession, SessionStartedView, UnknownCourse>
    readonly endSession: Write<EndSession, SessionEndedView, SessionClosed | UnknownSkill>
    readonly recordCheck: (
      input: RecordCheck,
      grade: Grade
    ) => Effect.Effect<CheckRecordedView, SessionClosed | UnknownSkill | TextRejected | WriteRefused>
    readonly voidCheck: Write<VoidCheck, SkillStanding, UnknownCheck>
    readonly requestLevelChange: Write<
      RequestLevelChange,
      LevelView,
      SessionClosed | UnknownSkill | StaleLevel | LevelChangeNotEarned
    >
  }
>()("@tutor/core/ports/LearnerStore") {}

/** The learner's data at one moment, as the caller may see it. */
export interface LearnerSnapshot {
  /** Its sessions are the open ones, not every one the log hasn't ended: it never hears that one was left idle. */
  readonly projection: LearnerProjection
  /** Every event, by seq. */
  readonly records: ReadonlyArray<EventRecord>
  readonly settings: LearnerSettings
  readonly actor: Actor
  readonly now: EventRecord["occurredAt"]
}

/** What a write does to the log. */
export type LearnerChange = Data.TaggedEnum<{
  Append: { readonly events: ReadonlyArray<TutorEvent> }
  /** Erases the course and every event about it. */
  ForgetCourse: { readonly courseId: CourseId }
}>
export const LearnerChange = Data.taggedEnum<LearnerChange>()

export interface LearnerDecision<A> {
  readonly change: LearnerChange
  /** The answer, read from the data once the change is in. */
  readonly reply: (after: LearnerSnapshot) => A
}

/** A write by its name, its input and its answer. */
export interface LearnerRequest<I, A> {
  /** Names this write. Sent again with the same operation and input, it gives its first answer and changes nothing. */
  readonly operation: string
  readonly input: Schema.Codec<I, unknown>
  /** Stores the answer for a retry to get back. */
  readonly output: Schema.Codec<A, unknown>
  /** The input itself. Its `eventId` is what tells a retry from a new write. */
  readonly value: I & { readonly eventId: EventId }
}

export interface LearnerWrite<I, A, E> extends LearnerRequest<I, A> {
  /** Pure, so it can run inside a synchronous transaction. */
  readonly decide: (before: LearnerSnapshot) => Result.Result<LearnerDecision<A>, E>
}

/**
 * The atomic boundary under LearnerStore. A write checks the eventId and the limits, decides, changes the log and
 * stores the answer in one transaction, or does none of it.
 */
export class LearnerTx extends Context.Service<
  LearnerTx,
  {
    readonly read: Effect.Effect<LearnerSnapshot>
    readonly write: <I, A, E>(write: LearnerWrite<I, A, E>) => Effect.Effect<A, E | WriteRefused>
  }
>()("@tutor/core/ports/LearnerStore/LearnerTx") {}
