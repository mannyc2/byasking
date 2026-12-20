import type { OpenTui } from "@effect/ui-opentui"
import { Mark } from "@tutor/design-system/tui"
import type { Phrase } from "../caption/caption.logic.ts"

/** Phrases inside a `Text`, with what they name marked. */
export const phrases = <M>(h: OpenTui.Tags<M>, says: ReadonlyArray<Phrase>) =>
  says.map((phrase, i) =>
    typeof phrase === "string" ? phrase : Mark(h, phrase.signal).key(`phrase-${i}`).children(phrase.text)
  )
