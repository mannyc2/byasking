/** The skill map editor's props, Model and messages, shared by its update and its view. */
import { SkillMapView } from "@tutor/core/capabilities/skillMap"
import { SkillId } from "@tutor/domain"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { applySteps, type Seeds, Step } from "./dagEditor.logic.ts"
import { SaveOutcome } from "./writes.ts"

export const DagProps = Schema.Struct({ map: SkillMapView })
export type DagProps = typeof DagProps.Type

/** What the editor has to say about the last thing tried. */
export const DagNotice = UiSchema.TaggedEnum({
  Refused: { reason: Schema.String },
  /** Someone else changed the map since it was read. */
  Conflict: {},
  Saved: { count: Schema.Int },
  Unavailable: {},
  Failed: { status: Schema.Int }
})
export type DagNotice = typeof DagNotice.Type

export const DagModel = Schema.Struct({
  /** The map as the last save left it, until the course is read again. */
  saved: Schema.NullOr(SkillMapView),
  /** What the owner has done since, not yet sent. */
  steps: Schema.Array(Step),
  selected: Schema.NullOr(SkillId),
  newName: Schema.String,
  renameTo: Schema.String,
  firstPart: Schema.String,
  secondPart: Schema.String,
  notice: Schema.NullOr(DagNotice),
  saving: Schema.Boolean
})
export type DagModel = typeof DagModel.Type

export const DagMessage = UiSchema.TaggedEnum({
  PressedSkill: { skillId: SkillId },
  TypedNewName: { value: Schema.String },
  PressedAdd: {},
  TypedRename: { value: Schema.String },
  PressedRename: {},
  TypedFirstPart: { value: Schema.String },
  TypedSecondPart: { value: Schema.String },
  PressedSplit: {},
  PressedMove: { by: Schema.Literals([-1, 1]) },
  ToggledNeed: { prerequisite: SkillId },
  PressedUndo: {},
  PressedReset: {},
  PressedSave: {},
  SaveEnded: { outcome: SaveOutcome },
  PressedReload: {}
})
export type DagMessage = typeof DagMessage.Type

export const emptyDag: DagModel = {
  saved: null,
  steps: [],
  selected: null,
  newName: "",
  renameTo: "",
  firstPart: "",
  secondPart: "",
  notice: null,
  saving: false
}

/** The map the edits start from: the last save, unless the course has been read again since. */
export const baseMap = (props: DagProps, model: Pick<DagModel, "saved">): SkillMapView =>
  model.saved !== null && model.saved.version >= props.map.version ? model.saved : props.map

/** The map as it will be once every pending step is saved. */
export const shownSkills = (props: DagProps, model: DagModel): Seeds =>
  applySteps(baseMap(props, model).skills, model.steps)
