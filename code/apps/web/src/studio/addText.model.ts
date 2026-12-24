/** The add-a-text dialog's Model and messages, shared by its update and its view. */
import { TextDescription } from "@tutor/core/capabilities/authoring"
import { Marking } from "@tutor/core/corpus/markings"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Preview, TextDetails } from "./texts.logic.ts"

export const Step = UiSchema.TaggedEnum({
  /** Waiting for the words. */
  Giving: {},
  /** The model is reading what the text is. */
  Reading: {},
  /** What was found, to check before it's added. */
  Checking: {},
  Adding: {}
})

export const AddTextModel = Schema.Struct({
  step: Step,
  text: Schema.String,
  /** The file it came from, which names it when nothing in it does. */
  file: Schema.NullOr(Schema.String),
  details: TextDetails,
  splitter: Marking,
  /** The text as `splitter` cuts it. It's kept, since a long text takes too long to cut again for each letter typed. */
  preview: Preview,
  /** What the text itself didn't say, which stays asked for once it's answered. */
  missing: Schema.Struct({ title: Schema.Boolean, licence: Schema.Boolean }),
  /** Every detail is open to change, not only what's missing. */
  correcting: Schema.Boolean,
  problem: Schema.NullOr(Schema.String)
})
export type AddTextModel = typeof AddTextModel.Type

export const Field = Schema.Literals(["title", "translator", "edition", "licence"])

export const AddTextMessage = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  DroppedText: { value: Schema.String },
  /** A drag that carried only a web page's markup. */
  DroppedPage: {},
  PressedChooseFile: {},
  GotFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  ReadFile: { name: Schema.String, text: Schema.String },
  FailedRead: { name: Schema.String },
  PressedNext: {},
  /** `null` when the model gave nothing, so the owner fills it in. */
  Described: { details: Schema.NullOr(TextDescription) },
  Changed: { field: Field, value: Schema.String },
  PickedSplitter: { value: Marking },
  PressedCorrect: {},
  PressedBack: {},
  PressedAdd: {},
  Added: {},
  FailedAdd: { status: Schema.Int },
  PressedClose: {}
})
export type AddTextMessage = typeof AddTextMessage.Type
