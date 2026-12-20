import { Facts, Heading, Pressable, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Due } from "../due/due.web.ts"
import { phrases } from "../stage/words.web.ts"
import { AGAIN_LABEL, type FinalCheckOptions, finalWords, startButton } from "./final-check.logic.ts"

export const FinalCheck = <M>(h: Html.H<M>, o: FinalCheckOptions<M>) => {
  const { body, title } = finalWords(o)
  const start = startButton(o)
  return Stack(h, { gap: 4, align: "start" }).children(
    Stack(h, { gap: 2 }).children(Heading(h, 2).children(phrases(h, title)), Text(h, { tone: "quiet" }).children(body)),
    o.stage === "passed" && Facts(h, { layout: "rows" }, [{ label: AGAIN_LABEL, value: Due(h, o.again) }]),
    start !== undefined && Pressable(h, start)
  )
}
