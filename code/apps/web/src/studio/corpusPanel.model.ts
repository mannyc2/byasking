/** The texts panel's Model and messages, shared by its update and its view. */
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { CitationAnswer } from "./api.ts"
import { Splitter } from "./corpusPanel.logic.ts"

/** Where adding the pasted text has got. */
export const AddState = UiSchema.TaggedEnum({
  Idle: {},
  Adding: {},
  Added: { title: Schema.String, reused: Schema.Boolean },
  /** Not sent: what is missing, in a sentence. */
  Refused: { reason: Schema.String },
  Unavailable: {},
  Failed: { status: Schema.Int }
})
export type AddState = typeof AddState.Type

/** What testing a citation found, and whether the server checked it or this page did. */
export const CheckState = UiSchema.TaggedEnum({
  Idle: {},
  Checking: {},
  Passed: { refs: Schema.Array(Schema.String), here: Schema.Boolean },
  Refused: { problems: Schema.Array(Schema.String), here: Schema.Boolean },
  Failed: { status: Schema.Int }
})
export type CheckState = typeof CheckState.Type

/** A file being read into the text box. The file itself stays out of the Model: only its name is kept. */
export const FileState = UiSchema.TaggedEnum({
  Idle: {},
  Reading: { name: Schema.String },
  Read: { name: Schema.String },
  /** Not read: why, in a sentence. */
  Refused: { reason: Schema.String }
})
export type FileState = typeof FileState.Type

export const CorpusModel = Schema.Struct({
  text: Schema.String,
  splitter: Splitter,
  /** Picked by the owner, so a new paste doesn't change it. */
  chosen: Schema.Boolean,
  title: Schema.String,
  licence: Schema.String,
  edition: Schema.String,
  translator: Schema.String,
  adding: AddState,
  file: FileState,
  beat: Schema.String,
  check: CheckState
})
export type CorpusModel = typeof CorpusModel.Type

export const CorpusMessage = UiSchema.TaggedEnum({
  TypedText: { value: Schema.String },
  DroppedText: { value: Schema.String },
  /** A drag that carried only a web page's markup. */
  DroppedPage: {},
  /** Dropped on the text box, or chosen in the picker. None when the picker was dismissed. */
  GotFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  PressedChooseFile: {},
  ReadFile: { name: Schema.String, text: Schema.String },
  FailedRead: { name: Schema.String },
  PickedSplitter: { value: Splitter },
  TypedTitle: { value: Schema.String },
  TypedLicence: { value: Schema.String },
  TypedEdition: { value: Schema.String },
  TypedTranslator: { value: Schema.String },
  PressedAdd: {},
  AddedSource: { title: Schema.String, reused: Schema.Boolean },
  FailedAdd: { status: Schema.Int },
  TypedBeat: { value: Schema.String },
  PressedCheck: {},
  CheckedBeat: { answer: CitationAnswer },
  FailedCheck: { status: Schema.Int },
  PressedRetrySources: {}
})
export type CorpusMessage = typeof CorpusMessage.Type

export const emptyCorpus: CorpusModel = {
  text: "",
  splitter: "heading",
  chosen: false,
  title: "",
  licence: "",
  edition: "",
  translator: "",
  adding: AddState.Idle(),
  file: FileState.Idle(),
  beat: "",
  check: CheckState.Idle()
}

/** Why an added text wasn't taken, from the status the server answered. */
export const addFailureWords = (status: number): string => {
  switch (status) {
    case 0:
      return "The tutor couldn't be reached. Nothing was added. Try again."
    case 403:
      return "Only the course's owner can add texts to it."
    case 400:
    case 422:
      return "The server couldn't read this text. Check the title and licence have no links or markup."
    default:
      return "The text wasn't added. Try again in a minute."
  }
}
