/** A source of a course to read through, with the learner's highlights and notes, and a jump to any reference. */
import { readAgain } from "./readAgain.ts"
import type { WholeSource } from "@tutor/core/capabilities/coursePages"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseId } from "@tutor/domain"
import { jumpTo, PassageNoteState, PassageState, pressUnit, ReaderState } from "@tutor/ui/corpus/logic"
import { Result, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { apiQuery } from "./api.ts"
import {
  KeepMarks,
  Marks,
  NO_MARKS,
  noteOn,
  picked,
  type Place,
  RestoreMarks,
  withHighlights,
  withNote
} from "./marks.ts"

/** A source of the course, whole. */
export class ReadSource extends apiQuery<ReadSource>()("open", "read_source", { staleTime: "10 minutes" }) {}

/** The source's facts, leaving out the ones it doesn't have. */
export const detailsOf = ({ edition, licence, translator }: Omit<WholeSource["source"], "sourceId" | "title">) => ({
  edition,
  ...(translator === "" ? {} : { translator }),
  ...(licence === "" ? {} : { licence })
})

const keep = ({ courseId, sourceId }: Place, marks: Marks) =>
  KeepMarks.make({ courseId, sourceId, marks }).pipe(Command.asNoop)

export const ReaderMessage = UiSchema.TaggedEnum({
  Restored: { marks: Marks },
  TypedJump: { value: Schema.String },
  SubmittedJump: {},
  ToggledContents: { open: Schema.Boolean },
  PressedUnit: { ref: Schema.String },
  PressedHighlight: {},
  PressedNote: {},
  PressedShow: {},
  TypedNote: { draft: Schema.String },
  SavedNote: {},
  CancelledNote: {},
  ToggledNoteMenu: { ref: Schema.String, open: Schema.Boolean },
  PickedNoteAction: { ref: Schema.String, action: Schema.String },
  ClosedSheet: {},
  PressedRetry: {}
})

/** The unit whose note is being written, and what's written so far. */
export const Editing = Schema.NullOr(Schema.Struct({ ref: Schema.String, draft: Schema.String }))

const ReaderModel = Schema.Struct({
  /** The place the reader is at: the link's, then each jump's. */
  at: Schema.NullOr(Schema.String),
  jump: Schema.String,
  jumpError: Schema.NullOr(Schema.String),
  contents: Schema.Boolean,
  passage: PassageState,
  marks: Marks,
  editing: Editing,
  noteMenu: Schema.NullOr(Schema.String),
  sheet: Schema.Boolean
})

const ReadAgain = readAgain("ReadSourceAgain", ReadSource)

const unitsNow = (source: AsyncResult.AsyncResult<WholeSource, unknown>) =>
  AsyncResult.isSuccess(source) ? source.value.units : []

/** The reader without its view. A jump that's found leaves `jumpError` null and `at` on the place. */
export const ReaderLogic = Component.define({
  name: "ReaderScreen",
  props: Schema.Struct({
    courseId: CourseId,
    sourceId: SourceId,
    ref: Schema.optional(Schema.String),
    /** A screen with no room beside the text. */
    narrow: Schema.optional(Schema.Boolean)
  }),
  model: ReaderModel,
  message: ReaderMessage,
  queries: {
    source: { query: ReadSource, args: ({ props }) => ({ courseId: props.courseId, sourceId: props.sourceId }) }
  }
}).logic({
  init: ($) =>
    $.set({
      at: $.props.ref ?? null,
      jump: "",
      jumpError: null,
      contents: false,
      passage: PassageState.Reading(),
      marks: NO_MARKS,
      editing: null,
      noteMenu: null,
      sheet: false
    }).run(
      RestoreMarks.make({ courseId: $.props.courseId, sourceId: $.props.sourceId }).pipe(
        Command.map((marks) => ReaderMessage.Restored({ marks }))
      )
    ),
  update: {
    // Marks made before the kept ones came back stay, on top of them.
    Restored: ($, { marks }) =>
      $.evolve({
        marks: {
          highlights: [...marks.highlights, ...$.model.marks.highlights],
          notes: [
            ...marks.notes.filter(({ ref }) => !$.model.marks.notes.some((note) => note.ref === ref)),
            ...$.model.marks.notes
          ]
        }
      }),
    TypedJump: ($, { value }) => $.evolve({ jump: value, jumpError: null }),
    SubmittedJump: ($) =>
      Result.match(jumpTo(unitsNow($.queries.source), $.model.jump), {
        onFailure: (error) => $.evolve({ jumpError: error }),
        onSuccess: (at) => $.evolve({ at, jump: "", jumpError: null })
      }),
    ToggledContents: ($, { open }) => $.evolve({ contents: open }),
    PressedUnit: ($, { ref }) => $.evolve({ passage: pressUnit($.model.passage, ref, unitsNow($.queries.source)) }),
    PressedHighlight: ($) => {
      const marks = withHighlights($.model.marks, picked($.model.passage, unitsNow($.queries.source)))
      return $.evolve({ marks, passage: PassageState.Reading() }).run(keep($.props, marks))
    },
    PressedNote: ($) => {
      const last = picked($.model.passage, unitsNow($.queries.source)).at(-1)
      if (last === undefined) return $.model
      const editing = { ref: last.ref, draft: noteOn($.model.marks, last.ref) }
      return $.evolve({ editing, passage: PassageState.Reading() })
    },
    PressedShow: ($) => $.evolve({ sheet: true }),
    TypedNote: ($, { draft }) =>
      $.model.editing === null ? $.model : $.evolve({ editing: { ...$.model.editing, draft } }),
    SavedNote: ($) => {
      const { editing } = $.model
      if (editing === null) return $.model
      const marks = withNote($.model.marks, editing.ref, editing.draft)
      return $.evolve({ editing: null, marks }).run(keep($.props, marks))
    },
    CancelledNote: ($) => $.evolve({ editing: null }),
    ToggledNoteMenu: ($, { open, ref }) => $.evolve({ noteMenu: open ? ref : null }),
    PickedNoteAction: ($, { action, ref }) => {
      if (action !== "remove") {
        return $.evolve({ noteMenu: null, editing: { ref, draft: noteOn($.model.marks, ref) } })
      }
      const marks = withNote($.model.marks, ref, "")
      return $.evolve({ noteMenu: null, marks }).run(keep($.props, marks))
    },
    ClosedSheet: ($) => $.evolve({ sheet: false, passage: PassageState.Reading() }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  }
})

/** The notes beside the text, the one being written last, each with its menu. */
export const passageNotes = (
  marks: Marks,
  { editing, noteMenu }: { readonly editing: typeof Editing.Type; readonly noteMenu: string | null }
) =>
  [
    ...marks.notes
      .filter(({ ref }) => ref !== editing?.ref)
      .map(({ ref, text }) => ({ ref, state: PassageNoteState.Saved({ text }) })),
    ...(editing === null ? [] : [{ ref: editing.ref, state: PassageNoteState.Editing({ draft: editing.draft }) }])
  ].map((note) => ({
    key: `note:${note.ref}`,
    ...note,
    onUpdate: (draft: string) => ReaderMessage.TypedNote({ draft }),
    onSave: ReaderMessage.SavedNote(),
    onCancel: ReaderMessage.CancelledNote(),
    menu: {
      open: noteMenu === note.ref,
      onToggle: (open: boolean) => ReaderMessage.ToggledNoteMenu({ ref: note.ref, open }),
      onPick: (action: string) => ReaderMessage.PickedNoteAction({ ref: note.ref, action })
    }
  }))

/** The text and the sheet with the picked passage, as the props of the parts that draw them. */
export const readerParts = (
  model: typeof ReaderModel.Type,
  { source: facts, units }: WholeSource,
  o: {
    readonly key: string
    /** The place to open the text at. */
    readonly at: string | null | undefined
    readonly hrefOf: (ref: string) => string
    /** What showing the picked passage in the sheet is called. */
    readonly show: string
  }
) => {
  const details = detailsOf(facts)
  const at = o.at === undefined || o.at === null ? undefined : Result.getOrUndefined(jumpTo(units, o.at))
  const selected = picked(model.passage, units)
  const { highlights } = model.marks
  return {
    reader: {
      key: o.key,
      layout: "full" as const,
      state: at === undefined ? ReaderState.Ready() : ReaderState.AtReference({ ref: at }),
      title: facts.title,
      details,
      text: {
        units,
        highlights,
        notes: passageNotes(model.marks, model),
        state: model.passage,
        onPress: (ref: string) => ReaderMessage.PressedUnit({ ref }),
        actions:
          selected.length === 0
            ? undefined
            : [
                { label: "Highlight", onPress: ReaderMessage.PressedHighlight() },
                { label: "Add a note", onPress: ReaderMessage.PressedNote() },
                { label: o.show, onPress: ReaderMessage.PressedShow() }
              ]
      },
      hrefOf: o.hrefOf,
      contents: {
        open: model.contents,
        onToggle: (open: boolean) => ReaderMessage.ToggledContents({ open })
      },
      jump: {
        value: model.jump,
        error: model.jumpError ?? undefined,
        onUpdate: (value: string) => ReaderMessage.TypedJump({ value }),
        onSubmit: ReaderMessage.SubmittedJump()
      }
    },
    sheet: {
      key: "sheet",
      state: model.sheet && selected.length > 0 ? ("open" as const) : ("closed" as const),
      title: facts.title,
      details,
      passage: { key: "picked", source: facts.title, units: selected, highlights },
      onClose: ReaderMessage.ClosedSheet()
    }
  }
}
