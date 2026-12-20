import type { Native } from "@effect/ui-native"
import type { WordState } from "../options/clock.ts"
import { color } from "./theme.ts"

/** A word already said takes the paragraph's own tone, so a quiet caption stays quiet. */
const wordColor = {
  said: undefined,
  current: color.text,
  waiting: color.textWaiting
} satisfies Record<WordState, Native.Color | undefined>

/**
 * One word on the text clock, inside a `Text`. VoiceOver reads the paragraph
 * as one, so the paragraph's own label leaves out the words still waiting.
 */
export const Word = <M>(h: Native.Tags<M>, state: WordState) => {
  const tint = wordColor[state]
  return h.text.style(tint === undefined ? {} : { color: tint })
}
