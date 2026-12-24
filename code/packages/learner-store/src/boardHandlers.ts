import { Effect } from "effect"
import { LearnerChange, type LiveChange } from "@tutor/core"
import { EditSkillMap, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { decideEditSkillMap } from "@tutor/domain/deciders/skillMapEdit"
import { BoardMethods } from "./boardRpc.ts"
import { BeatsRepo, stageOver } from "./repos/beats.ts"
import { DiagramsRepo } from "./repos/diagrams.ts"
import { announcing } from "./storeAdapter.ts"
import { LearnerTx } from "./tx.ts"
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
    const tx = yield* LearnerTx
    const stage = stageOver(beats, changed)
    const armed = <A, E>(write: Effect.Effect<A, E>) => Effect.tap(write, () => arm)
    const handlers: HandlersOf<typeof BoardMethods> = {
      ...stage,
      showDiagram: ({ input, principal }) => armed(diagrams.storeFor(principal).show(input)),
      patchDiagram: ({ input, principal }) => armed(diagrams.storeFor(principal).patch(input)),
      recordBoardAction: ({ input, principal }) => armed(diagrams.storeFor(principal).recordAction(input)),
      getDiagram: ({ diagramId }) => diagrams.get(diagramId),
      listDiagrams: ({ courseId, skillId }) =>
        skillId === null ? diagrams.listForCourse(courseId) : diagrams.listForCourse(courseId, skillId),
      editSkillMap: ({ input, principal }) =>
        tx
          .write(
            { principal, operation: "edit_skill_map", input: EditSkillMap, output: SkillMapView, value: input },
            ({ projection }) =>
              Effect.map(Effect.fromResult(decideEditSkillMap(projection, input)), ({ events, skills, version }) => ({
                change: LearnerChange.Append({ events }),
                reply: () => ({ courseId: input.courseId, version, skills })
              }))
          )
          .pipe(announcing(changed)),
      exportBoard: () =>
        Effect.map(Effect.all([beats.exportAll, diagrams.listAll], { concurrency: 1 }), ([stages, all]) => ({
          ...stages,
          diagrams: all
        }))
    }
    return handlers
  })
