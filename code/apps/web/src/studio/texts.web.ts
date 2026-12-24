/** The texts a course teaches from, each a card that opens in the reader. */
import type { SourceView } from "@tutor/core/ports/CorpusSearch"
import { Meter, NavLink, Pressable, Skeleton, Span, Text } from "@tutor/design-system/web"
import type { CourseId } from "@tutor/domain"
import { EmptyState, ErrorState } from "@tutor/ui/web"
import { AsyncResult } from "effect/reactivity"
import type { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"

interface TextsOptions<M> {
  readonly courseId: CourseId
  readonly sources: AsyncResult.AsyncResult<{ readonly sources: ReadonlyArray<SourceView> }, unknown>
  readonly onAdd: M
  readonly onRetry: M
}

const Card = <M>(h: Html.H<M>, courseId: CourseId, source: SourceView) => {
  const { licence, sourceId, status, title, translator } = source
  return h.li
    .key(sourceId)
    .class("w-text")
    .attr("data-status", status)
    .children(
      status === "ready"
        ? NavLink(h, { label: title, href: AppRoute.Reader.href({ params: { courseId, sourceId }, search: {} }) })
        : Span(h, { role: "label" }).children(title),
      translator !== "" && Text(h, { role: "small" }).children(`Translated by ${translator}`),
      status === "ingesting"
        ? Meter(h, { label: `Adding ${title}`, value: 0.5, max: 1, words: "Making it searchable" })
        : Text(h, { role: "small", tone: "quiet" }).children(
            status === "failed" ? "It couldn't be split into passages, so the tutor can't use it." : licence
          )
    )
}

export const Texts = <M>(h: Html.H<M>, { courseId, onAdd, onRetry, sources }: TextsOptions<M>) =>
  AsyncResult.match(sources, {
    onInitial: () => Skeleton(h, { height: 96 }),
    onFailure: ({ waiting }) => ErrorState(h, { cause: "failed", what: "its texts", onRetry, retrying: waiting }),
    onSuccess: ({ value: { sources: texts } }) =>
      texts.length === 0
        ? EmptyState(h, {
            title: "No texts yet",
            body: "Add one and the tutor teaches from it, and cites it.",
            action: { label: "Add text", onPress: onAdd }
          })
        : h.ul.class("w-texts").children(
            texts.map((source) => Card(h, courseId, source)),
            h.li
              .key("add")
              .children(Pressable(h, { label: "Add text", icon: "plus", emphasis: "soft", onPress: onAdd }))
          )
  })
