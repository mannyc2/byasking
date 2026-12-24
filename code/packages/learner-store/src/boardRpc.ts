import { Schema } from "effect"
import {
  CourseId,
  DiagramId,
  IdempotencyConflict,
  InvalidSkillMap,
  QuotaExceeded,
  SessionClosed,
  SkillId,
  TextRejected,
  UnknownCourse,
  UnknownSkill,
  VersionConflict,
  WriteRefused
} from "@tutor/domain"
import {
  BeatNotCurrent,
  BeatRejected,
  LearnerAnswer,
  OwnNode,
  StageBeat,
  StageFull,
  StageSteer,
  UnknownBeat,
  UnknownNode
} from "@tutor/domain/beat"
import { InvalidBoardAction, StaleDiagramRevision, UnknownDiagram } from "@tutor/domain/diagram"
import { Principal } from "@tutor/core"
import { EditSkillMap, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { ShowBeat, StageUpdated, UpdateStage } from "@tutor/core/capabilities/stage"
import {
  PatchDiagramInput,
  RecordActionInput,
  RecordedAction,
  ShowDiagramInput,
  StoredDiagram
} from "@tutor/core/ports/DiagramStore"
import {
  AnswerSubmitted,
  CourseStage,
  InSession,
  LatestAnswer,
  RemoveOwnNode,
  SteerSession,
  SubmitAnswer
} from "@tutor/core/ports/StageStore"
import { method } from "./wire.ts"

const InCourse = Schema.Struct({ courseId: CourseId })
const withInput = <S extends Schema.Top>(input: S) => Schema.Struct({ principal: Principal, input })

/** Everything a learner has on their stages and boards, for their export: the rows, whole. */
export const BoardExport = Schema.Struct({
  beats: Schema.Array(StageBeat),
  answers: Schema.Array(LearnerAnswer),
  ownNodes: Schema.Array(OwnNode),
  steers: Schema.Array(StageSteer),
  diagrams: Schema.Array(StoredDiagram)
})
export type BoardExport = typeof BoardExport.Type

/** An edit, with what the live sockets need to hear about it. */
export const SkillMapEditResult = Schema.Struct({ map: SkillMapView, seq: Schema.Int, replayed: Schema.Boolean })

/**
 * The learner's stage, diagrams and skill maps: what `StageStore`, `DiagramStore` and
 * `SkillMapEditor` need of the object, and the export of all of it.
 */
export const BoardMethods = {
  showBeat: method(ShowBeat, StageBeat, [SessionClosed, UnknownSkill, IdempotencyConflict, BeatRejected, StageFull]),
  updateStage: method(UpdateStage, StageUpdated, [SessionClosed, UnknownBeat, BeatNotCurrent, UnknownNode, StageFull]),
  listBeats: method(InSession, Schema.Array(StageBeat)),
  submitAnswer: method(SubmitAnswer, AnswerSubmitted, [
    SessionClosed,
    UnknownBeat,
    UnknownNode,
    BeatRejected,
    StageFull,
    IdempotencyConflict
  ]),
  readAnswer: method(InSession, LatestAnswer, [SessionClosed]),
  steerSession: method(SteerSession, StageSteer, [SessionClosed]),
  listOwnNodes: method(InCourse, Schema.Array(OwnNode)),
  removeOwnNode: method(RemoveOwnNode, OwnNode, [SessionClosed, UnknownNode]),
  courseStage: method(InCourse, CourseStage),
  showDiagram: method(withInput(ShowDiagramInput), StoredDiagram, [
    UnknownCourse,
    UnknownSkill,
    SessionClosed,
    WriteRefused
  ]),
  patchDiagram: method(withInput(PatchDiagramInput), StoredDiagram, [
    UnknownDiagram,
    SessionClosed,
    StaleDiagramRevision,
    WriteRefused
  ]),
  recordBoardAction: method(withInput(RecordActionInput), RecordedAction, [
    UnknownDiagram,
    SessionClosed,
    InvalidBoardAction,
    WriteRefused
  ]),
  getDiagram: method(Schema.Struct({ diagramId: DiagramId }), Schema.OptionFromNullOr(StoredDiagram)),
  listDiagrams: method(
    Schema.Struct({ courseId: CourseId, skillId: Schema.NullOr(SkillId) }),
    Schema.Array(StoredDiagram)
  ),
  editSkillMap: method(withInput(EditSkillMap), SkillMapEditResult, [
    UnknownCourse,
    UnknownSkill,
    VersionConflict,
    InvalidSkillMap,
    QuotaExceeded,
    TextRejected,
    WriteRefused
  ]),
  exportBoard: method(Schema.Struct({}), BoardExport)
}
