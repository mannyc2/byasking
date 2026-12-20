import { NavLink, Row, Stack, Text, TextField } from "@tutor/design-system/tui"
import { PassageNoteState, PassageState, ReaderState, selectedRange } from "@tutor/ui/corpus/logic"
import { Reader } from "@tutor/ui/corpus/tui"
import { DataList } from "@tutor/ui/tui"
import { Cause, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ApiFailed } from "../http.ts"
import { ScreenKeys } from "../keys.ts"
import { FIND, marksNow, READER, ReaderDefinition, ReaderMessage as Message, sourceIn } from "../reader/definition.ts"
import { update } from "../reader/update.ts"
import { TuiRoute } from "../routes.ts"
import { detailsOf, passageFor, readsBack, readsOn, typedRef } from "../views/reader.ts"
import { Failure, isBroken, Loading, Problem, Screen, statusOf } from "./parts.ts"

/** The course has no text of that name. */
const NOT_HERE = Cause.fail(new ApiFailed({ status: 404 }))

/** A text of the course a page at a time, with the learner's highlights and notes, and a jump to any reference. */
export const ReaderScreen = ReaderDefinition.make({
  init: () => ({
    jump: "",
    find: "",
    asked: "",
    contents: false,
    passage: PassageState.Reading(),
    marks: null,
    editing: null,
    noteMenu: null,
    unkept: false
  }),
  update,
  view: (h, model) => {
    const { courseId, ref, sourceId } = h.props
    const { found, kept, passage, sources } = h.queries
    const hrefOf = (to: string, source = sourceId) =>
      TuiRoute.Reader.href({ params: { courseId, sourceId: source }, search: { ref: to } })
    const source = sourceIn(sources, sourceId)
    if (source === undefined) {
      const away = { label: "Course", href: TuiRoute.Course.href({ params: { courseId } }) }
      if (!isBroken(sources) && Option.isNone(AsyncResult.value(sources))) {
        return Screen(h, "Reader", Loading(h, "Loading the text.", 10))
      }
      const cause = AsyncResult.isFailure(sources) ? sources.cause : NOT_HERE
      return Screen(h, "Reader", Failure(h, { cause, what: "this text", onRetry: Message.PressedRetry(), away }))
    }
    const view = passage === undefined ? undefined : Option.getOrUndefined(AsyncResult.value(passage))
    const missing = passage !== undefined && AsyncResult.isFailure(passage) && statusOf(passage.cause) === 404
    const units = view?.units ?? []
    const asked = ref === undefined ? undefined : typedRef(ref)
    const at = units.find((unit) => unit.ref === asked)?.ref
    const marks = marksNow(model.marks, { kept })
    const { editing } = model
    const notes = [
      ...marks.notes
        .filter((note) => note.ref !== editing?.ref)
        .map((note) => ({ ref: note.ref, state: PassageNoteState.Saved({ text: note.text }) })),
      ...(editing === null ? [] : [{ ref: editing.ref, state: PassageNoteState.Editing({ draft: editing.draft }) }])
    ]
    const back = view === undefined ? undefined : readsBack(view)
    const on = view === undefined ? undefined : readsOn(view)
    const hits = found === undefined ? undefined : Option.getOrUndefined(AsyncResult.value(found))?.passages
    return Stack(h, { gap: 6 }).children(
      ScreenKeys(h, "Reader", { "/": Message.PressedJump(), f: Message.PressedFind() }),
      TextField(h, {
        key: FIND,
        label: "Find words in this course's texts",
        value: model.find,
        onUpdate: (value) => Message.TypedFind({ value }),
        onSubmit: () => Message.SubmittedFind()
      }),
      model.asked !== "" &&
        found !== undefined &&
        (isBroken(found)
          ? Problem(h, "The search didn't go through. Press Enter to try again.")
          : hits?.length === 0
            ? Text(h, { tone: "quiet" }).children(`Nothing in these texts is close to ${model.asked}.`)
            : DataList(
                h,
                { label: "Found", loading: hits === undefined },
                (hits ?? []).map((hit, i) => ({
                  key: `${hit.sourceId}:${hit.ref}:${i}`,
                  title: `${hit.title} ${hit.ref}`,
                  detail: hit.snippet,
                  href: hrefOf(hit.ref, hit.sourceId)
                }))
              )),
      Reader(h, {
        key: READER,
        layout: "full",
        state:
          passageFor(source, ref) !== undefined && (passage === undefined || AsyncResult.isInitial(passage))
            ? ReaderState.Loading()
            : at === undefined
              ? ReaderState.Ready()
              : ReaderState.AtReference({ ref: at }),
        title: source.title,
        details: detailsOf(source),
        text: {
          units,
          highlights: marks.highlights,
          notes: notes.map((note) => ({
            key: `note:${note.ref}`,
            ...note,
            onUpdate: (draft: string) => Message.TypedNote({ draft }),
            onSave: Message.SavedNote(),
            onCancel: Message.CancelledNote(),
            menu: {
              open: model.noteMenu === note.ref,
              onToggle: (open: boolean) => Message.ToggledNoteMenu({ ref: note.ref, open }),
              onPick: (action: string) => Message.PickedNoteAction({ ref: note.ref, action })
            }
          })),
          state: model.passage,
          onPress: units.length === 0 ? undefined : (pressed) => Message.PressedUnit({ ref: pressed }),
          actions:
            selectedRange(model.passage) === undefined
              ? undefined
              : [
                  { label: "Highlight", onPress: Message.PressedHighlight() },
                  { label: "Add a note", onPress: Message.PressedNote() }
                ]
        },
        hrefOf,
        contents: { open: model.contents, onToggle: (open) => Message.ToggledContents({ open }) },
        jump: {
          value: model.jump,
          error: missing ? `There's no ${asked ?? "such place"} in this text.` : undefined,
          onUpdate: (value) => Message.TypedJump({ value }),
          onSubmit: Message.SubmittedJump()
        }
      }),
      passage === undefined &&
        Text(h, { tone: "quiet" }).children(
          "Type a page to start reading from it, or find words to see where they are."
        ),
      passage !== undefined &&
        isBroken(passage) &&
        !missing &&
        Failure(h, {
          cause: passage.cause,
          what: "this page",
          onRetry: Message.PressedRetry(),
          retrying: passage.waiting
        }),
      Problem(
        h,
        model.unkept ? "Your marks couldn't be saved on this machine. They last until you close byasking." : null
      ),
      view !== undefined &&
        Row(h, { gap: 6 }).children(
          back !== undefined && NavLink(h, { label: "Page before", href: hrefOf(back), icon: "back" }),
          on !== undefined && NavLink(h, { label: "Read on", href: hrefOf(on) })
        )
    )
  }
})
