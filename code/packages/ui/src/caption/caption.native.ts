import type { Native } from "@effect/ui-native"
import { Mark, Span, Text, Word } from "@tutor/design-system/native"
import { captionParts, type CaptionOptions, spokenCaption } from "./caption.logic.ts"

/**
 * VoiceOver reads a paragraph as one, so it gets the whole sentence and what
 * its marks mean, and not only the words out so far.
 */
export const Caption = <M>(h: Native.Tags<M>, o: CaptionOptions) => {
  const look = { role: "reading", tone: o.voice === "earlier" ? "quiet" : "default" } as const
  return Text(h, look)
    .prop("accessibilityLabel", spokenCaption(o))
    .style({ alignSelf: "center", textAlign: "center", ...(o.voice === "ask" ? { fontWeight: "600" } : {}) })
    .children(
      captionParts(o).map(({ signal, words }, i) => {
        const drawn = words.map(({ state, text }, at) =>
          state === "waiting" ? Word(h, state).key(`word-${at}`).children(text) : text
        )
        return signal === undefined
          ? Span(h, look)
              .key(`part-${i}`)
              .style({ fontWeight: o.voice === "ask" ? "600" : "400" })
              .children(drawn)
          : Mark(h, signal).key(`part-${i}`).children(drawn)
      })
    )
}
