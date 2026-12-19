import { Mark } from "@tutor/design-system"
import type { Html } from "effect/ui/html"
import type { CaptionPhrase } from "./sessionBeats.ts"

/** What the tutor says, with the words that stand for a signal marked as it. */
export const renderPhrases = <M>(h: Html.H<M>, phrases: ReadonlyArray<CaptionPhrase>) =>
  phrases.map((phrase, idx) =>
    typeof phrase === "string"
      ? phrase
      : Mark(h, phrase.signal).key(`${idx}-${phrase.text}`).children(phrase.text)
  )
