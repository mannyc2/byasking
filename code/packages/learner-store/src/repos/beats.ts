import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect"
import { and, asc, desc, eq, type SQL, sql } from "drizzle-orm"
import { CourseId, DiagramId, DiagramRevision, SessionHandle, SkillId } from "@tutor/domain"
import { LearnerAnswer, OwnNode, StageBeat, StageSteer } from "@tutor/domain/beat"
import type { LiveChange } from "@tutor/core"
import { type StageChange, type StageRows, StageStore } from "@tutor/core/ports/StageStore"
import { dieOnDbError, LearnerDb } from "../db/client.ts"
import { sessions, skillState, stageAnswers, stageBeats, stageOwnNodes, stageSteers } from "../db/schema.ts"
import { nowMs } from "../db/time.ts"
import { isOpen } from "./sessions.ts"

/** A learner's stages, whole. */
export interface StageExport {
  readonly beats: ReadonlyArray<StageBeat>
  readonly answers: ReadonlyArray<LearnerAnswer>
  readonly ownNodes: ReadonlyArray<OwnNode>
  readonly steers: ReadonlyArray<StageSteer>
}

/** Reads and writes the `body` a stage's row keeps its value in. */
const bodies = <A, I>(value: Schema.Codec<A, I>) => {
  const decode = Schema.decodeUnknownEffect(value)
  return {
    read: Effect.forEach((row: { readonly body: unknown }) => decode(row.body), { concurrency: 1 }),
    write: Schema.encodeEffect(value)
  }
}
const [beat, answer] = [bodies(StageBeat), bodies(LearnerAnswer)]
const [own, steer] = [bodies(OwnNode), bodies(StageSteer)]

/**
 * A learner's stages: each session's beats, what they answered, and what of theirs stays on a course's maps. Whether a
 * session is open, it reads from `sessions`.
 */
export class BeatsRepo extends Context.Service<
  BeatsRepo,
  StageRows & {
    /** Every row of every stage, oldest first, for the learner's export. */
    readonly exportAll: Effect.Effect<StageExport>
  }
>()("@tutor/learner-store/repos/beats/BeatsRepo") {
  static readonly layer = Layer.effect(
    BeatsRepo,
    Effect.gen(function* () {
      const { db, transaction } = yield* LearnerDb

      /** The open session seen last. */
      const findOpen = Effect.fnUntraced(function* (which: SQL) {
        const rows = yield* db
          .select({ sessionId: sessions.sessionId, courseId: sessions.courseId })
          .from(sessions)
          .where(and(which, yield* isOpen))
          .orderBy(desc(sessions.lastSeenAt), desc(sessions.startedAt))
          .limit(1)
        return Option.map(Arr.head(rows), (row) => ({
          sessionId: SessionHandle.make(row.sessionId),
          courseId: CourseId.make(row.courseId)
        }))
      })

      const ownNodes = Effect.fnUntraced(function* (courseId: CourseId) {
        const here = eq(stageOwnNodes.courseId, courseId)
        return yield* own.read(yield* db.select().from(stageOwnNodes).where(here).orderBy(asc(stageOwnNodes.seq)))
      }, Effect.orDie)

      const load = Effect.fn("BeatsRepo.load")(function* (sessionId: SessionHandle) {
        const open = yield* findOpen(eq(sessions.sessionId, sessionId))
        const beats = db.select().from(stageBeats).where(eq(stageBeats.sessionId, sessionId))
        const answers = db.select().from(stageAnswers).where(eq(stageAnswers.sessionId, sessionId))
        const steers = db.select().from(stageSteers).where(eq(stageSteers.sessionId, sessionId))
        const kept = {
          beats: yield* beat.read(yield* beats.orderBy(asc(stageBeats.seq))),
          answers: yield* answer.read(yield* answers.orderBy(asc(stageAnswers.seq))),
          steer: Arr.head(yield* steer.read(yield* steers))
        }
        if (Option.isNone(open)) return { ...kept, session: Option.none(), ownNodes: [] }
        const { courseId } = open.value
        const skills = yield* db
          .select({ skillId: skillState.skillId })
          .from(skillState)
          .where(eq(skillState.courseId, courseId))
        return {
          ...kept,
          session: Option.some({ ...open.value, skills: skills.map(({ skillId }) => SkillId.make(skillId)) }),
          ownNodes: yield* ownNodes(courseId)
        }
      }, Effect.orDie)

      const save = Effect.fn("BeatsRepo.save")(function* (sessionId: SessionHandle, change: StageChange) {
        // Anything that happens on its stage keeps a session alive, as its checks do.
        const [session] = yield* db
          .update(sessions)
          .set({ lastSeenAt: sql`max(${sessions.lastSeenAt}, ${yield* nowMs})` })
          .where(eq(sessions.sessionId, sessionId))
          .returning({ courseId: sessions.courseId })
        if (session === undefined) return yield* Effect.die(`There is no session ${sessionId} to keep a stage for`)
        const { courseId } = session
        if (change.beat !== undefined) {
          const { beatId, seq } = change.beat
          const body = yield* beat.write(change.beat)
          yield* db
            .insert(stageBeats)
            .values({ beatId, sessionId, courseId, seq, body })
            .onConflictDoUpdate({ target: stageBeats.beatId, set: { body } })
        }
        if (change.answer !== undefined) {
          const { answerId } = change.answer
          const body = yield* answer.write(change.answer)
          yield* db
            .insert(stageAnswers)
            .values({ answerId, sessionId, courseId, body })
            .onConflictDoNothing({ target: stageAnswers.answerId })
        }
        for (const node of change.ownNodes ?? []) {
          yield* db
            .insert(stageOwnNodes)
            .values({ nodeId: node.nodeId, courseId, body: yield* own.write(node) })
            .onConflictDoNothing({ target: stageOwnNodes.nodeId })
        }
        if (change.steer !== undefined) {
          const body = yield* steer.write(change.steer)
          yield* db
            .insert(stageSteers)
            .values({ sessionId, courseId, body })
            .onConflictDoUpdate({ target: stageSteers.sessionId, set: { body } })
        }
        if (change.removed !== undefined) {
          yield* db.delete(stageOwnNodes).where(eq(stageOwnNodes.nodeId, change.removed))
        }
      }, Effect.orDie)

      const exportAll = Effect.gen(function* () {
        const { sessionId, seq } = stageBeats
        const beats = yield* db.select().from(stageBeats).orderBy(asc(sessionId), asc(seq))
        const answers = yield* db.select().from(stageAnswers).orderBy(asc(stageAnswers.seq))
        const nodes = yield* db.select().from(stageOwnNodes).orderBy(asc(stageOwnNodes.seq))
        const steers = yield* db.select().from(stageSteers).orderBy(asc(stageSteers.sessionId))
        return {
          beats: yield* beat.read(beats),
          answers: yield* answer.read(answers),
          ownNodes: yield* own.read(nodes),
          steers: yield* steer.read(steers)
        }
      }).pipe(Effect.orDie, Effect.withSpan("BeatsRepo.exportAll"))

      return BeatsRepo.of({
        exportAll,
        atomic: (write) => dieOnDbError(transaction(write)),
        load,
        save,
        openSession: Effect.fn("BeatsRepo.openSession")(function* (courseId) {
          return Option.map(yield* findOpen(eq(sessions.courseId, courseId)), ({ sessionId }) => sessionId)
        }, Effect.orDie),
        ownNodes
      })
    })
  )
}

/** What a write to the stage tells the learner's open pages: which beat is up, as the board's change. */
export const beatChanged = ({ beatId, courseId, revision }: StageBeat): LiveChange => ({
  _tag: "DiagramChanged",
  diagramId: DiagramId.make(beatId),
  courseId,
  revision: DiagramRevision.make(revision)
})

/** `StageStore` over the repository, telling `changed` what moved after each write that went through. */
export const stageOver = (
  rows: BeatsRepo["Service"],
  changed: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>
): StageStore["Service"] => StageStore.over(rows, (current) => changed([beatChanged(current)]))
