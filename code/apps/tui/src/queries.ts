/** What the terminal reads of a course's texts, besides the reads every app shares. */
import { apiQuery, calling } from "@tutor/client/api"
import { MOST_QUERY } from "@tutor/client/courses"
import { FoundPassages } from "@tutor/core/capabilities/corpus"
import { ApiFailed } from "@tutor/core/client"
import { SourceView } from "@tutor/core/ports/CorpusSearch"
import { CourseId } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"

/** The texts a course is taught from. */
export class ListSources extends Query.Service<ListSources>()("tutor/tui/ListSources", {
  args: { courseId: CourseId },
  success: Schema.Array(SourceView),
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    calling(({ open }, params) => Effect.map(open.list_sources({ params }), ({ sources }) => sources))
  )
}

/** A passage of a text. The texts never change, so it's read once. */
export class ReadPassage extends apiQuery<ReadPassage>()("open", "get_passage", { staleTime: "1 hour" }) {}

/** Passages of a course's texts by their words or their meaning, the closest first. */
export class SearchTexts extends Query.Service<SearchTexts>()("tutor/tui/SearchTexts", {
  args: { courseId: CourseId, query: Schema.String },
  success: FoundPassages,
  error: ApiFailed,
  staleTime: "10 minutes"
}) {
  static readonly layer = this.toLayer(
    calling(({ open }, { courseId, query }) =>
      open.search_corpus({ params: { courseId }, query: { query: query.slice(0, MOST_QUERY) } })
    )
  )
}

export const TextsLive = Layer.mergeAll(ListSources.layer, ReadPassage.layer, SearchTexts.layer)
