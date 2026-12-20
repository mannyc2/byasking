import { Effect, Layer, Result } from "effect"
import { InvalidBoardAction, StaleDiagramRevision, UnknownDiagram } from "@tutor/domain/diagram"
import { DiagramStore, type StoredDiagram } from "../ports/DiagramStore.ts"
import {
  checkDiagram,
  getDiagram,
  guideDiagram,
  listDiagrams,
  patchDiagram,
  recordBoardAction,
  showDiagram
} from "./diagramContracts.ts"
import { DiagramEngine } from "./diagramEngine.ts"
import type {
  CheckDiagram,
  GetDiagram,
  ListDiagrams,
  PatchDiagram,
  RecordBoardAction,
  ShowDiagram
} from "./diagramViews.ts"

export * from "./diagramContracts.ts"
export * from "./diagramViews.ts"

/** Every diagram tool, for the MCP toolkit. */
export const diagramToolContracts = [
  guideDiagram,
  checkDiagram,
  showDiagram,
  patchDiagram,
  recordBoardAction,
  getDiagram,
  listDiagrams
] as const

/** The diagram tools by the API group each joins. */
export const diagramHttpContracts = {
  read: [guideDiagram, checkDiagram, getDiagram, listDiagrams],
  write: [showDiagram, patchDiagram, recordBoardAction]
} as const

const stored = (diagramId: StoredDiagram["diagramId"]) =>
  DiagramStore.use((store) => store.get(diagramId)).pipe(
    Effect.flatMap(Effect.fromOption(() => new UnknownDiagram({ diagramId })))
  )

const Show = showDiagram.layer(
  Effect.map(Effect.service(DiagramEngine), (engine) =>
    Effect.fn("show_diagram")(function* ({ courseId, eventId, sessionId, skillId, source, title }: ShowDiagram) {
      const { body, report } = yield* engine.check(source, title)
      if (Result.isFailure(body)) return yield* body.failure
      const shown = yield* DiagramStore.use((store) =>
        store.show({ eventId, sessionId, courseId, skillId, body: body.success })
      ).pipe(Effect.unwrapReason("WriteRefused"))
      const { outline, type } = shown.body
      return {
        diagramId: shown.diagramId,
        revision: shown.revision,
        type,
        title: shown.body.title,
        outline,
        warnings: report.problems
      }
    })
  )
)

const Patch = patchDiagram.layer(
  Effect.map(Effect.service(DiagramEngine), (engine) =>
    Effect.fn("patch_diagram")(function* ({ diagramId, eventId, expectedRevision, patch, sessionId }: PatchDiagram) {
      const existing = yield* stored(diagramId)
      // A patch is made against what it read: one against an older revision would land somewhere else.
      if (existing.revision !== expectedRevision) {
        return yield* new StaleDiagramRevision({ diagramId, expected: expectedRevision, current: existing.revision })
      }
      const revised = yield* engine.revise(existing.body, patch)
      const next = yield* DiagramStore.use((store) =>
        store.patch({ eventId, sessionId, diagramId, expectedRevision, body: revised.body })
      ).pipe(Effect.unwrapReason("WriteRefused"))
      return {
        diagramId,
        revision: next.revision,
        outline: next.body.outline,
        undo: revised.undo,
        warnings: revised.warnings
      }
    })
  )
)

const Record = recordBoardAction.layer(
  Effect.map(Effect.service(DiagramEngine), (engine) =>
    Effect.fn("record_board_action")(function* ({
      action,
      diagramId,
      eventId,
      revision,
      sessionId
    }: RecordBoardAction) {
      const existing = yield* stored(diagramId)
      const picked = action.picked.length > 0 ? action.picked : [action.part]
      // Parts can be told only on the revision the store still has; an older one's were checked when it was shown.
      if (revision === existing.revision) {
        const keys = yield* engine.partKeys(existing.body)
        const unknown = picked.filter((key) => !keys.has(key.trim()))
        if (unknown.length > 0) {
          return yield* new InvalidBoardAction({
            reason: `${diagramId} at revision ${revision} has no part ${unknown.join(", ")}`
          })
        }
      }
      const recorded = yield* DiagramStore.use((store) =>
        store.recordAction({ eventId, sessionId, diagramId, revision, picked })
      ).pipe(Effect.unwrapReason("WriteRefused"))
      return { eventId: recorded.eventId, diagramId, revision: recorded.revision, picked: recorded.picked }
    })
  )
)

const Get = getDiagram.layer(
  Effect.map(Effect.service(DiagramEngine), (engine) =>
    Effect.fn("get_diagram")(function* ({ diagramId, format }: GetDiagram) {
      const diagram = yield* stored(diagramId)
      const svg = format === "svg" ? yield* engine.svg(diagram.body) : null
      return { ...diagram, svg }
    })
  )
)

const List = listDiagrams.layer(({ courseId, skillId }: ListDiagrams) =>
  DiagramStore.use((store) => store.listForCourse(courseId, skillId)).pipe(
    Effect.map((all) => ({
      diagrams: all.map(({ body, courseId, diagramId, revision, skillId, updatedAt }) => ({
        diagramId,
        courseId,
        skillId,
        revision,
        updatedAt,
        type: body.type,
        title: body.title
      }))
    }))
  )
)

/** Every diagram tool implemented over the caller's `DiagramStore`, drawing with effect-diagram's bundled face. */
export const DiagramCapabilities = Layer.mergeAll(
  guideDiagram.layer(Effect.map(Effect.service(DiagramEngine), (engine) => engine.guide)),
  checkDiagram.layer(
    Effect.map(
      Effect.service(DiagramEngine),
      (engine) =>
        ({ source }: CheckDiagram) =>
          Effect.map(engine.check(source), ({ report }) => report)
    )
  ),
  Show,
  Patch,
  Record,
  Get,
  List
).pipe(Layer.provide(DiagramEngine.layer))
