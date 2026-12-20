import type { Native } from "@effect/ui-native"
import { Facts, Heading, Pressable, Stack, Text } from "@tutor/design-system/native"
import { Due } from "../due/due.native.ts"
import { phrases } from "../stage/words.native.ts"
import { AGAIN_LABEL, type FinalCheckOptions, finalWords, startButton } from "./final-check.logic.ts"

export const FinalCheck = <M>(h: Native.Tags<M>, o: FinalCheckOptions<M>) => {
  const { body, title } = finalWords(o)
  const start = startButton(o)
  return Stack(h, { gap: 4 }).children(
    Stack(h, { gap: 2 }).children(Heading(h, 2).children(phrases(h, title)), Text(h, { tone: "quiet" }).children(body)),
    o.stage === "passed" && Facts(h, { layout: "rows" }, [{ label: AGAIN_LABEL, value: Due(h, o.again) }]),
    start !== undefined && Pressable(h, start)
  )
}
