import { ReaderLogic, ReaderMessage, readerParts } from "@tutor/client/reader"
import { Stack } from "@tutor/design-system/web"
import { Reader, SourcesSheet } from "@tutor/ui/corpus/web"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { ReaderLive } from "../services/reader.ts"
import { Failure, Loading, Screen } from "./parts.ts"

/** A source of the course to read through, with the learner's highlights and notes, and a jump to any reference. */
export const ReaderPage = Html.component(ReaderLogic)
  .make({
    update: {
      // In the address, so a link or a reload opens at the same place.
      SubmittedJump: ($) => {
        const { at, jumpError } = $.model
        if (jumpError !== null || at === null) return $.model
        const { courseId, sourceId } = $.props
        const route = AppRoute.Reader({ params: { courseId, sourceId }, search: { ref: at } })
        return $.run(Router.replace(AppRoute, route).pipe(Command.asNoop))
      }
    },
    head: ({ queries }) => [
      Head.title(AsyncResult.isSuccess(queries.source) ? queries.source.value.source.title : "Reader")
    ],
    view: (h, model) => {
      const { courseId, ref, sourceId } = h.props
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
      if (!AsyncResult.isSuccess(source))
        return Screen(h, { title: "Reader", back })(Loading(h, "Loading the text.", 10))
      const { reader, sheet } = readerParts(model, source.value, {
        key: `reader:${courseId}:${sourceId}`,
        at: ref,
        hrefOf: (to) => AppRoute.Reader.href({ params, search: { ref: to } }),
        show: "Show beside the text"
      })
      return Stack(h, { gap: 6 }).children(
        Reader(h, reader),
        SourcesSheet(h, { ...sheet, form: h.props.narrow ? "bottomSheet" : "sideSheet" })
      )
    }
  })
  .pipe(Component.provide(ReaderLive))
