import type { Native } from "@effect/ui-native"
import { exactTime, isLoose, type TimeOptions, timeWords } from "../options/time.ts"
import { Text } from "./text.ts"

/** Dates and times in words. VoiceOver hears the exact moment after them. */
export const Time = <M>(h: Native.Tags<M>, o: TimeOptions) => {
  const words = timeWords(o)
  return Text(h, o)
    .prop("accessibilityLabel", isLoose(o) ? `${words}, ${exactTime(o)}` : words)
    .children(words)
}
