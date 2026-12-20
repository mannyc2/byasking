import { Effect } from "effect"
import type { LiveChange } from "@tutor/core"
import { BoardMethods } from "./boardRpc.ts"
import { BeatsRepo, stageOver } from "./repos/beats.ts"
import { DiagramsRepo } from "./repos/diagrams.ts"
import { SkillMapsRepo } from "./repos/skillMaps.ts"
import { serve } from "./rpc.ts"
import type { HandlersOf } from "./wire.ts"

/**
 * The object's stage, board and skill-map methods. `changed` publishes to the live sockets and re-arms the alarm, as
 * every other write does; a diagram's write announces itself, so only the alarm is armed after it.
 */
export const makeBoardMethods = (
  changed: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>,
  arm: Effect.Effect<void>
) =>
  Effect.gen(function* () {
    const beats = yield* BeatsRepo
    const diagrams = yield* DiagramsRepo
    const maps = yield* SkillMapsRepo
    const stage = stageOver(beats, changed)
    const armed = <A, E>(write: Effect.Effect<A, E>) => Effect.tap(write, () => arm)
    const B = BoardMethods

    const handlers: HandlersOf<typeof BoardMethods> = {
      showBeat: serve(B.showBeat, stage.showBeat),
      updateStage: serve(B.updateStage, stage.updateStage),
      listBeats: serve(B.listBeats, stage.listBeats),
      submitAnswer: serve(B.submitAnswer, stage.submitAnswer),
      readAnswer: serve(B.readAnswer, stage.readAnswer),
      steerSession: serve(B.steerSession, stage.steerSession),
      listOwnNodes: serve(B.listOwnNodes, stage.listOwnNodes),
      removeOwnNode: serve(B.removeOwnNode, stage.removeOwnNode),
      courseStage: serve(B.courseStage, stage.courseStage),
      showDiagram: serve(B.showDiagram, ({ input, principal }) => armed(diagrams.show(principal, input))),
      patchDiagram: serve(B.patchDiagram, ({ input, principal }) => armed(diagrams.patch(principal, input))),
      recordBoardAction: serve(B.recordBoardAction, ({ input, principal }) =>
        armed(diagrams.recordAction(principal, input))
      ),
      getDiagram: serve(B.getDiagram, ({ diagramId }) => diagrams.get(diagramId)),
      listDiagrams: serve(B.listDiagrams, ({ courseId, skillId }) =>
        skillId === null ? diagrams.listForCourse(courseId) : diagrams.listForCourse(courseId, skillId)
      ),
      editSkillMap: serve(B.editSkillMap, ({ input, principal }) =>
        Effect.tap(maps.edit(principal, input), ({ map, replayed, seq }) =>
          replayed ? Effect.void : changed([{ _tag: "ProjectionChanged", courseId: map.courseId, seq }])
        )
      ),
      exportBoard: serve(B.exportBoard, () =>
        Effect.map(Effect.all([beats.exportAll, diagrams.listAll]), ([stages, all]) => ({ ...stages, diagrams: all }))
      )
    }
    return handlers
  })
