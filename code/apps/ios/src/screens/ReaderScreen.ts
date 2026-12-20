/**
 * A source of the course to read through, with the learner's highlights and
 * notes, which stay on this phone, a jump to any reference, and the picked
 * passage in a sheet.
 */
import { Native } from "@effect/ui-native"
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
import { Reader, SourcesSheet } from "@tutor/ui/corpus/native"
import { Effect, Layer, Result, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { PlayHaptic } from "../services/haptics.ts"
import {
  detailsOf,
  keepMarks,
  Marks,
  NO_MARKS,
  ReaderLive,
  ReadSource,
  RestoreMarks,
  type SourceText,
  unitsOf,
  withNote
} from "../services/reader.ts"
import { Failure, Loading, Screen } from "./parts.ts"
import { ReaderFrame } from "./reader/frame.ts"
import { BackTo, backTo } from "./skill/backTo.ts"

const ReaderMessage = UiSchema.TaggedEnum({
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
  PressedRetry: {},
  PressedBack: {}
})

const ReadAgain = Command.make("ReadSourceAgain", {}, () => Effect.as(ReadSource.invalidate(), Component.noop))

const ReaderDefinition = Native.component({
  name: "ReaderScreen",
  props: Schema.Struct({ courseId: CourseId, sourceId: Schema.String, ref: Schema.optional(Schema.String) }),
  model: Schema.Struct({
    /** The place the reader is at: the link's, then each jump's. */
    at: Schema.NullOr(Schema.String),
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

const unitsNow = (source: AsyncResult.AsyncResult<SourceText, unknown>) =>
  AsyncResult.isSuccess(source) ? unitsOf(source.value) : []

/** The units the learner picked, once there are any. */
const picked = (passage: PassageState, units: ReturnType<typeof unitsOf>) => {
  const range = selectedRange(passage)
  return range === undefined ? [] : unitsIn(units, range)
}

const tick = () => PlayHaptic.make({ kind: "select" }).pipe(Command.asNoop)

export const ReaderScreen = ReaderDefinition.make({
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
        onSuccess: (ref) => $.evolve({ at: ref, jump: "", jumpError: null, contents: false })
      }),
    ToggledContents: ($, { open }) => $.evolve({ contents: open }),
    PressedUnit: ($, { ref }) =>
      $.evolve({ passage: pressUnit($.model.passage, ref, unitsNow($.queries.source)) }).run(tick()),
    PressedHighlight: ($) => {
      const spans = picked($.model.passage, unitsNow($.queries.source)).map(wholeUnit)
      const kept = $.model.marks.highlights.filter(({ ref }) => !spans.some((span) => span.ref === ref))
      const marks = { ...$.model.marks, highlights: [...kept, ...spans] }
      return $.evolve({ marks, passage: PassageState.Reading() }).run(keepMarks($.props, marks))
    },
    PressedNote: ($) => {
      const last = picked($.model.passage, unitsNow($.queries.source)).at(-1)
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
    PressedRetry: ($) => $.run(ReadAgain.make()),
    PressedBack: ($) => $.run(backTo(IosRoute.Course({ params: { courseId: $.props.courseId } })))
  },
  view: (h, model) => {
    const { courseId, sourceId } = h.props
    const { source } = h.queries
    const params = { courseId, sourceId }
    const onBack = ReaderMessage.PressedBack()
    if (AsyncResult.isFailure(source)) {
      const away = { label: "The course", href: IosRoute.Course.href({ params: { courseId } }) }
      const { cause, waiting } = source
      return Screen(h, { header: "Reader", onBack })(
        Failure(h, { cause, what: "this source", onRetry: ReaderMessage.PressedRetry(), retrying: waiting, away })
      )
    }
    if (!AsyncResult.isSuccess(source))
      return Screen(h, { header: "Reader", onBack })(Loading(h, "Loading the text.", 10))
    const { source: facts } = source.value
    const units = unitsOf(source.value)
    const details = detailsOf(source.value)
    const at = model.at === null ? undefined : Result.getOrUndefined(jumpTo(units, model.at))
    const editingRef = model.editing?.ref
    const saved = model.marks.notes
      .filter((note) => note.ref !== editingRef)
      .map((note) => ({ ref: note.ref, state: PassageNoteState.Saved({ text: note.text }) }))
    const editing =
      model.editing === null
        ? []
        : [{ ref: model.editing.ref, state: PassageNoteState.Editing({ draft: model.editing.draft }) }]
    const selected = picked(model.passage, units)
    const notes = [...saved, ...editing].map((note) => ({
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
    }))
    const actions = [
      { label: "Highlight", onPress: ReaderMessage.PressedHighlight() },
      { label: "Add a note", onPress: ReaderMessage.PressedNote() },
      { label: "Show in a sheet", onPress: ReaderMessage.PressedShow() }
    ]
    return ReaderFrame(h, { label: "Course", onPress: onBack })(
      Reader(h, {
        key: `reader:${courseId}:${sourceId}`,
        layout: "full",
        state: at === undefined ? ReaderState.Ready() : ReaderState.AtReference({ ref: at }),
        title: facts.title,
        details,
        text: {
          units,
          highlights: model.marks.highlights,
          notes,
          state: model.passage,
          onPress: (pressed) => ReaderMessage.PressedUnit({ ref: pressed }),
          actions: selected.length === 0 ? undefined : actions
        },
        hrefOf: (to) => IosRoute.Reader.href({ params, search: { ref: to } }),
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
        form: "bottomSheet",
        state: model.sheet && selected.length > 0 ? "open" : "closed",
        title: facts.title,
        details,
        passage: { key: "picked", source: facts.title, units: selected, highlights: model.marks.highlights },
        onClose: ReaderMessage.ClosedSheet()
      })
    )
  }
}).pipe(Component.provide(Layer.mergeAll(ReaderLive, PlayHaptic.layer, BackTo.layer)))
