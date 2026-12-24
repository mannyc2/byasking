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

/** The methods behind `@tutor/core`'s LearnerStore, JobRunner and GradeBook ports. */
export const StoreMethods = {
  listCourses: method(forCaller({}), CourseList),
  getCourse: method(withInput(GetCourse), CourseView, [UnknownCourse]),
  getDueReviews: method(withInput(GetDueReviews), DueReviews, [UnknownCourse]),
  getSkillHistory: method(withInput(GetSkillHistory), SkillHistory, [UnknownCourse, UnknownSkill]),
  exportMyData: method(withInput(ExportMyData), DataPage),
  createCourse: method(withInput(CreateCourse), CourseCreated, [InvalidSkillMap, CoursePinned, WriteRefused]),
  deleteCourse: method(withInput(DeleteCourse), Schema.Void, [UnknownCourse, WriteRefused]),
  startSession: method(withInput(StartSession), SessionStartedView, [UnknownCourse, WriteRefused]),
  endSession: method(withInput(EndSession), SessionEndedView, [SessionClosed, UnknownSkill, WriteRefused]),
  recordCheck: method(
    Schema.Struct({ principal: Principal, input: RecordCheck, grade: GradeSchema }),
    CheckRecordedView,
    [SessionClosed, UnknownSkill, TextRejected, WriteRefused]
  ),
  voidCheck: method(withInput(VoidCheck), SkillStanding, [UnknownCheck, WriteRefused]),
  requestLevelChange: method(withInput(RequestLevelChange), LevelView, [
    SessionClosed,
    UnknownSkill,
    StaleLevel,
    LevelChangeNotEarned,
    WriteRefused
  ]),
  startImportJob: method(Schema.Struct({ principal: Principal, request: StartJobRequest }), JobView, [
    UnknownCourse,
    WriteRefused
  ]),
  submitJobInput: method(Schema.Struct({ jobId: JobId, input: Schema.Json }), JobView, [UnknownJob, InvalidJobState]),
  correctGrade: method(withInput(CorrectGrade), GradeCorrected, [UnknownCheck, TextRejected, WriteRefused])
}
