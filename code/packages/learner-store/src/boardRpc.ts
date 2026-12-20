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
 * The learner's stage, diagrams and skill maps, beside {@link LearnerMethods}: what `StageStore`, `DiagramStore` and
 * `SkillMapEditor` need of the object, and the export of all of it.
 */
export const BoardMethods = {
  showBeat: method({
    input: ShowBeat,
    success: StageBeat,
    failure: Schema.Union([SessionClosed, UnknownSkill, IdempotencyConflict, BeatRejected, StageFull])
  }),
  updateStage: method({
    input: UpdateStage,
    success: StageUpdated,
    failure: Schema.Union([SessionClosed, UnknownBeat, BeatNotCurrent, UnknownNode, StageFull])
  }),
  listBeats: method({ input: InSession, success: Schema.Array(StageBeat), failure: Schema.Never }),
  submitAnswer: method({
    input: SubmitAnswer,
    success: AnswerSubmitted,
    failure: Schema.Union([SessionClosed, UnknownBeat, UnknownNode, BeatRejected, StageFull, IdempotencyConflict])
  }),
  readAnswer: method({ input: InSession, success: LatestAnswer, failure: SessionClosed }),
  steerSession: method({ input: SteerSession, success: StageSteer, failure: SessionClosed }),
  listOwnNodes: method({ input: InCourse, success: Schema.Array(OwnNode), failure: Schema.Never }),
  removeOwnNode: method({
    input: RemoveOwnNode,
    success: OwnNode,
    failure: Schema.Union([SessionClosed, UnknownNode])
  }),
  courseStage: method({ input: InCourse, success: CourseStage, failure: Schema.Never }),
  showDiagram: method({
    input: withInput(ShowDiagramInput),
    success: StoredDiagram,
    failure: Schema.Union([UnknownCourse, UnknownSkill, SessionClosed, WriteRefused])
  }),
  patchDiagram: method({
    input: withInput(PatchDiagramInput),
    success: StoredDiagram,
    failure: Schema.Union([UnknownDiagram, SessionClosed, StaleDiagramRevision, WriteRefused])
  }),
  recordBoardAction: method({
    input: withInput(RecordActionInput),
    success: RecordedAction,
    failure: Schema.Union([UnknownDiagram, SessionClosed, InvalidBoardAction, WriteRefused])
  }),
  getDiagram: method({
    input: Schema.Struct({ diagramId: DiagramId }),
    success: Schema.OptionFromNullOr(StoredDiagram),
    failure: Schema.Never
  }),
  listDiagrams: method({
    input: Schema.Struct({ courseId: CourseId, skillId: Schema.NullOr(SkillId) }),
    success: Schema.Array(StoredDiagram),
    failure: Schema.Never
  }),
  editSkillMap: method({
    input: withInput(EditSkillMap),
    success: SkillMapEditResult,
    failure: Schema.Union([
      UnknownCourse,
      UnknownSkill,
      VersionConflict,
      InvalidSkillMap,
      QuotaExceeded,
      TextRejected,
      WriteRefused
    ])
  }),
  exportBoard: method({ input: Schema.Struct({}), success: BoardExport, failure: Schema.Never })
}

export type BoardMethodName = keyof typeof BoardMethods

export const isBoardMethod = (name: string): name is BoardMethodName => Object.hasOwn(BoardMethods, name)
