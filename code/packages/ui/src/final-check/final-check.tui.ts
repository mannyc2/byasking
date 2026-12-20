import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Heading, Pressable, Stack, Text } from "@tutor/design-system/tui"
import { Due } from "../due/due.tui.ts"
import { phrases } from "../stage/words.tui.ts"
import { AGAIN_LABEL, type FinalCheckOptions, finalWords, startButton } from "./final-check.logic.ts"

export const FinalCheck = <M>(h: OpenTui.Tags<M>, o: FinalCheckOptions<M>) => {
  const { body, title } = finalWords(o)
  const start = startButton(o)
  return Stack(h, { gap: 4 }).children(
    Stack(h).children(Heading(h, 2).children(phrases(h, title)), Text(h, { tone: "quiet" }).children(body)),
    o.stage === "passed" && Facts(h, { layout: "rows" }, [{ label: AGAIN_LABEL, value: Due(h, o.again) }]),
    start !== undefined && Pressable(h, start)
  )
}
