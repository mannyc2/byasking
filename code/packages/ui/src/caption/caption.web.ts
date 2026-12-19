import { Mark, Word } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { captionParts, type CaptionOptions, captionText, isRevealing } from "./caption.logic.ts"

export const Caption = <M>(h: Html.H<M>, o: CaptionOptions) => {
  const caption = h.p.class("c-caption").attr("data-voice", o.voice ?? "said")
  const revealing = isRevealing(o)
  const parts = captionParts(o).map(({ signal, words }, i) => {
    const drawn = words.map(({ state, text }, at) =>
      revealing ? Word(h, state).key(`word-${at}`).children(text) : text
    )
    return signal === undefined
      ? h.span.key(`part-${i}`).children(drawn)
      : Mark(h, signal).key(`part-${i}`).children(drawn)
  })
  // Nobody has to listen at reading pace: until the words are all out, screen readers get the sentence whole.
  return revealing
    ? caption.children(
        h.span.attr("aria-hidden", "true").children(parts),
        h.span.class("p-sr").children(captionText(o))
      )
    : caption.children(parts)
}
