/** The publish panel's props, Model and messages, shared by its update and its view. */
import { Visibility } from "@tutor/core/capabilities/catalogue"
import { CourseId, SkillSeed } from "@tutor/domain"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"

export const PublishProps = Schema.Struct({ courseId: CourseId, skills: Schema.Array(SkillSeed) })

export const PublishState = UiSchema.TaggedEnum({
  Idle: {},
  Publishing: {},
  Published: { version: Schema.Int, visibility: Visibility },
  /** Not sent: why, in a sentence. */
  Refused: { reason: Schema.String },
  Unavailable: {},
  Failed: { status: Schema.Int }
})
export type PublishState = typeof PublishState.Type

export const CopyState = UiSchema.TaggedEnum({ Idle: {}, Copied: {}, Failed: {} })
export type CopyState = typeof CopyState.Type

export const PublishModel = Schema.Struct({
  /** Null until the owner picks: what the course is shared as now. */
  visibility: Schema.NullOr(Visibility),
  rights: Schema.Boolean,
  summary: Schema.String,
  state: PublishState,
  copy: CopyState
})
export type PublishModel = typeof PublishModel.Type

export const PublishMessage = UiSchema.TaggedEnum({
  PickedVisibility: { value: Visibility },
  ToggledRights: { checked: Schema.Boolean },
  TypedSummary: { value: Schema.String },
  PressedPublish: {},
  Published: { version: Schema.Int, visibility: Visibility },
  FailedPublish: { status: Schema.Int },
  PressedCopy: {},
  Copied: {},
  FailedCopy: {}
})
export type PublishMessage = typeof PublishMessage.Type

export const emptyPublish: PublishModel = {
  visibility: null,
  rights: false,
  summary: "",
  state: PublishState.Idle(),
  copy: CopyState.Idle()
}

/** Why the server didn't share it, from its status. */
export const publishFailureWords = (status: number): string => {
  switch (status) {
    case 0:
      return "The tutor couldn't be reached. Nothing was shared. Try again."
    case 403:
      return "Only the course's owner can share it, and a public course needs your word on its texts."
    case 400:
    case 422:
      return "The server couldn't take this version. Check the summary has no links or markup."
    default:
      return "It wasn't shared. Try again in a minute."
  }
}
