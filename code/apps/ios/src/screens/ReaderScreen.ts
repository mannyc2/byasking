/**
 * A source of the course to read through, with the learner's highlights and
 * notes, which stay on this phone, a jump to any reference, and the picked
 * passage in a sheet.
 */
import { Native } from "@effect/ui-native"
import { ReaderLogic, ReaderMessage, readerParts } from "@tutor/client/reader"
import { Reader, SourcesSheet } from "@tutor/ui/corpus/native"
import { Layer } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, UiSchema } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { felt, PlayHaptic } from "../services/haptics.ts"
import { ReaderLive } from "../services/reader.ts"
import { Failure, Loading, Screen } from "./parts.ts"
import { ReaderFrame } from "./reader/frame.ts"
import { BackTo, backTo } from "./skill/backTo.ts"

const ScreenMessage = UiSchema.TaggedEnum({ PressedBack: {} })

export const ReaderScreen = Native.component(ReaderLogic, { message: ScreenMessage })
  .make({
    update: {
      // The contents cover the text on a phone, so a jump that's found closes them.
      SubmittedJump: ($) => ($.model.jumpError === null ? $.evolve({ contents: false }) : $.model),
      PressedUnit: ($) => $.run(felt("select")),
      PressedBack: ($) => $.run(backTo(IosRoute.Course({ params: { courseId: $.props.courseId } })))
    },
    view: (h, model) => {
      const { courseId, sourceId } = h.props
      const { source } = h.queries
      const params = { courseId, sourceId }
      const onBack = ScreenMessage.PressedBack()
      if (AsyncResult.isFailure(source)) {
        const away = { label: "The course", href: IosRoute.Course.href({ params: { courseId } }) }
        const { cause, waiting } = source
        return Screen(h, { header: "Reader", onBack })(
          Failure(h, { cause, what: "this source", onRetry: ReaderMessage.PressedRetry(), retrying: waiting, away })
        )
      }
      if (!AsyncResult.isSuccess(source))
        return Screen(h, { header: "Reader", onBack })(Loading(h, "Loading the text.", 10))
      const { reader, sheet } = readerParts(model, source.value, {
        key: `reader:${courseId}:${sourceId}`,
        at: model.at,
        hrefOf: (to) => IosRoute.Reader.href({ params, search: { ref: to } }),
        show: "Show in a sheet"
      })
      return ReaderFrame(h, { label: "Course", onPress: onBack })(
        Reader(h, reader),
        SourcesSheet(h, { ...sheet, form: "bottomSheet" })
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(ReaderLive, PlayHaptic.layer, BackTo.layer)))
