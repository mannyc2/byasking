import { answer, call } from "@tutor/capability"
import * as Domain from "@tutor/domain"
import * as Beat from "@tutor/domain/beat"
import * as Diagram from "@tutor/domain/diagram"
import { Schema } from "effect"
import { CheckRecordedView, RecordCheck, VoidCheck } from "../capabilities/checks.ts"
import { CourseCreated, CourseList, CreateCourse, DeleteCourse, GetCourse } from "../capabilities/courses.ts"
import { DataPage, ExportMyData } from "../capabilities/data.ts"
import { CorrectGrade, GradeCorrected } from "../capabilities/grades.ts"
import { LevelView, RequestLevelChange } from "../capabilities/levels.ts"
import { GetDueReviews, GetSkillHistory } from "../capabilities/reviews.ts"
import { EndSession, SessionEndedView, SessionStartedView, StartSession } from "../capabilities/sessions.ts"
import { LearnerPreferences, UpdateSettings } from "../capabilities/settings.ts"
import { EditSkillMap, SkillMapView } from "../capabilities/skillMap.ts"
import { ShowBeat, StageUpdated, UpdateStage } from "../capabilities/stage.ts"
import * as Diagrams from "../ports/DiagramStore.ts"
import { Grade } from "../ports/Grader.ts"
import { JobView, StartJobRequest } from "../ports/JobRunner.ts"
import { LearnerSettings } from "../ports/LearnerStore.ts"
import * as Stage from "../ports/StageStore.ts"
import { CourseView, DueReviews, SkillHistory, SkillStanding } from "../views.ts"

// Every call to one learner's data, once. The ports take their types from these tables, and the learner's object is
// served and called by them, so a call is added here and implemented, and nowhere else. No two share a name.

const { SessionClosed, UnknownCourse, UnknownJob, UnknownSkill, WriteRefused } = Domain
const { BeatNotCurrent, BeatRejected, OwnNode, StageBeat, StageFull, UnknownBeat, UnknownNode } = Beat

const InCourse = Schema.Struct({ courseId: Domain.CourseId })
const OneJob = Schema.Struct({ jobId: Domain.JobId })

/** `LearnerStore`: their courses, sessions, checks and levels. */
export const LearnerCalls = {
  settings: answer(LearnerSettings),
  listCourses: answer(CourseList),
  getCourse: call(GetCourse, CourseView, [UnknownCourse]),
  getDueReviews: call(GetDueReviews, DueReviews, [UnknownCourse]),
  getSkillHistory: call(GetSkillHistory, SkillHistory, [UnknownCourse, UnknownSkill]),
  exportMyData: call(ExportMyData, DataPage),
  createCourse: call(CreateCourse, CourseCreated, [Domain.InvalidSkillMap, Domain.CoursePinned, WriteRefused]),
  deleteCourse: call(DeleteCourse, Schema.Void, [UnknownCourse, WriteRefused]),
  startSession: call(StartSession, SessionStartedView, [UnknownCourse, WriteRefused]),
  endSession: call(EndSession, SessionEndedView, [SessionClosed, UnknownSkill, WriteRefused]),
  recordCheck: call(Schema.Struct({ ...RecordCheck.fields, grade: Grade }), CheckRecordedView, [
    SessionClosed,
    UnknownSkill,
    Domain.TextRejected,
    WriteRefused
  ]),
  voidCheck: call(VoidCheck, SkillStanding, [Domain.UnknownCheck, WriteRefused]),
  requestLevelChange: call(RequestLevelChange, LevelView, [
    SessionClosed,
    UnknownSkill,
    Domain.StaleLevel,
    Domain.LevelChangeNotEarned,
    WriteRefused
  ])
}

/** `StageStore`: what is on their stage, and what they did with it. */
export const StageCalls = {
  showBeat: call(ShowBeat, StageBeat, [
    SessionClosed,
    UnknownSkill,
    Domain.IdempotencyConflict,
    BeatRejected,
    StageFull
  ]),
  updateStage: call(UpdateStage, StageUpdated, [SessionClosed, UnknownBeat, BeatNotCurrent, UnknownNode, StageFull]),
  /** A session's beats in the order they were shown, whether or not it's still open. */
  listBeats: call(Stage.InSession, Schema.Array(StageBeat)),
  submitAnswer: call(Stage.SubmitAnswer, Stage.AnswerSubmitted, [
    SessionClosed,
    UnknownBeat,
    UnknownNode,
    BeatRejected,
    StageFull,
    Domain.IdempotencyConflict
  ]),
  /** Fails once the session is closed, so nobody waits for an answer that can't come. */
  readAnswer: call(Stage.InSession, Stage.LatestAnswer, [SessionClosed]),
  steerSession: call(Stage.SteerSession, Beat.StageSteer, [SessionClosed]),
  /** A course's own nodes, oldest first. */
  listOwnNodes: call(InCourse, Schema.Array(OwnNode)),
  removeOwnNode: call(Stage.RemoveOwnNode, OwnNode, [SessionClosed, UnknownNode]),
  /** The stage of the course's open session, the one seen last if there are more. */
  courseStage: call(InCourse, Stage.CourseStage),
  exportStage: answer(Stage.StageExport)
}

const DiagramWrites = {
  showDiagram: call(Diagrams.ShowDiagramInput, Diagrams.StoredDiagram, [
    UnknownCourse,
    UnknownSkill,
    SessionClosed,
    WriteRefused
  ]),
  patchDiagram: call(Diagrams.PatchDiagramInput, Diagrams.StoredDiagram, [
    Diagram.UnknownDiagram,
    SessionClosed,
    Diagram.StaleDiagramRevision,
    WriteRefused
  ]),
  recordBoardAction: call(Diagrams.RecordActionInput, Diagrams.RecordedAction, [
    Diagram.UnknownDiagram,
    SessionClosed,
    Diagram.InvalidBoardAction,
    WriteRefused
  ])
}
const DiagramReads = {
  getDiagram: call(Schema.Struct({ diagramId: Domain.DiagramId }), Schema.OptionFromNullOr(Diagrams.StoredDiagram)),
  /** A course's diagrams, newest first, or one skill's. */
  listDiagrams: call(
    Schema.Struct({ ...InCourse.fields, skillId: Schema.optional(Domain.SkillId) }),
    Schema.Array(Diagrams.StoredDiagram)
  )
}
/** `DiagramStore`: the diagrams shown to them. */
export const DiagramCalls = { ...DiagramWrites, ...DiagramReads }

const JobStarts = { startJob: call(StartJobRequest, JobView, [UnknownCourse, WriteRefused]) }
const FollowedJobs = {
  getJob: call(OneJob, JobView, [UnknownJob]),
  /** Newest first. */
  listJobs: answer(Schema.Array(JobView)),
  cancelJob: call(OneJob, JobView, [UnknownJob, Domain.InvalidJobState]),
  /** Answers a job that stopped at `input_required`. */
  submitJobInput: call(Schema.Struct({ ...OneJob.fields, input: Schema.Json }), JobView, [
    UnknownJob,
    Domain.InvalidJobState
  ])
}
/** `JobRunner`: work that outlives the call that asked for it. */
export const JobCalls = { ...JobStarts, ...FollowedJobs }

/** `SettingsStore`: what they set about themselves. */
export const SettingsCalls = {
  preferences: answer(LearnerPreferences),
  updatePreferences: call(UpdateSettings, LearnerPreferences, [Domain.TextRejected])
}

/** `GradeBook`: their corrections of their grades. */
export const GradeCalls = {
  correctGrade: call(CorrectGrade, GradeCorrected, [Domain.UnknownCheck, Domain.TextRejected, WriteRefused])
}

/** `SkillMapEditor`: their own copy of their courses' maps. */
export const SkillMapCalls = {
  editSkillMap: call(EditSkillMap, SkillMapView, [
    UnknownCourse,
    UnknownSkill,
    Domain.VersionConflict,
    Domain.InvalidSkillMap,
    Domain.TextRejected,
    WriteRefused
  ])
}

/** The calls that depend on who is making them: what their token may see, and whose name goes on a write. */
export const CallerCalls = { ...LearnerCalls, ...DiagramWrites, ...JobStarts, ...GradeCalls, ...SkillMapCalls }

/** The calls that come out the same whoever makes them, a link in an email included. */
export const OwnCalls = { ...StageCalls, ...DiagramReads, ...FollowedJobs, ...SettingsCalls }
