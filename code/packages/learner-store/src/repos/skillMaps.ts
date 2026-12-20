import { Context, Effect, HashMap, Layer, Option, Schema } from "effect"
import { and, eq, inArray } from "drizzle-orm"
import {
  findSkill,
  IdempotencyConflict,
  type LearnerProjection,
  Level,
  QuotaExceeded,
  RateLimited,
  type TutorEvent,
  WriteRefused
} from "@tutor/domain"
import {
  currentSkillMap,
  decideEditSkillMap,
  type EditSkillMapError,
  type SkillMapEdited
} from "@tutor/domain/deciders/skillMapEdit"
import { CurrentPrincipal, type Principal } from "@tutor/core"
import { EditSkillMap, SkillMapEditor, SkillMapView, toSkillMapEdit } from "@tutor/core/capabilities/skillMap"
import { dieOnDbError, LearnerDb } from "../db/client.ts"
import { skillState } from "../db/schema.ts"
import { LearnerTx } from "../tx.ts"

/**
 * An edit as the log keeps it: the course enrolled again at the next version with its whole new map, and each part of
 * a split skill placed at the level the skill had, so splitting one never costs the learner their standing.
 */
const eventsFor = (projection: LearnerProjection, edited: SkillMapEdited): ReadonlyArray<TutorEvent> => {
  const { courseId } = edited
  const title = Option.match(HashMap.get(projection.courses, courseId), { onNone: () => "", onSome: (c) => c.title })
  const placed = edited.carried.flatMap(({ from, to }) => {
    const level = Option.match(findSkill(projection, courseId, from), { onNone: () => 0, onSome: (s) => s.level })
    return level === 0
      ? []
      : to.map((skillId): TutorEvent => ({
          _tag: "LevelChanged",
          courseId,
          skillId,
          from: Level.make(0),
          to: Level.make(level),
          reason: "placement"
        }))
  })
  return [{ _tag: "Enrolled", courseId, title, version: edited.version, skills: edited.skills }, ...placed]
}

const refusing = <E>(error: E | IdempotencyConflict | RateLimited | QuotaExceeded): E | WriteRefused =>
  error instanceof IdempotencyConflict || error instanceof RateLimited || error instanceof QuotaExceeded
    ? new WriteRefused({ reason: error })
    : error

const encodeArgs = (input: EditSkillMap) => Effect.orDie(Schema.encodeEffect(Schema.toCodecJson(EditSkillMap))(input))

/** The map as it stands, for an edit that changed nothing: the decider has seen the course, at this version. */
const unchanged = (projection: LearnerProjection, { courseId, expectedVersion }: EditSkillMap): SkillMapView => ({
  courseId,
  version: expectedVersion,
  skills: Option.match(currentSkillMap(projection, courseId), { onNone: () => [], onSome: ({ skills }) => skills })
})

export interface SkillMapEdit {
  readonly map: SkillMapView
  readonly seq: number
  readonly replayed: boolean
}

/**
 * The learner's own copies of their courses' maps. An edit runs inside `LearnerTx.write`: decided on the projection,
 * appended as a re-enrolment, idempotent by `eventId`, with the rows of any skill it dropped deleted in the same
 * transaction.
 */
export class SkillMapsRepo extends Context.Service<
  SkillMapsRepo,
  {
    /** The map after the edit, the log's last seq, and whether this was a retry the log had already answered. */
    readonly edit: (
      principal: Principal,
      input: EditSkillMap
    ) => Effect.Effect<SkillMapEdit, EditSkillMapError | WriteRefused>
  }
>()("@tutor/learner-store/repos/skillMaps/SkillMapsRepo") {
  static readonly layer = Layer.effect(
    SkillMapsRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const tx = yield* LearnerTx

      const edit = Effect.fn("SkillMapsRepo.edit")(function* (principal: Principal, input: EditSkillMap) {
        const { courseId, expectedVersion } = input
        const request = { principal, key: input.eventId, tool: "edit_skill_map", output: SkillMapView }
        const result = yield* tx
          .write({ ...request, args: yield* encodeArgs(input) }, ({ projection }) =>
            Effect.gen(function* () {
              const command = { courseId, expectedVersion, edit: toSkillMapEdit(input.edit) }
              const [edited] = yield* Effect.fromResult(decideEditSkillMap(projection, command))
              if (edited === undefined) return { events: [], respond: () => unchanged(projection, input) }
              if (edited.removed.length > 0) {
                yield* db
                  .delete(skillState)
                  .where(and(eq(skillState.courseId, courseId), inArray(skillState.skillId, [...edited.removed])))
              }
              const view: SkillMapView = { courseId, version: edited.version, skills: edited.skills }
              return { events: eventsFor(projection, edited), respond: () => view }
            })
          )
          .pipe(Effect.mapError(refusing), dieOnDbError)
        return { map: result.output, seq: result.seq, replayed: result.replayed || result.appended.length === 0 }
      })

      return SkillMapsRepo.of({ edit })
    })
  )

  /** The caller's `SkillMapEditor`, over this learner's repo. */
  static readonly asEditor = Layer.effect(
    SkillMapEditor,
    Effect.gen(function* () {
      return skillMapEditorFor(yield* SkillMapsRepo, yield* CurrentPrincipal)
    })
  )
}

/** The repo bound to one caller, as `SkillMapEditor` has it. */
export const skillMapEditorFor = (repo: SkillMapsRepo["Service"], principal: Principal): SkillMapEditor["Service"] =>
  SkillMapEditor.of({ edit: (input) => Effect.map(repo.edit(principal, input), ({ map }) => map) })
