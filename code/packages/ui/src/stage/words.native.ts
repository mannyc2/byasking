import type { Native } from "@effect/ui-native"
import { Mark } from "@tutor/design-system/native"
import type { Phrase } from "../caption/caption.logic.ts"

/** Phrases inside a line of text, with what they name marked. */
export const phrases = <M>(h: Native.Tags<M>, says: ReadonlyArray<Phrase>) =>
  says.map((phrase, i) =>
    typeof phrase === "string"
      ? h.text.key(`phrase-${i}`).children(phrase)
      : Mark(h, phrase.signal).key(`phrase-${i}`).children(phrase.text)
  )
