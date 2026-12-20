import { Stack } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import {
  jumpTo,
  PassageNoteState,
  PassageState,
  pressUnit,
  ReaderState,
  selectedRange,
  unitsIn,
  wholeUnit
} from "@tutor/ui/corpus/logic"
import { Reader, SourcesSheet } from "@tutor/ui/corpus/web"
import { Effect, Result, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { detailsOf, keepMarks, Marks, ReadSource, savedMarks, unitsOf, withNote } from "../services/reader.ts"
import { Failure, Loading, Screen } from "./parts.ts"

const ReaderMessage = UiSchema.TaggedEnum({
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

const ReadAgain = Command.make("ReadSourceAgain", {}, () => Effect.as(ReadSource.invalidate(), Component.noop))

const ReaderDefinition = Html.component({
  name: "ReaderPage",
  props: Schema.Struct({
    courseId: CourseId,
    sourceId: Schema.String,
    ref: Schema.optional(Schema.String),
    narrow: Schema.Boolean
  }),
  model: Schema.Struct({
    jump: Schema.String,
    jumpError: Schema.NullOr(Schema.String),
    contents: Schema.Boolean,
    passage: PassageState,
    marks: Marks,
    /** The unit whose note is being written, and what's written so far. */
    editing: Schema.NullOr(Schema.Struct({ ref: Schema.String, draft: Schema.String })),
    noteMenu: Schema.NullOr(Schema.String),
    sheet: Schema.Boolean
  }),
  message: ReaderMessage,
  queries: {
    source: { query: ReadSource, args: ({ props }) => ({ courseId: props.courseId, sourceId: props.sourceId }) }
  }
})

/** The units the learner picked, once there are any. */
const picked = <A extends { readonly passage: PassageState }>(model: A, units: ReturnType<typeof unitsOf>) => {
  const range = selectedRange(model.passage)
  return range === undefined ? [] : unitsIn(units, range)
}

const unitsNow = (source: AsyncResult.AsyncResult<Parameters<typeof unitsOf>[0], unknown>) =>
  AsyncResult.isSuccess(source) ? unitsOf(source.value) : []

/** A source of the course to read through, with the learner's highlights and notes, and a jump to any reference. */
export const ReaderPage = ReaderDefinition.make({
  init: ({ props: { courseId, sourceId } }) => ({
    jump: "",
    jumpError: null,
    contents: false,
    passage: PassageState.Reading(),
    marks: savedMarks(courseId, sourceId),
    editing: null,
    noteMenu: null,
    sheet: false
  }),
  update: {
    TypedJump: ($, { value }) => $.evolve({ jump: value, jumpError: null }),
    SubmittedJump: ($) =>
      Result.match(jumpTo(unitsNow($.queries.source), $.model.jump), {
        onFailure: (error) => $.evolve({ jumpError: error }),
        onSuccess: (ref) => {
          const route = AppRoute.Reader({
            params: { courseId: $.props.courseId, sourceId: $.props.sourceId },
            search: { ref }
          })
          return $.evolve({ jump: "", jumpError: null }).run(Router.replace(AppRoute, route).pipe(Command.asNoop))
        }
      }),
    ToggledContents: ($, { open }) => $.evolve({ contents: open }),
    PressedUnit: ($, { ref }) => $.evolve({ passage: pressUnit($.model.passage, ref, unitsNow($.queries.source)) }),
    PressedHighlight: ($) => {
      const spans = picked($.model, unitsNow($.queries.source)).map(wholeUnit)
      const kept = $.model.marks.highlights.filter(({ ref }) => !spans.some((span) => span.ref === ref))
      const marks = { ...$.model.marks, highlights: [...kept, ...spans] }
      return $.evolve({ marks, passage: PassageState.Reading() }).run(keepMarks($.props, marks))
    },
    PressedNote: ($) => {
      const last = picked($.model, unitsNow($.queries.source)).at(-1)
      if (last === undefined) return $.model
      const draft = $.model.marks.notes.find(({ ref }) => ref === last.ref)?.text ?? ""
      return $.evolve({ editing: { ref: last.ref, draft }, passage: PassageState.Reading() })
    },
    PressedShow: ($) => $.evolve({ sheet: true }),
    TypedNote: ($, { draft }) =>
      $.model.editing === null ? $.model : $.evolve({ editing: { ...$.model.editing, draft } }),
    SavedNote: ($) => {
      const { editing } = $.model
      if (editing === null) return $.model
      const marks = withNote($.model.marks, editing.ref, editing.draft)
      return $.evolve({ editing: null, marks }).run(keepMarks($.props, marks))
    },
    CancelledNote: ($) => $.evolve({ editing: null }),
    ToggledNoteMenu: ($, { open, ref }) => $.evolve({ noteMenu: open ? ref : null }),
    PickedNoteAction: ($, { action, ref }) => {
      if (action === "remove") {
        const marks = withNote($.model.marks, ref, "")
        return $.evolve({ noteMenu: null, marks }).run(keepMarks($.props, marks))
      }
      const text = $.model.marks.notes.find((note) => note.ref === ref)?.text ?? ""
      return $.evolve({ noteMenu: null, editing: { ref, draft: text } })
    },
    ClosedSheet: ($) => $.evolve({ sheet: false, passage: PassageState.Reading() }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  head: ({ queries }) => [
    Head.title(AsyncResult.isSuccess(queries.source) ? queries.source.value.source.title : "Reader")
  ],
  view: (h, model) => {
    const { courseId, narrow, ref, sourceId } = h.props
    const { source } = h.queries
    const params = { courseId, sourceId }
    const back = { label: "Course", href: AppRoute.Course.href({ params: { courseId } }) }
    if (AsyncResult.isFailure(source)) {
      const { cause, waiting } = source
      return Screen(h, { title: "Reader", back })(
        Failure(h, {
          cause,
          what: "this source",
          returnTo: AppRoute.Reader.href({ params, search: ref === undefined ? {} : { ref } }),
          onRetry: ReaderMessage.PressedRetry(),
          retrying: waiting,
          away: back
        })
      )
    }
    if (!AsyncResult.isSuccess(source)) return Screen(h, { title: "Reader", back })(Loading(h, "Loading the text.", 10))
    const { source: facts } = source.value
    const units = unitsOf(source.value)
    const details = detailsOf(source.value)
    const at = ref === undefined ? undefined : jumpTo(units, ref).pipe(Result.getOrUndefined)
    const notes = model.marks.notes
      .filter((note) => note.ref !== model.editing?.ref)
      .map((note) => ({ ref: note.ref, state: PassageNoteState.Saved({ text: note.text }) }))
    const editing =
      model.editing === null
        ? []
        : [{ ref: model.editing.ref, state: PassageNoteState.Editing({ draft: model.editing.draft }) }]
    const selected = picked(model, units)
    return Stack(h, { gap: 6 }).children(
      Reader(h, {
        key: `reader:${courseId}:${sourceId}`,
        layout: "full",
        state: at === undefined ? ReaderState.Ready() : ReaderState.AtReference({ ref: at }),
        title: facts.title,
        details,
        text: {
          units,
          highlights: model.marks.highlights,
          notes: [...notes, ...editing].map((note) => ({
            key: `note:${note.ref}`,
            ...note,
            onUpdate: (draft: string) => ReaderMessage.TypedNote({ draft }),
            onSave: ReaderMessage.SavedNote(),
            onCancel: ReaderMessage.CancelledNote(),
            menu: {
              open: model.noteMenu === note.ref,
              onToggle: (open: boolean) => ReaderMessage.ToggledNoteMenu({ ref: note.ref, open }),
              onPick: (action: string) => ReaderMessage.PickedNoteAction({ ref: note.ref, action })
            }
          })),
          state: model.passage,
          onPress: (pressed) => ReaderMessage.PressedUnit({ ref: pressed }),
          actions:
            selected.length === 0
              ? undefined
              : [
                  { label: "Highlight", onPress: ReaderMessage.PressedHighlight() },
                  { label: "Add a note", onPress: ReaderMessage.PressedNote() },
                  { label: "Show beside the text", onPress: ReaderMessage.PressedShow() }
                ]
        },
        hrefOf: (to) => AppRoute.Reader.href({ params, search: { ref: to } }),
        contents: { open: model.contents, onToggle: (open) => ReaderMessage.ToggledContents({ open }) },
        jump: {
          value: model.jump,
          error: model.jumpError ?? undefined,
          onUpdate: (value) => ReaderMessage.TypedJump({ value }),
          onSubmit: ReaderMessage.SubmittedJump()
        }
      }),
      SourcesSheet(h, {
        key: "sheet",
        form: narrow ? "bottomSheet" : "sideSheet",
        state: model.sheet && selected.length > 0 ? "open" : "closed",
        title: facts.title,
        details,
        passage: { key: "picked", source: facts.title, units: selected, highlights: model.marks.highlights },
        onClose: ReaderMessage.ClosedSheet()
      })
    )
  }
}).pipe(Component.provide(ReadSource.layer))
