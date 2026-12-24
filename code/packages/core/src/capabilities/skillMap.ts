import { Context, Effect, Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract, modelText } from "@tutor/capability"
import {
  CourseId,
  CourseVersion,
  EventId,
  Name,
  SkillId,
  SkillSeed,
  VersionConflict,
  type WriteRefused
} from "@tutor/domain"
import type { EditSkillMapError, SkillMapEdit } from "@tutor/domain/deciders/skillMapEdit"
import { Declared, writeRefusals } from "../declared.ts"

/** A new skill's id: short, lowercase, as `create_course` takes them. */
const NewSkillId = SkillId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/u))
const Prerequisites = Schema.Array(SkillId).check(Schema.isMaxLength(50))

/** The edits, as callers send them: the domain's `SkillMapEdit`, with the bounds `create_course` puts on a map. */
export const SkillMapChange = Schema.TaggedUnion({
  AddSkill: { skillId: NewSkillId, name: Name, prerequisites: Prerequisites, after: Schema.NullOr(SkillId) },
  RenameSkill: { skillId: SkillId, name: Name },
  SplitSkill: {
    skillId: SkillId,
    into: Schema.Array(Schema.Struct({ id: NewSkillId, name: Name })).check(
      Schema.isMinLength(2),
      Schema.isMaxLength(10)
    )
  },
  ReorderSkills: { order: Schema.Array(SkillId).check(Schema.isMaxLength(200)) },
  UpdatePrerequisites: { skillId: SkillId, prerequisites: Prerequisites }
})

export const EditSkillMap = Schema.Struct({
  eventId: EventId,
  courseId: CourseId,
  /** The course's version from get_course: an edit to a map that has moved on since is refused. */
  expectedVersion: CourseVersion,
  edit: SkillMapChange
})
export type EditSkillMap = typeof EditSkillMap.Type

// Every change the schema lets through is one the domain decides.
export const toSkillMapEdit = (change: EditSkillMap["edit"]): SkillMapEdit => change

export const SkillMapView = Schema.Struct({
  courseId: CourseId,
  version: CourseVersion,
  /** Every skill, in the order the tutor teaches them. */
  skills: Schema.Array(SkillSeed)
})
export type SkillMapView = typeof SkillMapView.Type

/** The learner's own copy of their courses' maps. Each edit moves the map to its next version. */
export class SkillMapEditor extends Context.Service<
  SkillMapEditor,
  {
    readonly edit: (input: EditSkillMap) => Effect.Effect<SkillMapView, EditSkillMapError | WriteRefused>
  }
>()("@tutor/core/capabilities/skillMap/SkillMapEditor") {}

export const editSkillMap = defineContract("edit_skill_map", {
  description:
    "Change the learner's own copy of a course's skill map: add, rename or split a skill, reorder the skills, or " +
    "change what a skill needs first. expectedVersion is the version get_course gave; if the map has moved on, " +
    "read it again. Send a new eventId; reuse it only when retrying.",
  scope: "tutor:write",
  input: EditSkillMap,
  output: SkillMapView,
  errors: [
    Declared.UnknownCourse,
    Declared.UnknownSkill,
    VersionConflict.pipe(HttpApiSchema.status(409)),
    Declared.InvalidSkillMap,
    Declared.TextRejected,
    ...writeRefusals
  ],
  annotations: { title: "Edit a skill map", readOnly: false, destructive: false, idempotent: true },
  dependencies: [SkillMapEditor],
  http: { method: "POST", path: "/api/courses/:courseId/skills" },
  mcp: {
    exposed: true,
    toModelOutput: ({ skills, version }) => modelText(`The map is at version ${version}, with ${skills.length} skills.`)
  }
})

export const SkillMaps = editSkillMap.layer((input) =>
  SkillMapEditor.use((editor) => editor.edit(input)).pipe(Effect.unwrapReason("WriteRefused"))
)
