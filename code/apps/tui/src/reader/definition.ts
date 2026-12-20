/** What the reader screen keeps, reads and hears. */
import { OpenTui } from "@effect/ui-opentui"
import { CourseId } from "@tutor/domain"
import { PassageState } from "@tutor/ui/corpus/logic"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { UiSchema } from "effect/ui"
import { GetMarks, Marks, NO_MARKS } from "../marks.ts"
import { ListSources, ReadPassage, SearchTexts } from "../queries.ts"
import { passageFor } from "../views/reader.ts"

export const ReaderMessage = UiSchema.TaggedEnum({
  PressedJump: {},
  TypedJump: { value: Schema.String },
  SubmittedJump: {},
  PressedFind: {},
  TypedFind: { value: Schema.String },
  SubmittedFind: {},
  ToggledContents: { open: Schema.Boolean },
  PressedUnit: { ref: Schema.String },
  PressedHighlight: {},
  PressedNote: {},
  TypedNote: { draft: Schema.String },
  SavedNote: {},
  CancelledNote: {},
  ToggledNoteMenu: { ref: Schema.String, open: Schema.Boolean },
  PickedNoteAction: { ref: Schema.String, action: Schema.String },
  FailedKeep: {},
  PressedRetry: {}
})

export const READER = "reader"
export const FIND = "find"

export const sourceIn = (
  sources: AsyncResult.AsyncResult<typeof ListSources.success.Type, unknown>,
  sourceId: string
) => Option.getOrUndefined(AsyncResult.value(sources))?.find((source) => source.sourceId === sourceId)

export const ReaderDefinition = OpenTui.component({
  name: "ReaderScreen",
  props: Schema.Struct({ courseId: CourseId, sourceId: Schema.String, ref: Schema.optional(Schema.String) }),
  model: Schema.Struct({
    jump: Schema.String,
    find: Schema.String,
    /** The words being looked for, once they're sent. */
    asked: Schema.String,
    contents: Schema.Boolean,
    passage: PassageState,
    /** What the learner marked since the screen opened, over what was kept. */
    marks: Schema.NullOr(Marks),
    /** The unit whose note is being written, and what's written so far. */
    editing: Schema.NullOr(Schema.Struct({ ref: Schema.String, draft: Schema.String })),
    noteMenu: Schema.NullOr(Schema.String),
    unkept: Schema.Boolean
  }),
  message: ReaderMessage,
  queries: {
    sources: { query: ListSources, args: ({ props }) => ({ courseId: props.courseId }) },
    kept: { query: GetMarks, args: ({ props }) => ({ courseId: props.courseId, sourceId: props.sourceId }) },
    passage: {
      query: ReadPassage,
      args: ({ props: { courseId, ref, sourceId }, queries }) => {
        const asked = passageFor(sourceIn(queries.sources, sourceId), ref)
        return asked === undefined ? undefined : { courseId, sourceId, ref: asked }
      }
    },
    found: {
      query: SearchTexts,
      args: ({ model, props }) => (model.asked === "" ? undefined : { courseId: props.courseId, query: model.asked })
    }
  }
})

type Kept = { readonly kept: AsyncResult.AsyncResult<Marks, unknown> }

/** What's marked now: what the learner did here, or else what was kept. */
export const marksNow = (marks: Marks | null, { kept }: Kept) =>
  marks ?? Option.getOrElse(AsyncResult.value(kept), () => NO_MARKS)

export const unitsNow = ({
  passage
}: {
  readonly passage?: AsyncResult.AsyncResult<typeof ReadPassage.success.Type, unknown>
}) => (passage === undefined ? [] : (Option.getOrUndefined(AsyncResult.value(passage))?.units ?? []))
