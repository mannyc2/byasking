import { Effect } from "effect"
import type { LiveChange } from "@tutor/core"
import { BoardMethods } from "./boardRpc.ts"
import { BeatsRepo, stageOver } from "./repos/beats.ts"
import { DiagramsRepo } from "./repos/diagrams.ts"
import { SkillMapsRepo } from "./repos/skillMaps.ts"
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
    const handlers: HandlersOf<typeof BoardMethods> = {
      ...stage,
      showDiagram: ({ input, principal }) => armed(diagrams.storeFor(principal).show(input)),
      patchDiagram: ({ input, principal }) => armed(diagrams.storeFor(principal).patch(input)),
      recordBoardAction: ({ input, principal }) => armed(diagrams.storeFor(principal).recordAction(input)),
      getDiagram: ({ diagramId }) => diagrams.get(diagramId),
      listDiagrams: ({ courseId, skillId }) =>
        skillId === null ? diagrams.listForCourse(courseId) : diagrams.listForCourse(courseId, skillId),
      editSkillMap: ({ input, principal }) =>
        Effect.tap(maps.edit(principal, input), ({ map, replayed, seq }) =>
          replayed ? Effect.void : changed([{ _tag: "ProjectionChanged", courseId: map.courseId, seq }])
        ),
      exportBoard: () =>
        Effect.map(Effect.all([beats.exportAll, diagrams.listAll], { concurrency: 1 }), ([stages, all]) => ({
          ...stages,
          diagrams: all
        }))
    }
    return handlers
  })
