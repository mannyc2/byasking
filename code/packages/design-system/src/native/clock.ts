import type { Native } from "@effect/ui-native"
import type { WordState } from "../options/clock.ts"
import { color } from "./theme.ts"

const wordColor = {
  said: color.text,
  current: color.text,
  waiting: color.textWaiting
} satisfies Record<WordState, Native.Color>

/**
 * One word on the text clock, inside a `Text`. VoiceOver reads the paragraph
 * as one, so the paragraph's own label leaves out the words still waiting.
 */
export const Word = <M>(h: Native.Tags<M>, state: WordState) => h.text.style({ color: wordColor[state] })
