import { Effect } from "effect"
import type { Principal } from "@tutor/core"
import { SkillMapEditor } from "@tutor/core/capabilities/skillMap"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { StageStore } from "@tutor/core/ports/StageStore"
import { type BoardMethodName, BoardMethods } from "./boardRpc.ts"
import type { LearnerShape } from "./Learner.do.ts"
import { call, type ClientOf, type WireResult } from "./wire.ts"

/** The stage, board and skill-map methods on the learner's object, typed. */
export type BoardClient<R> = ClientOf<typeof BoardMethods, R>

/** Builds the typed board client over `send`, usually `(method, wire) => stub.call(method, wire)`. */
export const boardClient = <R>(
  send: (method: BoardMethodName, wire: unknown) => Effect.Effect<WireResult, never, R>
): BoardClient<R> => {
  const via = (method: BoardMethodName) => (wire: unknown) => send(method, wire)
  const M = BoardMethods
  return {
    showBeat: call(M.showBeat, via("showBeat")),
    updateStage: call(M.updateStage, via("updateStage")),
    listBeats: call(M.listBeats, via("listBeats")),
    submitAnswer: call(M.submitAnswer, via("submitAnswer")),
    readAnswer: call(M.readAnswer, via("readAnswer")),
    steerSession: call(M.steerSession, via("steerSession")),
    listOwnNodes: call(M.listOwnNodes, via("listOwnNodes")),
    removeOwnNode: call(M.removeOwnNode, via("removeOwnNode")),
    courseStage: call(M.courseStage, via("courseStage")),
    showDiagram: call(M.showDiagram, via("showDiagram")),
    patchDiagram: call(M.patchDiagram, via("patchDiagram")),
    recordBoardAction: call(M.recordBoardAction, via("recordBoardAction")),
    getDiagram: call(M.getDiagram, via("getDiagram")),
    listDiagrams: call(M.listDiagrams, via("listDiagrams")),
    editSkillMap: call(M.editSkillMap, via("editSkillMap")),
    exportBoard: call(M.exportBoard, via("exportBoard"))
  }
}

export const boardClientFromStub = (stub: LearnerShape): BoardClient<never> =>
  boardClient((method, wire) => stub.call(method, wire))

/** `@tutor/core`'s `StageStore` over the learner's object. The object is the learner's, so no call names one. */
export const stageClient = (client: BoardClient<never>): StageStore["Service"] =>
  StageStore.of({
    showBeat: client.showBeat,
    updateStage: client.updateStage,
    listBeats: client.listBeats,
    submitAnswer: client.submitAnswer,
    readAnswer: client.readAnswer,
    steerSession: client.steerSession,
    listOwnNodes: client.listOwnNodes,
    removeOwnNode: client.removeOwnNode,
    courseStage: client.courseStage
  })

/** `@tutor/core`'s `DiagramStore` over the learner's object, for one caller. */
export const diagramClient = (client: BoardClient<never>, principal: Principal): DiagramStore["Service"] =>
  DiagramStore.of({
    show: (input) => client.showDiagram({ principal, input }),
    patch: (input) => client.patchDiagram({ principal, input }),
    recordAction: (input) => client.recordBoardAction({ principal, input }),
    get: (diagramId) => client.getDiagram({ diagramId }),
    listForCourse: (courseId, skillId) => client.listDiagrams({ courseId, skillId: skillId ?? null })
  })

/** `@tutor/core`'s `SkillMapEditor` over the learner's object, for one caller. */
export const skillMapClient = (client: BoardClient<never>, principal: Principal): SkillMapEditor["Service"] =>
  SkillMapEditor.of({ edit: (input) => Effect.map(client.editSkillMap({ principal, input }), ({ map }) => map) })

/** The board's ports, over one learner's object and caller. */
export interface BoardPorts {
  readonly stage: StageStore["Service"]
  readonly diagrams: DiagramStore["Service"]
  readonly skillMaps: SkillMapEditor["Service"]
}

export const boardPorts = (client: BoardClient<never>, principal: Principal): BoardPorts => ({
  stage: stageClient(client),
  diagrams: diagramClient(client, principal),
  skillMaps: skillMapClient(client, principal)
})
