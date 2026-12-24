/** The real stage store over rows in a Ref, for tests in any package. */
import { Effect, Layer, Option, Ref, Semaphore } from "effect"
import type { SessionHandle } from "@tutor/domain"
import type { StageSession } from "@tutor/domain/deciders/stage"
import { type StageExport, type StageRows, StageStore } from "../src/ports/StageStore.ts"

const rowsFor = Effect.fnUntraced(function* (sessions: ReadonlyArray<StageSession>) {
  const lock = yield* Semaphore.make(1)
  const kept = yield* Ref.make<StageExport>({ beats: [], answers: [], ownNodes: [], steers: [] })
  const rows: StageRows = {
    atomic: (write) => lock.withPermit(write),
    load: (sessionId) =>
      Effect.map(Ref.get(kept), ({ answers, beats, ownNodes, steers }) => {
        const session = Option.fromNullishOr(sessions.find((open) => open.sessionId === sessionId))
        const here = (row: { readonly sessionId: SessionHandle }) => row.sessionId === sessionId
        return {
          session,
          beats: beats.filter(here),
          answers: answers.filter(here),
          ownNodes: ownNodes.filter(({ courseId }) => Option.exists(session, (open) => open.courseId === courseId)),
          steer: Option.fromNullishOr(steers.find(here))
        }
      }),
    save: (sessionId, { answer, beat, ownNodes = [], removed, steer }) =>
      Ref.update(kept, (now) => ({
        beats:
          beat === undefined
            ? now.beats
            : [...now.beats.filter(({ beatId }) => beatId !== beat.beatId), beat].sort((a, b) => a.seq - b.seq),
        answers: answer === undefined || now.answers.includes(answer) ? now.answers : [...now.answers, answer],
        ownNodes: [...now.ownNodes, ...ownNodes.filter((own) => !now.ownNodes.includes(own))].filter(
          ({ nodeId }) => nodeId !== removed
        ),
        steers: steer === undefined ? now.steers : [...now.steers.filter((s) => s.sessionId !== sessionId), steer]
      })),
    openSession: (courseId) =>
      Effect.succeed(Option.fromNullishOr(sessions.findLast((open) => open.courseId === courseId)?.sessionId)),
    ownNodes: (courseId) =>
      Effect.map(Ref.get(kept), ({ ownNodes }) => ownNodes.filter((own) => own.courseId === courseId)),
    all: Ref.get(kept)
  }
  return rows
})

/** A learner's stage. The sessions it's given are open for as long as it lives. */
export const MemoryStage = (sessions: ReadonlyArray<StageSession>) =>
  Layer.effect(
    StageStore,
    Effect.map(rowsFor(sessions), (rows) => StageStore.over(rows))
  )
