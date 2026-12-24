import type { OpenTui } from "@effect/ui-opentui"
import type { FoundPassages, PassageView } from "@tutor/core/capabilities/corpus"
import type { SourceId } from "@tutor/core/ports/CorpusSearch"
import type { CourseId } from "@tutor/domain"
import { detailsOf, passageNotes } from "@tutor/client/reader"
import { NavLink, Row, Stack, Text, TextField } from "@tutor/design-system/tui"
import { PassageState, ReaderState, selectedRange } from "@tutor/ui/corpus/logic"
import { Reader } from "@tutor/ui/corpus/tui"
import { DataList } from "@tutor/ui/tui"
import { Cause, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ApiFailed } from "@tutor/core/client"
import { ScreenKeys } from "../keys.ts"
import { FIND, marksNow, READER, ReaderDefinition, ReaderMessage as Message, sourceIn } from "../reader/definition.ts"
import { update } from "../reader/update.ts"
import { TuiRoute } from "../routes.ts"
import { passageFor, readsBack, readsOn, typedRef } from "../views/reader.ts"
import { isBroken, statusOf } from "@tutor/client/failures"
import { Failure, Loading, Problem, Screen } from "./parts.ts"

/** The course has no text of that name. */
const NOT_HERE = Cause.fail(new ApiFailed({ status: 404 }))

type H = OpenTui.Tags<typeof Message.Type>
type HrefOf = (to: string, source?: SourceId) => string

const notYet = (read: AsyncResult.AsyncResult<unknown, unknown> | undefined) =>
  read === undefined || AsyncResult.isInitial(read)

const stateOf = (loading: boolean, at: string | undefined) => {
  if (loading) return ReaderState.Loading()
  return at === undefined ? ReaderState.Ready() : ReaderState.AtReference({ ref: at })
}

const markActions = [
  { label: "Highlight", onPress: Message.PressedHighlight() },
  { label: "Add a note", onPress: Message.PressedNote() }
]

/** The course's texts are still coming, couldn't be read, or don't have this one. */
const WithoutText = (h: H, courseId: CourseId, sources: AsyncResult.AsyncResult<unknown, unknown>) => {
  if (!isBroken(sources) && Option.isNone(AsyncResult.value(sources))) return Loading(h, "Loading the text.", 10)
  return Failure(h, {
    cause: AsyncResult.isFailure(sources) ? sources.cause : NOT_HERE,
    what: "this text",
    onRetry: Message.PressedRetry(),
    away: { label: "Course", href: TuiRoute.Course.href({ params: { courseId } }) }
  })
}

/** What the words asked for were found in, across the course's texts. */
const Found = (
  h: H,
  asked: string,
  found: AsyncResult.AsyncResult<typeof FoundPassages.Type, unknown>,
  hrefOf: HrefOf
) => {
  if (isBroken(found)) return Problem(h, "The search didn't go through. Press Enter to try again.")
  const hits = Option.getOrUndefined(AsyncResult.value(found))?.passages
  if (hits?.length === 0) {
    return Text(h, { tone: "quiet" }).children(`Nothing in these texts is close to ${asked}.`)
  }
  return DataList(
    h,
    { label: "Found", loading: hits === undefined },
    (hits ?? []).map((hit, i) => ({
      key: `${hit.sourceId}:${hit.ref}:${i}`,
      title: `${hit.title} ${hit.ref}`,
      detail: hit.snippet,
      href: hrefOf(hit.ref, hit.sourceId)
    }))
  )
}

/** The ways to the pages on either side of this one. */
const Turns = (h: H, view: typeof PassageView.Type, hrefOf: HrefOf) => {
  const back = readsBack(view)
  const on = readsOn(view)
  return Row(h, { gap: 6 }).children(
    back !== undefined && NavLink(h, { label: "Page before", href: hrefOf(back), icon: "back" }),
    on !== undefined && NavLink(h, { label: "Read on", href: hrefOf(on) })
  )
}

/** What stands in for the page: how to ask for one, or why it can't be read. */
const PageStatus = (h: H, page: AsyncResult.AsyncResult<unknown, unknown> | undefined, missing: boolean) => {
  if (page === undefined) {
    return Text(h, { tone: "quiet" }).children(
      "Type a page to start reading from it, or find words to see where they are."
    )
  }
  if (missing || !isBroken(page)) return false
  return Failure(h, {
    cause: page.cause,
    what: "this page",
    onRetry: Message.PressedRetry(),
    retrying: page.waiting
  })
}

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
    if (source === undefined) return Screen(h, "Reader", WithoutText(h, courseId, sources))
    const view = passage === undefined ? undefined : Option.getOrUndefined(AsyncResult.value(passage))
    const missing = passage !== undefined && AsyncResult.isFailure(passage) && statusOf(passage.cause) === 404
    const units = view?.units ?? []
    const asked = ref === undefined ? undefined : typedRef(ref)
    const at = units.find((unit) => unit.ref === asked)?.ref
    const marks = marksNow(model.marks, { kept })
    return Stack(h, { gap: 6 }).children(
      ScreenKeys(h, "Reader", { "/": Message.PressedJump(), f: Message.PressedFind() }),
      TextField(h, {
        key: FIND,
        label: "Find words in this course's texts",
        value: model.find,
        onUpdate: (value) => Message.TypedFind({ value }),
        onSubmit: () => Message.SubmittedFind()
      }),
      model.asked !== "" && found !== undefined && Found(h, model.asked, found, hrefOf),
      Reader(h, {
        key: READER,
        layout: "full",
        state: stateOf(passageFor(source, ref) !== undefined && notYet(passage), at),
        title: source.title,
        details: detailsOf(source),
        text: {
          units,
          highlights: marks.highlights,
          notes: passageNotes(marks, model),
          state: model.passage,
          onPress: units.length === 0 ? undefined : (pressed) => Message.PressedUnit({ ref: pressed }),
          actions: selectedRange(model.passage) === undefined ? undefined : markActions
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
      PageStatus(h, passage, missing),
      Problem(
        h,
        model.unkept ? "Your marks couldn't be saved on this machine. They last until you close byasking." : null
      ),
      view !== undefined && Turns(h, view, hrefOf)
    )
  }
})
