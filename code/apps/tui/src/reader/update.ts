/** What each thing that happens on the reader screen changes. */
import { focusField } from "@tutor/design-system/tui"
import type { CourseId } from "@tutor/domain"
import { PassageState, pressUnit, selectedRange, unitsIn, wholeUnit } from "@tutor/ui/corpus/logic"
import { Effect } from "effect"
import { Command, Component, Router } from "effect/ui"
import { KeepMarks, type Marks, withNote } from "../marks.ts"
import { ListSources, ReadPassage } from "../queries.ts"
import { TuiRoute } from "../routes.ts"
import { typedRef } from "../views/reader.ts"
import { FIND, marksNow, READER, ReaderDefinition, ReaderMessage as Message, unitsNow } from "./definition.ts"

const ReadAgain = Command.make("ReadTextAgain", {}, () =>
  Effect.as(Effect.all([ListSources.invalidate(), ReadPassage.invalidate()]), Component.noop)
)

const keep = ({ courseId, sourceId }: { readonly courseId: CourseId; readonly sourceId: string }, marks: Marks) =>
  KeepMarks.make({ courseId, sourceId, marks }).pipe(
    Command.match({ onSuccess: () => Component.noop, onFailure: () => Message.FailedKeep() })
  )

export const update = ReaderDefinition.update({
  PressedJump: ($) => $.run(focusField(`${READER}:jump`)),
  TypedJump: ($, { value }) => $.evolve({ jump: value }),
  SubmittedJump: ($) => {
    const ref = typedRef($.model.jump)
    if (ref === "") return $.model
    const { courseId, sourceId } = $.props
    const route = TuiRoute.Reader({ params: { courseId, sourceId }, search: { ref } })
    return $.evolve({ jump: "", passage: PassageState.Reading() }).run(
      Router.replace(TuiRoute, route).pipe(Command.asNoop)
    )
  },
  PressedFind: ($) => $.run(focusField(FIND)),
  TypedFind: ($, { value }) => $.evolve({ find: value, asked: value.trim() === "" ? "" : $.model.asked }),
  SubmittedFind: ($) => $.evolve({ asked: $.model.find.trim() }),
  ToggledContents: ($, { open }) => $.evolve({ contents: open }),
  PressedUnit: ($, { ref }) => $.evolve({ passage: pressUnit($.model.passage, ref, unitsNow($.queries)) }),
  PressedHighlight: ($) => {
    const range = selectedRange($.model.passage)
    if (range === undefined) return $.model
    const before = marksNow($.model.marks, $.queries)
    const spans = unitsIn(unitsNow($.queries), range).map(wholeUnit)
    const others = before.highlights.filter(({ ref }) => !spans.some((span) => span.ref === ref))
    const marks = { ...before, highlights: [...others, ...spans] }
    return $.evolve({ marks, passage: PassageState.Reading() }).run(keep($.props, marks))
  },
  PressedNote: ($) => {
    const ref = selectedRange($.model.passage)?.to
    if (ref === undefined) return $.model
    const draft = marksNow($.model.marks, $.queries).notes.find((note) => note.ref === ref)?.text ?? ""
    return $.evolve({ editing: { ref, draft }, passage: PassageState.Reading() })
  },
  TypedNote: ($, { draft }) =>
    $.model.editing === null ? $.model : $.evolve({ editing: { ...$.model.editing, draft } }),
  SavedNote: ($) => {
    const { editing } = $.model
    if (editing === null) return $.model
    const marks = withNote(marksNow($.model.marks, $.queries), editing.ref, editing.draft)
    return $.evolve({ editing: null, marks }).run(keep($.props, marks))
  },
  CancelledNote: ($) => $.evolve({ editing: null }),
  ToggledNoteMenu: ($, { open, ref }) => $.evolve({ noteMenu: open ? ref : null }),
  PickedNoteAction: ($, { action, ref }) => {
    const before = marksNow($.model.marks, $.queries)
    if (action === "remove") {
      const marks = withNote(before, ref, "")
      return $.evolve({ noteMenu: null, marks }).run(keep($.props, marks))
    }
    const draft = before.notes.find((note) => note.ref === ref)?.text ?? ""
    return $.evolve({ noteMenu: null, editing: { ref, draft } })
  },
  FailedKeep: ($) => $.evolve({ unkept: true }),
  PressedRetry: ($) => $.run(ReadAgain.make())
})
