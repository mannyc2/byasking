import { Mark } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import type { Phrase } from "../caption/caption.logic.ts"

/** Phrases inside a line of text, with what they name marked. */
export const phrases = <M>(h: Html.H<M>, says: ReadonlyArray<Phrase>) =>
  says.map((phrase, i) =>
    typeof phrase === "string"
      ? h.span.key(`phrase-${i}`).children(phrase)
      : Mark(h, phrase.signal).key(`phrase-${i}`).children(phrase.text)
  )
