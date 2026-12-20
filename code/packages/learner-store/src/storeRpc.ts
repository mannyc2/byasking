import { Schema } from "effect"
import {
  CoursePinned,
  Grader,
  InvalidJobState,
  InvalidSkillMap,
  JobId,
  LevelChangeNotEarned,
  Outcome,
  SessionClosed,
  StaleLevel,
  TextRejected,
  UnknownCheck,
  UnknownCourse,
  UnknownJob,
  UnknownSkill,
  WriteRefused
} from "@tutor/domain"
import {
  CheckRecordedView,
  CourseCreated,
  CourseList,
  CourseView,
  CreateCourse,
  DataPage,
  DeleteCourse,
  DueReviews,
  EndSession,
  ExportMyData,
  GetCourse,
  GetDueReviews,
  GetSkillHistory,
  JobView,
  LevelView,
  Principal,
  RecordCheck,
  RequestLevelChange,
  SessionEndedView,
  SessionStartedView,
  SkillHistory,
  SkillStanding,
  StartJobRequest,
  StartSession,
  VoidCheck
} from "@tutor/core"
import { CorrectGrade, GradeCorrected } from "@tutor/core/capabilities/grades"
import { method } from "./wire.ts"

const GradeSchema = Schema.Struct({ outcome: Outcome, grader: Grader })

const forCaller = <F extends Schema.Struct.Fields>(fields: F) => Schema.Struct({ principal: Principal, ...fields })
const withInput = <S extends Schema.Top>(input: S) => Schema.Struct({ principal: Principal, input })

/** Typed RPC methods backing `@tutor/core`'s LearnerStore and JobRunner ports inside the Learner object. */
export const StoreMethods = {
  listCourses: method({ input: forCaller({}), success: CourseList, failure: Schema.Never }),
  getCourse: method({ input: withInput(GetCourse), success: CourseView, failure: UnknownCourse }),
  getDueReviews: method({ input: withInput(GetDueReviews), success: DueReviews, failure: UnknownCourse }),
  getSkillHistory: method({
    input: withInput(GetSkillHistory),
    success: SkillHistory,
    failure: Schema.Union([UnknownCourse, UnknownSkill])
  }),
  exportMyData: method({ input: withInput(ExportMyData), success: DataPage, failure: Schema.Never }),
  createCourse: method({
    input: withInput(CreateCourse),
    success: CourseCreated,
    failure: Schema.Union([InvalidSkillMap, CoursePinned, WriteRefused])
  }),
  deleteCourse: method({
    input: withInput(DeleteCourse),
    success: Schema.Void,
    failure: Schema.Union([UnknownCourse, WriteRefused])
  }),
  startSession: method({
    input: withInput(StartSession),
    success: SessionStartedView,
    failure: Schema.Union([UnknownCourse, WriteRefused])
  }),
  endSession: method({
    input: withInput(EndSession),
    success: SessionEndedView,
    failure: Schema.Union([SessionClosed, UnknownSkill, WriteRefused])
  }),
  recordCheck: method({
    input: Schema.Struct({ principal: Principal, input: RecordCheck, grade: GradeSchema }),
    success: CheckRecordedView,
    failure: Schema.Union([SessionClosed, UnknownSkill, TextRejected, WriteRefused])
  }),
  voidCheck: method({
    input: withInput(VoidCheck),
    success: SkillStanding,
    failure: Schema.Union([UnknownCheck, WriteRefused])
  }),
  requestLevelChange: method({
    input: withInput(RequestLevelChange),
    success: LevelView,
    failure: Schema.Union([SessionClosed, UnknownSkill, StaleLevel, LevelChangeNotEarned, WriteRefused])
  }),
  startImportJob: method({
    input: Schema.Struct({ principal: Principal, request: StartJobRequest }),
    success: JobView,
    failure: Schema.Union([UnknownCourse, WriteRefused])
  }),
  submitJobInput: method({
    input: Schema.Struct({ jobId: JobId, input: Schema.Json }),
    success: JobView,
    failure: Schema.Union([UnknownJob, InvalidJobState])
  })
}

export type StoreMethodName = keyof typeof StoreMethods

/** The learner's own correction of a grade: a write like the store's, kept out of `StoreMethods` with the account's. */
export const CorrectionMethods = {
  correctGrade: method({
    input: withInput(CorrectGrade),
    success: GradeCorrected,
    failure: Schema.Union([UnknownCheck, TextRejected, WriteRefused])
  })
}
