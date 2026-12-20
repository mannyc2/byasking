import type { OpenTui } from "@effect/ui-opentui"
import { attribute, Mark, signalMarks, Span, Text, Word } from "@tutor/design-system/tui"
import { captionParts, type CaptionOptions, spokenCaption } from "./caption.logic.ts"

/** The tutor's words, as they arrive. A word or a mark still to come keeps its place, so no line moves. */
export const Caption = <M>(h: OpenTui.Tags<M>, o: CaptionOptions) =>
  Text(h, { role: "reading", tone: o.voice === "earlier" ? "quiet" : "default" })
    .attr("aria-label", spokenCaption(o))
    .style({ attributes: o.voice === "ask" ? attribute.bold : attribute.none })
    .children(
      captionParts(o).map(({ signal, words }, i) => {
        const drawn = words.map(({ state, text }, at) =>
          state === "waiting" ? Word(h, state).key(`word-${at}`).children(text) : text
        )
        if (signal !== undefined) return Mark(h, signal).key(`part-${i}`).children(drawn)
        const says = o.says[i]
        const room = typeof says === "object" ? " ".repeat(signalMarks(says.signal).length + 1) : ""
        return Span(h).key(`part-${i}`).children(room, drawn)
      })
    )
