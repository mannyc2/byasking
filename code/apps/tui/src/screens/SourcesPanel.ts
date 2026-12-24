/**
 * A course's sources over the screen: the passage behind what's cited, or the one closest to what the learner is on,
 * with the way into the Reader there. It reads nothing until it's opened.
 */
import { OpenTui } from "@effect/ui-opentui"
import type { FoundPassages, PassageView } from "@tutor/core/capabilities/corpus"
import type { SourceView } from "@tutor/core/ports/CorpusSearch"
import { NavLink, Sheet, Stack, Text } from "@tutor/design-system/tui"
import { CourseId } from "@tutor/domain"
import { SourcesSheet } from "@tutor/ui/corpus/tui"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { UiSchema } from "effect/ui"
import { ListSources, ReadPassage, SearchTexts } from "../queries.ts"
import { TuiRoute } from "../routes.ts"
import { detailsOf } from "@tutor/client/reader"
import { type Place, placeOf, placeTitle } from "../views/sources.ts"
import { statusOf } from "@tutor/client/failures"

const Message = UiSchema.TaggedEnum({ PressedClose: {} })
const Closed = UiSchema.TaggedEnum({ Closed: {} })

type Read<A> = AsyncResult.AsyncResult<A, unknown> | undefined

const valueOf = <A>(read: Read<A>): A | undefined =>
  read === undefined ? undefined : Option.getOrUndefined(AsyncResult.value(read))

/** A read that was asked for and hasn't answered. One that wasn't asked for stays as it started, so only the caller knows. */
const pending = (read: Read<unknown>) =>
  read !== undefined && !AsyncResult.isFailure(read) && valueOf(read) === undefined

/** It searches for the closest passage only when nothing is cited. */
const searchFor = ({ cited, near }: { readonly cited: string | null; readonly near: string | null }) =>
  cited === null && near !== null && near.trim() !== "" ? near.slice(0, 300) : undefined

/** Before it knows where to open. */
const NO_PLACE = { title: "Sources", details: { edition: "" }, passage: undefined, reader: undefined }

/** What the sheet says of the place it opened at, and the way into the Reader there. */
const showing = (
  place: Place,
  o: { readonly cited: string | null; readonly courseId: CourseId; readonly view: typeof PassageView.Type | undefined }
) => ({
  title: placeTitle(place, o.cited),
  details: detailsOf(place.source),
  passage: o.view && {
    key: "passage",
    source: place.source.title,
    units: o.view.units,
    at: place.ref ?? o.view.units[0]?.ref
  },
  reader: TuiRoute.Reader.href({
    params: { courseId: o.courseId, sourceId: place.source.sourceId },
    search: place.ref === undefined ? {} : { ref: place.ref }
  })
})

/** Every text of the course, each a way into the Reader at its start. */
const EachText = <M>(h: OpenTui.Tags<M>, courseId: CourseId, texts: ReadonlyArray<SourceView>) =>
  Stack(h, { gap: 2 }).children(
    Text(h, { tone: "quiet" }).children(
      texts.length === 0
        ? "This course has no texts yet."
        : "Nothing here points to a passage, so each text opens at its start in the Reader."
    ),
    texts.map(({ sourceId, title }) =>
      NavLink(h, {
        key: sourceId,
        label: title,
        href: TuiRoute.Reader.href({ params: { courseId, sourceId } }),
        emphasis: "plain"
      })
    )
  )

/** Where it opens, once the reads it needs are in. */
const placeNow = (
  sources: Read<ReadonlyArray<SourceView>>,
  { cited, found }: { readonly cited: string | null; readonly found: Read<typeof FoundPassages.Type> }
): Place | undefined => {
  const listed = valueOf(sources)
  return listed === undefined ? undefined : placeOf(listed, { cited, found: valueOf(found) })
}

export const SourcesPanel = OpenTui.component({
  name: "SourcesPanel",
  props: Schema.Struct({
    courseId: CourseId,
    open: Schema.Boolean,
    /** What's cited first, as the tutor wrote it: "Meno 80d". */
    cited: Schema.NullOr(Schema.String),
    /** With nothing cited, words to find the closest passage to, such as the skill being learned. */
    near: Schema.NullOr(Schema.String),
    form: Schema.Literals(["sideSheet", "bottomSheet"])
  }),
  model: Schema.Struct({}),
  message: Message,
  events: Closed,
  queries: {
    sources: {
      query: ListSources,
      args: ({ props }) => (props.open ? { courseId: props.courseId } : undefined)
    },
    found: {
      query: SearchTexts,
      args: ({ props }) => {
        const query = searchFor(props)
        return props.open && query !== undefined ? { courseId: props.courseId, query } : undefined
      }
    },
    passage: {
      query: ReadPassage,
      args: ({ props, queries }) => {
        const place = placeNow(queries.sources, { cited: props.cited, found: queries.found })
        return place?.read === undefined
          ? undefined
          : { courseId: props.courseId, sourceId: place.source.sourceId, ref: place.read }
      }
    }
  }
}).make({
  init: () => ({}),
  update: { PressedClose: ($) => $.emit(Closed.Closed()) },
  view: (h) => {
    const { cited, courseId, form, near, open } = h.props
    const { found, passage, sources } = h.queries
    const place = placeNow(sources, { cited, found })
    const loading =
      pending(sources) ||
      (searchFor({ cited, near }) !== undefined && pending(found)) ||
      (place?.read !== undefined && pending(passage))
    const view = valueOf(passage)
    const notShared = passage !== undefined && AsyncResult.isFailure(passage) && statusOf(passage.cause) === 404
    const onClose = Message.PressedClose()
    if (open && !loading && (place === undefined || (view === undefined && !notShared))) {
      // Nothing to point at, so the texts open at their start. Saying the text isn't shared would be wrong.
      return Sheet(
        h,
        { key: "sources", open, title: "Sources", beside: form === "sideSheet", onClose },
        EachText(h, courseId, valueOf(sources) ?? [])
      )
    }
    const state = loading ? "loading" : "open"
    return SourcesSheet(h, {
      key: "sources",
      form,
      state: open ? state : "closed",
      ...(place === undefined ? NO_PLACE : showing(place, { cited, courseId, view })),
      onClose
    })
  }
})
