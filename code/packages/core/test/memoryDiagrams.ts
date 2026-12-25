import { DateTime, Effect, Layer, Option, Order, Result, Schema } from "effect"
import { type DiagramId, QuotaExceeded, type TutorEvent, WriteRefused } from "@tutor/domain"
import { decidePatchDiagram, decideRecordBoardAction, decideShowDiagram } from "@tutor/domain/deciders/diagram"
import { diagramIdFor, UnknownDiagram } from "@tutor/domain/diagram"
import { LearnerChange, LearnerTx } from "../src/index.ts"
import {
  DiagramStore,
  PatchDiagramInput,
  RecordActionInput,
  RecordedAction,
  ShowDiagramInput,
  StoredDiagram
} from "../src/ports/DiagramStore.ts"

const isQuotaExceeded = Schema.is(QuotaExceeded)

/** Diagrams in a Map beside the same journal, under the domain's own rules. */
export const MemoryDiagrams = Layer.effect(
  DiagramStore,
  Effect.map(LearnerTx, (tx) => {
    const kept = new Map<DiagramId, StoredDiagram>()
    const all = () => [...kept.values()]
    const existing = (diagramId: DiagramId) =>
      Result.fromOption(Option.fromUndefinedOr(kept.get(diagramId)), () => new UnknownDiagram({ diagramId }))
    const answering = <A, E>(events: Result.Result<ReadonlyArray<TutorEvent>, E | QuotaExceeded>, answer: A) =>
      Result.mapBoth(events, {
        onSuccess: (appended) => ({ change: LearnerChange.Append({ events: appended }), reply: () => answer }),
        onFailure: (error) => (isQuotaExceeded(error) ? new WriteRefused({ reason: error }) : error)
      })
    const keeping = <E>(events: Result.Result<ReadonlyArray<TutorEvent>, E | QuotaExceeded>, diagram: StoredDiagram) =>
      Result.map(answering(events, diagram), (decision) => {
        kept.set(diagram.diagramId, diagram)
        return decision
      })
    return DiagramStore.of({
      showDiagram: (value) =>
        tx.write({
          operation: "show_diagram",
          input: ShowDiagramInput,
          output: StoredDiagram,
          value,
          decide: ({ now, projection }) => {
            const { body, courseId, sessionId: session, skillId } = value
            const diagramId = diagramIdFor(value.eventId)
            const shownInCourse = all().filter((diagram) => diagram.courseId === courseId).length
            return keeping(decideShowDiagram(projection, { diagramId, session, courseId, skillId, shownInCourse }), {
              diagramId,
              courseId,
              skillId,
              revision: 1,
              updatedAt: now,
              body
            })
          }
        }),
      patchDiagram: (value) =>
        tx.write({
          operation: "patch_diagram",
          input: PatchDiagramInput,
          output: StoredDiagram,
          value,
          decide: ({ now, projection }) =>
            Result.flatMap(existing(value.diagramId), (before) => {
              const { body, expectedRevision, sessionId: session } = value
              const next = { ...before, revision: before.revision + 1, updatedAt: now, body }
              return keeping(decidePatchDiagram(projection, before, { session, expectedRevision }), next)
            })
        }),
      recordBoardAction: (value) =>
        tx.write({
          operation: "record_board_action",
          input: RecordActionInput,
          output: RecordedAction,
          value,
          decide: ({ now, projection }) =>
            Result.flatMap(existing(value.diagramId), (shown) => {
              const { diagramId, eventId, picked, revision, sessionId: session } = value
              const events = decideRecordBoardAction(projection, shown, { session, revision, picked })
              return answering(events, { eventId, diagramId, revision, picked, recordedAt: now })
            })
        }),
      getDiagram: ({ diagramId }) => Effect.sync(() => Option.fromUndefinedOr(kept.get(diagramId))),
      // Newest first, then by id, so a listing is stable.
      listDiagrams: ({ courseId, skillId }) =>
        Effect.sync(() =>
          all()
            .filter((diagram) => diagram.courseId === courseId && (skillId ?? diagram.skillId) === diagram.skillId)
            .toSorted(Order.flip(Order.Struct({ updatedAt: DateTime.Order, diagramId: Order.String })))
        )
    })
  })
)
